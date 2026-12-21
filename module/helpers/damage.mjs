/**
 * Damage from an attack that got past a defense:
 *   weapon damage (Swing → swing damage, Thrust → thrust damage, shields and ranged → damage)
 *   + half Strength rounded up (full Strength with Brutal) + successes over the defender (+ Vulnerable),
 * minus the defender's armor at the hit location for that damage type (AP X reduces Hard armor).
 * The hit location is the attack's final die; the result becomes a Wound (bleeding unless blunt).
 */
import { naturalArmor } from './armor.mjs';
import { splitTraits } from './equipment.mjs';
import { findCondition, vulnerableRank } from './conditions.mjs';

const escape = (s) => Handlebars.escapeExpression(s ?? '');
const config = () => CONFIG.CASUSBELLI;
const SCOPE = 'casus-belli';

const DAMAGE_TYPES = { s: 'slashing', p: 'piercing', b: 'blunt' };

/** "5s" → {amount: 5, type: 's'}; blank → 0 blunt. */
export function parseDamage(text) {
  const m = String(text ?? '').trim().match(/^(\d+)\s*([spb])?/i);
  return m ? { amount: Number(m[1]), type: (m[2] ?? 'b').toLowerCase() } : { amount: 0, type: 'b' };
}

/** Final die 1–2 Legs, 3–5 Arms, 6–9 Chest (torso), 10 Head. */
export function hitLocation(die) {
  if (die >= 10) return 'Head';
  if (die >= 6) return 'Chest';
  if (die >= 3) return 'Arms';
  return 'Legs';
}

/** 1–3 Minor, 4–6 Major, 7–9 Critical, 10+ Lethal; null below 1. */
export function woundSeverity(damage) {
  if (damage >= 10) return 'lethal';
  if (damage >= 7) return 'critical';
  if (damage >= 4) return 'major';
  if (damage >= 1) return 'minor';
  return null;
}

/** The final die of a roll message (its hit location). */
export function finalDie(message) {
  const results = message?.rolls?.[0]?.dice?.[0]?.results?.filter((r) => r.active !== false) ?? [];
  return results.at(-1)?.result ?? null;
}

const plain = (name) => String(name ?? '').replace(/[’‘]/g, "'").toLowerCase();
const hasItem = (actor, type, name) => Boolean(actor?.items.some((i) => i.type === type && plain(i.name) === plain(name)));
const traitValue = (traits, name) => {
  for (const t of splitTraits(traits)) {
    const m = t.match(new RegExp(`^${name}\\s+(\\d+)$`, 'i'));
    if (m) return Number(m[1]);
  }
  return 0;
};

/**
 * The weapon damage an attack uses.
 * @param {object} attack  The attack message's `attack` flags
 * @returns {{amount: number, type: string, label: string, weapon: Item|null, unarmed: boolean, ranged: boolean}}
 */
export function attackWeaponDamage(attacker, attack) {
  const override = config().maneuverDamage[attack.maneuver] ?? {};
  const weapon = attack.weaponId && attack.weaponId !== 'unarmed' ? attacker?.items.get(attack.weaponId) : null;
  const unarmed = !weapon;
  const s = weapon?.system ?? {};
  const ranged = s.category === 'ranged' || attack.tnSource === 'shoot';
  let stat = '';
  let label = 'Unarmed';
  if (weapon) {
    const thrust = attack.tnSource === 'thrust' || (attack.tnSource === 'swingOrThrust' && attack.attackType === 'thrust');
    if (s.category === 'shield' || ranged) { stat = s.damage; label = `${weapon.name}`; }
    else if (thrust) { stat = s.thrustDamage; label = `${weapon.name} (Thrust)`; }
    else { stat = s.swingDamage; label = `${weapon.name} (Swing)`; }
  }
  if (override.weapon) { stat = override.weapon; label = `${attack.maneuver}`; }
  const { amount, type } = parseDamage(stat);
  return { amount, type, label, weapon, unarmed, ranged };
}

/** Brutal: the weapon's trait, Samurai (all attacks), Ninja's Fury (melee/thrown), Lethal Body (unarmed). */
export function brutalSource(attacker, { weapon, unarmed, ranged }) {
  if (weapon && splitTraits(weapon.system.traits).some((t) => t.toLowerCase() === 'brutal')) return `${weapon.name} is Brutal`;
  if (attacker?.system.isSamurai) return 'Samurai attacks are Brutal';
  if (!ranged && hasItem(attacker, 'technique', "Ninja's Fury")) return "Ninja's Fury";
  if (unarmed && hasItem(attacker, 'technique', 'Lethal Body')) return 'Lethal Body';
  return null;
}

/**
 * The armor protecting a location against a damage type. Worn layers don't add together: only the
 * best piece counts, as in the sheet's armor tracker. Natural armor adds to it. AP reduces Hard
 * armor, so the best piece is the one that leaves the most protection once AP is taken off.
 */
export function armorAt(defender, location, type, ap = 0) {
  const loc = config().bodyLocations.find((l) => l.label === location);
  if (!loc) return { pieces: [], total: 0, apUsed: 0 };
  const worn = defender.items.filter((i) => i.type === 'armor' && i.system.equipped && i.system[loc.field])
    .map((i) => ({ name: i.name, av: Number(i.system[`av${type}`]) || 0, hard: splitTraits(i.system.traits).some((t) => t.toLowerCase() === 'hard') }));
  const natural = naturalArmor(defender, loc.field);
  const sum = (pieces) => pieces.reduce((n, p) => n + p.av, 0);
  const options = (worn.length ? worn.map((piece) => [piece, ...natural]) : [natural]).map((pieces) => {
    const apUsed = Math.min(ap, sum(pieces.filter((p) => p.hard)));
    return { pieces, total: sum(pieces) - apUsed, apUsed };
  });
  return options.reduce((best, option) => (option.total > best.total ? option : best));
}

/**
 * Work out the damage of an attack against a defender.
 * @param {object} o
 * @param {Actor} o.attacker
 * @param {Actor} o.defender
 * @param {object} o.attack       The attack message's `attack` flags
 * @param {number} o.over         Attack successes over the defense
 * @param {string} o.location     Hit location label
 * @param {number} [o.extra]      Extra damage entered by the GM
 */
export function computeDamage({ attacker, defender, attack, over, location, extra = 0 }) {
  const weaponDamage = attackWeaponDamage(attacker, attack);
  const override = config().maneuverDamage[attack.maneuver] ?? {};
  const brutal = brutalSource(attacker, weaponDamage);
  const str = Number(attacker?.system.attributes?.str?.value ?? 0);
  const strength = brutal ? str : Math.ceil(str / 2);
  const parts = [{ label: `${weaponDamage.label}: ${weaponDamage.amount}${weaponDamage.type}`, value: weaponDamage.amount }];
  parts.push({ label: brutal ? `Strength ${str} (Brutal: ${brutal})` : `Half Strength (${str} ÷ 2, rounded up)`, value: strength });
  parts.push({ label: `Successes over the defense`, value: over });
  if (override.bonus) parts.push({ label: attack.maneuver, value: override.bonus });
  if (weaponDamage.unarmed && hasItem(attacker, 'technique', "Ninja's Fury")) {
    parts.push({ label: "Ninja's Fury (unarmed)", value: 2 });
  }
  const vulnerable = findCondition(defender, 'vulnerable');
  if (vulnerable) parts.push({ label: 'Vulnerable', value: vulnerableRank(vulnerable) });
  if (extra) parts.push({ label: 'Extra', value: extra });
  const raw = parts.reduce((n, p) => n + p.value, 0);
  const ap = weaponDamage.weapon ? traitValue(weaponDamage.weapon.system.traits, 'AP') : 0;
  const armor = armorAt(defender, location, weaponDamage.type, ap);
  const damage = Math.max(0, raw - armor.total);
  const severity = woundSeverity(damage);
  return { parts, raw, type: weaponDamage.type, ap, armor, damage, severity, bleeding: Boolean(severity) && weaponDamage.type !== 'b', location };
}

/* -------------------------------------------- */
/*  Button                                      */
/* -------------------------------------------- */

/** Who was hit and by what, for a failed defense message; null when it can't be worked out. */
export function damageContext(defenseMessage) {
  const defense = defenseMessage.getFlag(SCOPE, 'defense');
  const attackMsg = defense ? game.messages.get(defense.attackMessageId) : null;
  const attack = attackMsg?.getFlag(SCOPE, 'attack');
  if (!attack) return null;
  const attacker = attack.attackerUuid ? fromUuidSync(attack.attackerUuid) : null;
  const defender = defense.defenderUuid ? fromUuidSync(defense.defenderUuid) : null;
  const over = Math.max(0, (attackMsg.flags[SCOPE].successes ?? 0) - (defenseMessage.flags[SCOPE].successes ?? 0));
  const die = finalDie(attackMsg);
  return { attackMsg, attack, attacker, defender, over, die, location: die ? hitLocation(die) : 'Chest' };
}

function breakdownHtml(result) {
  const parts = result.parts.filter((p) => p.value).map((p) => `<li>${escape(p.label)}: +${p.value}</li>`).join('');
  const armor = result.armor.pieces.length
    ? result.armor.pieces.map((p) => `${escape(p.name)} ${p.av}${p.hard ? ' (Hard)' : ''}`).join(', ') + (result.armor.apUsed ? `, AP ${result.ap} −${result.armor.apUsed}` : '')
    : 'none';
  return `<ul class="damage-parts">${parts || '<li>No damage</li>'}</ul>
    <p>Raw damage <strong>${result.raw}</strong> ${DAMAGE_TYPES[result.type]} − armor at ${escape(result.location)} <strong>${result.armor.total}</strong> (${armor})</p>`;
}

function verdictHtml(result) {
  if (!result.severity) return '<p class="damage-verdict">The armor stops the blow: no wound.</p>';
  const sev = result.severity.charAt(0).toUpperCase() + result.severity.slice(1);
  return `<p class="damage-verdict"><strong>${result.damage} damage</strong>: ${sev} ${escape(result.location)} wound${result.bleeding ? ', Bleeding' : ''}.</p>`;
}

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** The wound line under the hit location: "Critical wound · Bleeding", or "No wound". */
function woundLine(severity, bleeding) {
  if (!severity) return 'No wound';
  const bleed = bleeding ? ' · <span class="wound-bleeding">Bleeding</span>' : '';
  return `<span class="wound-severity wound-${severity}">${capital(severity)} wound</span>${bleed}`;
}

/**
 * The damage card: the damage in a box (its working out as a tooltip), the hit location below it.
 * @param {object} result   computeDamage's result
 */
function damageCardHtml(result, { grit = '' } = {}) {
  const tooltip = `<div class="cb-damage-tooltip">${breakdownHtml(result)}</div>`;
  return `<div class="casus-belli-roll-result casus-belli-damage">
    <div class="damage-box" data-tooltip-html="${escape(tooltip)}" data-tooltip-direction="UP">
      <span class="damage-amount">${result.damage}</span>
      <span class="damage-type">${DAMAGE_TYPES[result.type]}</span>
    </div>
    <div class="damage-grit-note"></div>
    <div class="success-summary damage-location">
      <span class="location-name">${escape(result.location)}</span>
      <span class="damage-wound">${woundLine(result.severity, result.bleeding)}</span>
    </div>
    ${grit}
  </div>`;
}

/** The GM's damage dialog: confirm the location and any extra damage, then wound the defender. */
export async function promptDamage(defenseMessage) {
  if (!game.user.isGM) return;
  const ctx = damageContext(defenseMessage);
  if (!ctx?.attacker || !ctx?.defender) {
    ui.notifications.warn('Could not find the attacker or the defender for this attack.');
    return;
  }
  const locations = config().bodyLocations.map((l) => `<option value="${l.label}" ${l.label === ctx.location ? 'selected' : ''}>${l.label}</option>`).join('');
  const preview = (form) => computeDamage({
    attacker: ctx.attacker, defender: ctx.defender, attack: ctx.attack, over: ctx.over,
    location: form?.elements.location.value ?? ctx.location, extra: Number(form?.elements.extra.value) || 0,
  });
  const first = preview(null);
  const content = `<p>${escape(ctx.attack.attacker)}'s ${escape(ctx.attack.maneuver)} hits ${escape(ctx.defender.name)}.</p>
    <div class="form-group"><label>Location${ctx.die ? ` (final die ${ctx.die})` : ''}</label><select name="location">${locations}</select></div>
    <div class="form-group"><label>Extra damage</label><input type="number" name="extra" value="0"/></div>
    <div class="cb-damage-preview">${breakdownHtml(first)}${verdictHtml(first)}</div>`;
  const result = await foundry.applications.api.DialogV2.wait({
    window: { title: `Damage: ${ctx.defender.name}` },
    content,
    buttons: [{ action: 'apply', label: 'Apply Damage', default: true, callback: (event, button) => preview(button.form) }, { action: 'cancel', label: 'Cancel' }],
    render: (event, dialog) => {
      const form = dialog.element.querySelector('form') ?? dialog.element;
      const update = () => { dialog.element.querySelector('.cb-damage-preview').innerHTML = breakdownHtml(preview(form)) + verdictHtml(preview(form)); };
      form?.addEventListener('change', update);
      form?.addEventListener('input', update);
    },
    rejectClose: false,
  });
  if (!result || result === 'cancel') return;
  return applyDamage(ctx, result);
}

/** Create the wound and post the damage card. */
export async function applyDamage(ctx, result) {
  let woundId = null;
  if (result.severity) {
    const [wound] = await ctx.defender.createEmbeddedDocuments('Item', [{
      name: woundName(result.severity, result.location),
      type: 'wound',
      system: { bodyLocation: result.location, severity: result.severity, bleeding: result.bleeding },
    }]);
    woundId = wound?.id ?? wound?._id ?? null;
  }
  const grit = result.damage > 0 ? '<button type="button" class="cb-grit"><i class="fas fa-shield-heart"></i> Grit</button>' : '';
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: ctx.defender }),
    flavor: `Damage from ${ctx.attack.attacker}'s ${ctx.attack.maneuver}`,
    content: damageCardHtml(result, { grit }),
    flags: {
      [SCOPE]: {
        damage: {
          defenderUuid: ctx.defender.uuid ?? null, defender: ctx.defender.name, woundId,
          base: result.damage, type: result.type, location: result.location, bleeding: result.bleeding,
          ranged: Boolean(ctx.ranged ?? attackWeaponDamage(ctx.attacker, ctx.attack).ranged),
        },
      },
    },
  });
}

const woundName = (severity, location) => `${severity.charAt(0).toUpperCase() + severity.slice(1)} ${location} Wound`;

/* -------------------------------------------- */
/*  Grit                                        */
/* -------------------------------------------- */

/** Grit rolls made against a damage message. */
function gritMessages(damageMessageId) {
  return [...game.messages].filter((m) => m.getFlag?.(SCOPE, 'grit')?.damageMessageId === damageMessageId);
}

/** Damage after every Grit roll against it (one point per success). */
export function damageAfterGrit(damageMessage) {
  const damage = damageMessage.getFlag(SCOPE, 'damage');
  const grit = gritMessages(damageMessage.id).reduce((n, m) => n + (m.flags[SCOPE].successes ?? 0), 0);
  const final = Math.max(0, (damage?.base ?? 0) - grit);
  return { grit, final, severity: woundSeverity(final) };
}

/** Flags and chat placeholder for a Grit roll. */
export const gritFlags = (damageMessageId) => ({ grit: { damageMessageId } });
export const GRIT_OUTCOME_HTML = '<div class="cb-grit-outcome"></div>';

/** Bring the wound in line with the damage left after Grit: lower its severity, or remove it. */
export async function syncGritWound(damageMessage) {
  const damage = damageMessage?.getFlag(SCOPE, 'damage');
  const defender = damage?.defenderUuid ? fromUuidSync(damage.defenderUuid) : null;
  const wound = damage?.woundId ? defender?.items.get(damage.woundId) : null;
  if (!wound || !defender.isOwner) return;
  const { severity } = damageAfterGrit(damageMessage);
  if (!severity) await wound.delete();
  else if (severity !== wound.system.severity) {
    await wound.update({ name: woundName(severity, damage.location), 'system.severity': severity });
  }
}

/** Roll Grit against a damage card: Legendary Grit or Grit if known; otherwise warn and roll it anyway. */
export async function promptGrit(damageMessage) {
  const damage = damageMessage.getFlag(SCOPE, 'damage');
  const actor = damage?.defenderUuid ? fromUuidSync(damage.defenderUuid) : null;
  if (!actor) {
    ui.notifications.warn('Could not find the character who took this damage.');
    return;
  }
  if (!actor.isOwner) {
    ui.notifications.warn(`Only ${actor.name}'s owner can roll Grit for this damage.`);
    return;
  }
  const find = (name) => actor.items.find((i) => i.type === 'maneuver' && plain(i.name) === plain(name));
  const legendary = find('Legendary Grit');
  const maneuver = legendary ?? find('Grit');
  const warnings = [];
  if (!maneuver) warnings.push(`${actor.name} doesn't know the Grit maneuver.`);
  else if (!legendary && damage.ranged) warnings.push('Grit only works against melee attacks (Legendary Grit works against any).');
  for (const w of warnings) ui.notifications.warn(w);

  if (maneuver) {
    const { useManeuver } = await import('./maneuvers.mjs');
    return useManeuver(actor, maneuver, { gritFor: damageMessage.id, warnings });
  }
  const { openRollDialog } = await import('./rolls.mjs');
  const value = Number(actor.getRollData().end?.value ?? actor.system.attributes?.end?.value ?? 0);
  return openRollDialog(actor, { key: 'end', value, label: 'Grit (Endurance)', defaultSecond: 'combatantRank', gritFor: damageMessage.id, warnings });
}

/** renderChatMessageHTML: damage cards show the damage left after Grit; Grit rolls show what they saved. */
export function onRenderDamageMessage(message, html) {
  const flags = message.flags?.[SCOPE];
  if (flags?.damage) {
    html.querySelector('.cb-grit')?.addEventListener('click', (event) => {
      event.preventDefault();
      promptGrit(message);
    });
    // After Grit: the box shows what's left, with the reduction noted under it.
    const { grit, final, severity } = damageAfterGrit(message);
    if (grit) {
      const amount = html.querySelector('.damage-amount');
      if (amount) amount.textContent = String(final);
      const note = html.querySelector('.damage-grit-note');
      if (note) note.textContent = `${flags.damage.base} − ${grit} Grit`;
      const wound = html.querySelector('.damage-wound');
      if (wound) wound.innerHTML = woundLine(severity, severity && flags.damage.bleeding);
    }
  }
  if (flags?.grit) {
    const slot = html.querySelector('.cb-grit-outcome');
    if (slot) slot.innerHTML = `<p class="grit-result">Grit: −${flags.successes ?? 0} damage.</p>`;
  }
}

/** A Grit roll appeared or changed: re-render its damage card; the user who made the change resyncs the wound. */
async function gritChanged(message, userId) {
  const grit = message.getFlag?.(SCOPE, 'grit');
  const damageMessage = grit ? game.messages.get(grit.damageMessageId) : null;
  if (!damageMessage) return;
  ui.chat.updateMessage(damageMessage);
  if (userId === game.user.id) await syncGritWound(damageMessage);
}

/** createChatMessage hook. */
export function onCreateGritMessage(message, options, userId) {
  return gritChanged(message, userId);
}

/** updateChatMessage hook: a Luck re-roll changed a Grit roll's total. */
export function onUpdateGritMessage(message, changes, options, userId) {
  if (!foundry.utils.hasProperty(changes, `flags.${SCOPE}.successes`)) return;
  return gritChanged(message, userId);
}

/** The button shown on a failed defense (GM only). */
export function damageButtonHtml() {
  return game.user?.isGM ? '<button type="button" class="cb-deal-damage"><i class="fas fa-droplet"></i> Deal Damage</button>' : '';
}
