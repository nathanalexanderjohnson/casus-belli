/**
 * Using maneuvers: Stamina, Tempo and once-per-scene costs, the weapon a maneuver is made with (its
 * TN and length), Reach X / Ign. Reach in bouts, and the "as if you had spent Tempo" dice.
 */
import { weaponLengthLabel } from './bouts.mjs';

const escape = (s) => Handlebars.escapeExpression(s ?? '');
const config = () => CONFIG.CASUSBELLI;

/* -------------------------------------------- */
/*  Weapons                                     */
/* -------------------------------------------- */

/** Equipped weapons and shields a maneuver can be made with, plus Unarmed. */
export function maneuverWeapons(actor) {
  const items = (actor?.items ?? []).filter((i) => i.system.equipped && (i.type === 'weapon' || (i.type === 'item' && i.system.weaponLength)));
  return [...items.map((i) => ({ id: i.id, name: i.name, item: i })), { id: 'unarmed', name: 'Unarmed', item: null }];
}

/** The weapon a maneuver defaults to: unarmed for unarmed rolls, a shield for Block/Shield Bash, else a melee weapon. */
function defaultWeaponId(actor, maneuver) {
  const { primary, tnSource } = maneuver.system.roll;
  if (primary === 'unarmed') return 'unarmed';
  const weapons = maneuverWeapons(actor).filter((w) => w.item);
  const isShield = (w) => w.item.type === 'weapon' && w.item.system.category === 'shield';
  const isRanged = (w) => w.item.type === 'weapon' && w.item.system.category === 'ranged';
  let pick;
  if (['block', 'bash'].includes(tnSource)) pick = weapons.find(isShield);
  else if (primary === 'ranged' || tnSource === 'shoot') pick = weapons.find(isRanged);
  else pick = weapons.find((w) => !isShield(w) && !isRanged(w));
  return pick?.id ?? 'unarmed';
}

/** Whether a maneuver is made with a weapon (and so shows the weapon choice). */
function usesWeapon(maneuver) {
  const { primary, tnSource } = maneuver.system.roll;
  return Boolean(tnSource) || ['melee', 'unarmed', 'ranged'].includes(primary);
}

/**
 * TN for a maneuver: its own fixed TN, else the chosen weapon's stat.
 * @param {string} attack  'swing' | 'thrust' for Swing-or-Thrust maneuvers
 * @returns {number|null}
 */
export function maneuverTn(actor, maneuver, weaponId, attack = 'swing') {
  const { tn, tnSource } = maneuver.system.roll;
  if (tn) return tn;
  const weapon = actor.items.get(weaponId);
  if (!tnSource || weapon?.type !== 'weapon') return null;
  const s = weapon.system;
  switch (tnSource) {
    case 'swing': return s.swingTn;
    case 'thrust': return s.thrustTn;
    case 'swingOrThrust': return attack === 'thrust' ? s.thrustTn : s.swingTn;
    // A weapon's block TN: a shield's Block, else the weapon's Defense.
    case 'defense': return s.blockTn ?? s.defense;
    case 'block': return s.blockTn;
    case 'bash': return s.bashTn;
    case 'shoot': return s.shootTn;
    default: return null;
  }
}

/* -------------------------------------------- */
/*  Warnings (the use still goes ahead)         */
/* -------------------------------------------- */

const isShield = (item) => item?.type === 'weapon' && item.system.category === 'shield';

/** Warnings when a maneuver is used: Block without an equipped shield. */
export function maneuverUseWarnings(actor, maneuver) {
  const warnings = [];
  if (config().shieldManeuvers.includes(maneuver.name) && !actor.items.some((i) => i.system.equipped && isShield(i))) {
    warnings.push(`${maneuver.name} requires a shield, and ${actor.name} has no shield equipped.`);
  }
  return warnings;
}

/** The current combat round, if the actor is fighting in the active combat. */
function currentRound(actor) {
  const combat = game.combat;
  if (!combat?.started || !combat.combatants.some((c) => c.actor?.id === actor.id)) return null;
  return { combat: combat.id, round: combat.round };
}

/** Weapons (ids, 'unarmed' included) the actor has parried with this round. */
function parriedThisRound(actor) {
  const now = currentRound(actor);
  const record = actor.getFlag('casus-belli', 'parries');
  if (!now || !record || record.combat !== now.combat || record.round !== now.round) return [];
  return record.weapons ?? [];
}

/** Parry: once per round with each weapon. Returns a warning if this weapon has already parried this round. */
export function parryWarning(actor, maneuver, weaponId) {
  if (!config().oncePerRoundManeuvers.includes(maneuver.name)) return null;
  const id = weaponId || 'unarmed';
  if (!parriedThisRound(actor).includes(id)) return null;
  const weapon = id === 'unarmed' ? 'unarmed' : `with ${actor.items.get(id)?.name ?? 'that weapon'}`;
  return `${actor.name} has already parried ${weapon} this round.`;
}

/** Record a parry with this weapon for the current round. */
export async function recordParry(actor, maneuver, weaponId) {
  if (!config().oncePerRoundManeuvers.includes(maneuver.name)) return;
  const now = currentRound(actor);
  if (!now) return;
  const weapons = [...new Set([...parriedThisRound(actor), weaponId || 'unarmed'])];
  await actor.setFlag('casus-belli', 'parries', { ...now, weapons });
}

/* -------------------------------------------- */
/*  Costs                                       */
/* -------------------------------------------- */

/** Total Stamina for a use (base plus any extra chosen for Variable costs). */
export function maneuverStamina(maneuver, extra = 0) {
  return (maneuver.system.stamina ?? 0) + (maneuver.system.staminaVariable ? Math.max(0, extra) : 0);
}

/** Why the actor can't use the maneuver right now, or null. */
export function maneuverBlocker(actor, maneuver, extra = 0) {
  const s = maneuver.system;
  if (s.limited && s.used) return `${maneuver.name} is Limited and has already been used this scene.`;
  if (s.requiresTempo && actor.system.tempo === false) return `${maneuver.name} requires Tempo.`;
  const cost = maneuverStamina(maneuver, extra);
  const stamina = actor.system.stamina?.value;
  if (cost > 0 && stamina !== undefined && stamina < cost) return `${maneuver.name} costs ${cost} Stamina; ${actor.name} has ${stamina}.`;
  return null;
}

/**
 * Pay for a use: Stamina, Tempo (Tempo tag), the once-per-scene use (Limited), and Tempo gained on use.
 * @returns {string[]} Notes for the chat card
 */
export async function payManeuver(actor, maneuver, extra = 0) {
  const s = maneuver.system;
  const notes = [];
  const updates = {};
  const cost = maneuverStamina(maneuver, extra);
  if (cost > 0 && actor.system.stamina) {
    updates['system.stamina.value'] = actor.system.stamina.value - cost;
    notes.push(`Spent ${cost} Stamina.`);
  }
  if (s.requiresTempo && actor.system.tempo !== undefined) {
    updates['system.tempo'] = false;
    notes.push('Spent Tempo.');
  }
  if (s.grantsTempo === 'use' && actor.system.tempo !== undefined) {
    updates['system.tempo'] = true;
    notes.push('Gained Tempo.');
  }
  if (Object.keys(updates).length) await actor.update(updates);
  if (s.limited) await maneuver.update({ 'system.used': true });
  if (s.grantsTempo === 'success') notes.push('On a success, gain Tempo.');
  return notes;
}

/** The maneuver's rules as chat card content. */
export async function maneuverCardHtml(actor, maneuver, notes = []) {
  const s = maneuver.system;
  const description = await TextEditor.enrichHTML(s.description ?? '', { async: true, rollData: actor.getRollData(), relativeTo: maneuver });
  const tags = s.tags.length ? `<p class="maneuver-card-tags">${s.tags.map((t) => `<span class="tag">${escape(t)}</span>`).join(' ')}</p>` : '';
  const noteHtml = notes.length ? `<div class="casus-belli-ninja-note">${notes.map((n) => `<p>${escape(n)}</p>`).join('')}</div>` : '';
  return `<div class="casus-belli-maneuver-card">${tags}${description}${noteHtml}</div>`;
}

/* -------------------------------------------- */
/*  Roll dialog                                 */
/* -------------------------------------------- */

/** The "Maneuver" section of the roll dialog. */
export function maneuverRollHtml(actor, maneuver) {
  const s = maneuver.system;
  const rows = [];
  const tier = config().maneuverTiers[s.tier] ?? '';
  rows.push(`<p class="hint">${escape(tier)} maneuver. Stamina: ${escape(s.staminaLabel)}${s.requirements ? `. Requires: ${escape(s.requirements)}` : ''}.</p>`);

  if (usesWeapon(maneuver)) {
    const selected = defaultWeaponId(actor, maneuver);
    const options = maneuverWeapons(actor).map((w) => {
      const length = w.item ? (w.item.system.weaponLength ? weaponLengthLabel(w.item.system.weaponLength) : (config().weaponCategories[w.item.system.category] ?? '')) : 'Short';
      return `<option value="${w.id}" ${w.id === selected ? 'selected' : ''}>${escape(w.name)} (${escape(length)})</option>`;
    }).join('');
    rows.push(`<div class="form-group"><label>Weapon</label><select name="maneuver-weapon">${options}</select></div>`);
  }
  if (s.roll.tnSource === 'swingOrThrust') {
    rows.push('<div class="form-group"><label>Attack</label><select name="maneuver-attack"><option value="swing">Swing</option><option value="thrust">Thrust</option></select></div>');
  }
  const reach = s.reach;
  if (reach) {
    const label = `Reach ${reach.shift > 0 ? '+' : ''}${reach.shift}`;
    rows.push(reach.optional
      ? `<div class="form-group"><label><input type="checkbox" name="maneuver-reach" checked/> Use the ${label} reach change</label></div>`
      : `<p class="hint">${label}: the weapon's length changes for this maneuver.</p>`);
  }
  if (s.staminaVariable) {
    rows.push('<div class="form-group"><label>Extra Stamina (Variable)</label><input type="number" name="maneuver-extra-stamina" value="0" min="0"/></div>');
  }
  if (s.roll.tempoDice === 'conditional') {
    rows.push(`<div class="form-group"><label><input type="checkbox" name="maneuver-tempo-dice"/> Its condition is met: add dice as if Tempo were spent (+${config().tempoDice}, doesn't stack with Tempo)</label></div>`);
  } else if (s.roll.tempoDice === 'always') {
    rows.push(`<p class="hint">Adds dice as if Tempo were spent (+${config().tempoDice}, doesn't stack with Tempo).</p>`);
  }
  if (s.roll.diceMod) rows.push(`<p class="hint">${s.roll.diceMod > 0 ? '+' : ''}${s.roll.diceMod} dice from the maneuver.</p>`);
  if (s.roll.fixedDice) rows.push(`<p class="hint">Rolls ${s.roll.fixedDice} ${s.roll.fixedDice === 1 ? 'die' : 'dice'}, whatever the pool.</p>`);
  if (s.requiresTempo) rows.push('<p class="hint">Spends your Tempo.</p>');
  if (s.limited) rows.push('<p class="hint">Limited: once per scene.</p>');
  if (config().oncePerRoundManeuvers.includes(maneuver.name)) {
    const done = parriedThisRound(actor).map((id) => (id === 'unarmed' ? 'Unarmed' : actor.items.get(id)?.name)).filter(Boolean);
    rows.push(`<p class="hint">Once per round with each weapon${done.length ? `. Already used this round: ${escape(done.join(', '))}` : ''}.</p>`);
  }
  return `<fieldset class="ninja-roll-options maneuver-roll-options"><legend>${escape(maneuver.name)}</legend>${rows.join('')}</fieldset>`;
}

/** Keep the dialog's TN in step with the chosen weapon and attack. */
export function bindManeuverDialog(html, actor, maneuver) {
  const update = () => {
    const weaponId = html.find('[name="maneuver-weapon"]').val();
    const tn = maneuverTn(actor, maneuver, weaponId, html.find('[name="maneuver-attack"]').val());
    if (tn) html.find('[name="tn"]').val(tn);
    // Parry: red warning when this weapon has already parried this round.
    const parried = parryWarning(actor, maneuver, weaponId);
    html.find('.cb-parry-warning').text(parried ?? '').prop('hidden', !parried);
  };
  html.find('[name="maneuver-weapon"], [name="maneuver-attack"]').on('change', update);
  update();
}

/**
 * Read the dialog's Maneuver section.
 * @returns {{weaponId: string|null, attack: string, reachShift: number, ignoreReach: boolean, extraStamina: number, tempoDice: boolean, label: string}}
 */
export function maneuverRollContext(maneuver, value, checked) {
  const s = maneuver.system;
  const reach = s.reach;
  const attack = value('maneuver-attack') || '';
  const weaponId = value('maneuver-weapon') || null;
  return {
    weaponId,
    attack,
    reachShift: reach && (!reach.optional || checked('maneuver-reach')) ? reach.shift : 0,
    ignoreReach: s.ignoresReach,
    extraStamina: Math.max(0, parseInt(value('maneuver-extra-stamina')) || 0),
    tempoDice: s.roll.tempoDice === 'always' || (s.roll.tempoDice === 'conditional' && checked('maneuver-tempo-dice')),
    label: attack ? `${maneuver.name} (${attack === 'thrust' ? 'Thrust' : 'Swing'})` : maneuver.name,
  };
}

/* -------------------------------------------- */
/*  Use                                         */
/* -------------------------------------------- */

/**
 * Use a maneuver. Maneuvers with a roll open the roll dialog (costs are paid when you roll);
 * others are paid now and posted to chat.
 */
export async function useManeuver(actor, maneuver, { defending = null, ally = false, gritFor = null, warnings = [] } = {}) {
  const blocker = maneuverBlocker(actor, maneuver);
  if (blocker) {
    ui.notifications.warn(blocker);
    return;
  }
  const useWarnings = maneuverUseWarnings(actor, maneuver);
  for (const warning of useWarnings) ui.notifications.warn(warning);
  warnings = [...warnings, ...useWarnings];
  const { primary, secondary } = maneuver.system.roll;
  if (primary) {
    const { openRollDialog, labelForKey } = await import('./rolls.mjs');
    const rollData = actor.getRollData();
    const value = Number(rollData[primary]?.value ?? 0);
    return openRollDialog(actor, { key: primary, value, label: `${maneuver.name} (${labelForKey(primary)})`, defaultSecond: secondary, maneuver, defending, ally, gritFor, warnings });
  }

  let extra = 0;
  if (maneuver.system.staminaVariable) {
    const data = await foundry.applications.api.DialogV2.input({
      window: { title: maneuver.name },
      content: `<p>Base Stamina: ${maneuver.system.stamina ?? 0}.</p><div class="form-group"><label>Extra Stamina (Variable)</label><input type="number" name="extra" value="0" min="0" autofocus/></div>`,
      ok: { label: 'Use' },
    });
    if (!data) return;
    extra = Math.max(0, Number(data.extra) || 0);
    const again = maneuverBlocker(actor, maneuver, extra);
    if (again) {
      ui.notifications.warn(again);
      return;
    }
  }
  const notes = await payManeuver(actor, maneuver, extra);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: maneuver.name,
    content: await maneuverCardHtml(actor, maneuver, notes),
  });
}

/** End Scene: Limited maneuvers can be used again. */
export async function resetLimitedManeuvers(actor) {
  const updates = actor.items.filter((i) => i.type === 'maneuver' && i.system.used).map((i) => ({ _id: i.id, 'system.used': false }));
  if (updates.length) await actor.updateEmbeddedDocuments('Item', updates);
}
