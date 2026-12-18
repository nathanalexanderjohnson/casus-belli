/**
 * Combat conditions (CONFIG.CASUSBELLI.conditions), applied as status effects.
 *
 * Rules implemented here:
 *  - Progressions: suffering a condition again before recovering moves it to the next stage
 *    (Off-Balance → Prone, Disoriented → Dazed → Stunned, Shaken → Frightened → Terrified).
 *    A creature never has two stages of the same progression at once.
 *  - Multiple sources: suffering a condition you already have (or a lower stage of one you have)
 *    restarts its duration, so it lasts until the last source ends. Prone is the exception.
 *  - Default duration: until the end of the inflicting creature's next turn. The inflicter is taken
 *    to be the combatant whose turn it is when the condition is applied (Foundry's effect start).
 *  - Vulnerable ranks: equal rank adds one, greater rank overrides, lesser has no effect; the rank
 *    drops by one at the end of each of the creature's turns unless the source says otherwise.
 *  - Dice penalties, Stunned auto-failure, and speed (Stunned halves it, Prone limits it to a crawl).
 */

import { rollPool } from './rolls.mjs';

const SCOPE = 'casus-belli';
const escape = (value) => Handlebars.escapeExpression(String(value ?? ''));

/** The default duration: until the end of the inflicter's next turn (one round, expiring at turn end). */
const INFLICTER_DURATION = { value: 1, units: 'rounds', expiry: 'turnEnd' };

const conditions = () => CONFIG.CASUSBELLI.conditions;

/**
 * Is this status ID one of the Casus Belli conditions?
 * @param {string} id
 */
export function isCondition(id) {
  return Object.hasOwn(conditions(), id);
}

/* -------------------------------------------- */
/*  Registration                                */
/* -------------------------------------------- */

/**
 * Replace Foundry's default token status effects with the Casus Belli conditions.
 * "Dead" is kept: the combat tracker's defeated toggle depends on it.
 */
export function registerConditions() {
  const dead = CONFIG.statusEffects.dead ? foundry.utils.deepClone(CONFIG.statusEffects.dead) : null;
  CONFIG.statusEffects.length = 0;

  let order = 0;
  for (const [id, condition] of Object.entries(conditions())) {
    const status = {
      id,
      name: condition.label,
      img: condition.img,
      description: condition.description,
      order: order++,
      flags: { [SCOPE]: { condition: id } },
    };
    if (condition.expiry === 'inflicter') status.duration = { ...INFLICTER_DURATION };
    CONFIG.statusEffects[id] = status;
  }
  if (dead) CONFIG.statusEffects.dead = { ...dead, order: order++ };
}

/* -------------------------------------------- */
/*  Progressions                                */
/* -------------------------------------------- */

/** Conditions that come after this one in its progression, nearest first. */
function laterStages(id) {
  const stages = [];
  let next = conditions()[id]?.next;
  while (next && !stages.includes(next)) {
    stages.push(next);
    next = conditions()[next]?.next;
  }
  return stages;
}

/** Conditions that come before this one in its progression. */
function earlierStages(id) {
  return Object.keys(conditions()).filter((other) => laterStages(other).includes(id));
}

/**
 * The effect on an actor that carries a condition, if any.
 * @param {Actor} actor
 * @param {string} id
 * @returns {ActiveEffect|undefined}
 */
export function findCondition(actor, id) {
  return actor.effects.find((e) => e.statuses.has(id) && e.statuses.size === 1);
}

/* -------------------------------------------- */
/*  Applying and removing                       */
/* -------------------------------------------- */

/** Post a short condition note to chat. */
function note(actor, text) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="casus-belli-ninja-note casus-belli-condition-note"><p>${text}</p></div>`,
  });
}

/** Restart a condition's duration from now (another source has inflicted it). */
async function refresh(effect) {
  const start = getDocumentClass('ActiveEffect').getEffectStart();
  await effect.update({ start, 'duration.expired': false });
}

/** Create a condition's effect from its status definition. */
async function createCondition(actor, id, { overlay = false, name, flags } = {}) {
  const ActiveEffect = getDocumentClass('ActiveEffect');
  const effect = await ActiveEffect.fromStatusEffect(id, { parent: actor });
  const updates = {};
  if (overlay) updates['flags.core.overlay'] = true;
  if (name) updates.name = name;
  if (flags) updates[`flags.${SCOPE}`] = { ...effect.flags?.[SCOPE], ...flags };
  effect.updateSource(updates);
  const created = await ActiveEffect.create(effect.toObject(), { parent: actor, keepId: true });
  // Prone: "If you are knocked prone while holding Tempo, you lose it."
  if (id === 'prone' && actor.system?.tempo === true) await actor.update({ 'system.tempo': false });
  return created;
}

/**
 * Inflict a condition, following the progression and multiple-source rules.
 * @param {Actor} actor
 * @param {string} id
 * @param {object} [options]
 * @param {boolean} [options.overlay]  Show the condition as the token's overlay icon
 * @param {number} [options.rank]      Vulnerable rank (prompted for when omitted)
 * @param {boolean} [options.decays]   Vulnerable loses a rank at the end of each turn
 * @returns {Promise<ActiveEffect|null>} The effect now carrying the condition
 */
export async function applyCondition(actor, id, { overlay = false, rank, decays } = {}) {
  if (!isCondition(id)) return null;
  const label = conditions()[id].label;
  if (id === 'vulnerable') return applyVulnerable(actor, { overlay, rank, decays });

  // Already at a later stage: that condition simply lasts longer.
  for (const later of laterStages(id)) {
    const effect = findCondition(actor, later);
    if (effect) {
      await refresh(effect);
      await note(actor, `${escape(actor.name)} suffers ${label} while already ${escape(effect.name)}: ${escape(effect.name)} lasts longer.`);
      return effect;
    }
  }

  const existing = findCondition(actor, id);
  if (existing) {
    const next = conditions()[id].next;
    if (!next) {
      // Prone ends only when you stand up; anything else lasts until its last source ends.
      if (conditions()[id].expiry !== 'manual') await refresh(existing);
      return existing;
    }
    await existing.delete();
    const nextLabel = conditions()[next].label;
    await note(actor, `${escape(actor.name)} suffers ${label} again before recovering and becomes <strong>${nextLabel}</strong>.`);
    return applyCondition(actor, next, { overlay });
  }

  // A later stage replaces the earlier ones.
  const earlier = earlierStages(id).map((stage) => findCondition(actor, stage)).filter(Boolean);
  if (earlier.length) await actor.deleteEmbeddedDocuments('ActiveEffect', earlier.map((e) => e.id));
  return createCondition(actor, id, { overlay });
}

/**
 * Remove a condition.
 * @param {Actor} actor
 * @param {string} id
 */
export async function removeCondition(actor, id) {
  const effect = findCondition(actor, id);
  if (effect) await effect.delete();
}

/* -------------------------------------------- */
/*  Vulnerable                                  */
/* -------------------------------------------- */

/** The Vulnerable rank recorded on its effect. */
export function vulnerableRank(effect) {
  return Number(effect?.getFlag(SCOPE, 'rank')) || 1;
}

/** Ask for the rank of an incoming Vulnerable effect. */
function promptVulnerable(actor) {
  const current = findCondition(actor, 'vulnerable');
  const currentNote = current ? `<p>${escape(actor.name)} is currently Vulnerable ${vulnerableRank(current)}.</p>` : '';
  return new Promise((resolve) => {
    new Dialog({
      title: `Vulnerable: ${actor.name}`,
      content: `
        <form>
          ${currentNote}
          <div class="form-group">
            <label>Rank inflicted:</label>
            <input type="number" name="rank" value="1" min="1"/>
          </div>
          <div class="form-group">
            <label><input type="checkbox" name="decays" checked/> Loses a rank at the end of each of ${escape(actor.name)}'s turns</label>
          </div>
          <p class="hint">Untick this if the ability gives its own duration, and remove the condition when it ends.</p>
        </form>`,
      classes: ['casus-belli', 'casus-belli-roll-dialog'],
      buttons: {
        apply: {
          label: 'Apply',
          callback: (html) => resolve({
            rank: Math.max(1, parseInt(html.find('[name="rank"]').val()) || 1),
            decays: html.find('[name="decays"]').prop('checked'),
          }),
        },
      },
      default: 'apply',
      close: () => resolve(null),
    }).render(true);
  });
}

async function applyVulnerable(actor, { overlay, rank, decays }) {
  if (rank === undefined) {
    const choice = await promptVulnerable(actor);
    if (!choice) return null;
    ({ rank, decays } = choice);
  }
  rank = Math.max(1, Number(rank) || 1);
  decays ??= true;

  const existing = findCondition(actor, 'vulnerable');
  if (!existing) {
    return createCondition(actor, 'vulnerable', { overlay, name: `Vulnerable ${rank}`, flags: { rank, decays } });
  }

  const current = vulnerableRank(existing);
  if (rank < current) {
    ui.notifications.info(`${actor.name} is already Vulnerable ${current}; Vulnerable ${rank} has no effect.`);
    return existing;
  }
  const newRank = rank === current ? current + 1 : rank;
  await existing.update({ name: `Vulnerable ${newRank}`, [`flags.${SCOPE}.rank`]: newRank, [`flags.${SCOPE}.decays`]: decays });
  await note(actor, rank === current
    ? `${escape(actor.name)} suffers Vulnerable ${rank} again and becomes <strong>Vulnerable ${newRank}</strong>.`
    : `${escape(actor.name)} is now <strong>Vulnerable ${newRank}</strong>.`);
  return existing;
}

/* -------------------------------------------- */
/*  Token HUD                                   */
/* -------------------------------------------- */

/**
 * Clicking an active condition in the Token HUD asks whether the creature suffers it again or
 * recovers from it, since suffering a condition again is how the progressions advance.
 * @param {Actor} actor
 * @param {string} id
 * @returns {Promise<'again'|'remove'|'reduce'|null>}
 */
export function promptActiveCondition(actor, id) {
  const condition = conditions()[id];
  const effect = findCondition(actor, id);
  let againLabel;
  if (id === 'vulnerable') againLabel = 'Suffer it again';
  else if (condition.next) againLabel = `Suffer again (becomes ${conditions()[condition.next].label})`;
  else if (condition.expiry === 'manual') againLabel = null;
  else againLabel = 'Suffer again (lasts longer)';

  const buttons = {};
  if (againLabel) buttons.again = { label: againLabel, callback: () => 'again' };
  if (condition.reducesTo) buttons.reduce = { label: `Reduce to ${conditions()[condition.reducesTo].label}`, callback: () => 'reduce' };
  buttons.remove = { label: id === 'prone' ? 'Stand up (remove)' : 'Remove', callback: () => 'remove' };

  return new Promise((resolve) => {
    new Dialog({
      title: `${effect?.name ?? condition.label}: ${actor.name}`,
      content: `<p>${escape(actor.name)} is ${escape(effect?.name ?? condition.label)}.</p>`,
      classes: ['casus-belli', 'casus-belli-roll-dialog'],
      buttons: Object.fromEntries(Object.entries(buttons).map(([key, button]) => [key, {
        label: button.label,
        callback: () => resolve(button.callback()),
      }])),
      default: 'remove',
      close: () => resolve(null),
    }).render(true);
  });
}

/* -------------------------------------------- */
/*  Rolls                                       */
/* -------------------------------------------- */

/** Does a set of roll keys count as a physical action? */
function isPhysical(keys) {
  const config = CONFIG.CASUSBELLI;
  return keys.some((k) => config.physicalAttributes.includes(k) || config.physicalSkills.includes(k));
}

/** Whether a situational penalty's checkbox starts ticked for this roll. */
function situationalDefault(situational, keys, { defense = false } = {}) {
  const def = situational.default;
  if (def === 'defense') return defense;
  if (def === 'physical') return isPhysical(keys);
  if (Array.isArray(def)) return keys.some((k) => def.includes(k));
  return Boolean(def);
}

/** The conditions an actor currently suffers, in configuration order. */
export function activeConditions(actor) {
  const statuses = actor?.statuses ?? new Set();
  return Object.keys(conditions()).filter((id) => statuses.has(id));
}

/**
 * The "Conditions" section of a roll dialog: lists the active conditions and asks about the
 * penalties that only apply to some rolls.
 * @param {Actor} actor
 * @param {string[]} keys  The roll's attribute/skill keys known when the dialog opens
 * @returns {string} HTML (empty when the actor has no conditions)
 */
export function conditionRollHtml(actor, keys, { defense = false } = {}) {
  const active = activeConditions(actor);
  if (!active.length) return '';
  const config = conditions();
  const rows = [];
  for (const id of active) {
    const c = config[id];
    const name = id === 'vulnerable' ? `Vulnerable ${vulnerableRank(findCondition(actor, id))}` : c.label;
    if (c.penalty) {
      rows.push(c.fear
        ? `<div class="form-group"><label><input type="checkbox" name="condition-fear"/> ${name}: against the source of your fear (−2 instead of −1)</label></div>`
        : `<p class="hint">${name}: −${c.penalty} ${c.penalty === 1 ? 'die' : 'dice'} to all rolls.</p>`);
    }
    if (c.situational) {
      const checked = situationalDefault(c.situational, keys, { defense }) ? 'checked' : '';
      rows.push(`<div class="form-group"><label><input type="checkbox" name="condition-${id}" ${checked}/> ${name}: ${c.situational.label} (−${c.situational.dice})</label></div>`);
    }
    if (c.autoFail) {
      rows.push(`<div class="form-group"><label><input type="checkbox" name="condition-instant"/> ${name}: this is an Instant action (otherwise it fails with zero successes)</label></div>`);
    }
    if (!c.penalty && !c.situational && !c.autoFail) {
      rows.push(`<p class="hint">${name}: no dice penalty${id === 'disoriented' ? ' (no secondary action)' : ''}.</p>`);
    }
  }
  return `<fieldset class="ninja-roll-options condition-roll-options"><legend>Conditions</legend>${rows.join('')}</fieldset>`;
}

/**
 * Work out the condition penalties for a roll.
 * @param {Actor} actor
 * @param {(name: string) => boolean|null} checked  Reads a dialog checkbox (null when there is no dialog)
 * @param {string[]} keys  The roll's attribute/skill keys
 * @returns {{dice: number, notes: string[], autoFail: string|null}}
 */
export function conditionRollModifiers(actor, checked, keys) {
  const config = conditions();
  let dice = 0;
  const notes = [];
  let autoFail = null;
  for (const id of activeConditions(actor)) {
    const c = config[id];
    if (c.penalty) {
      const amount = c.fear && checked?.('condition-fear') ? 2 : c.penalty;
      dice -= amount;
      notes.push(`${c.label} −${amount}`);
    }
    if (c.situational) {
      const applies = checked ? checked(`condition-${id}`) : situationalDefault(c.situational, keys);
      if (applies) {
        dice -= c.situational.dice;
        notes.push(`${c.label} −${c.situational.dice}`);
      }
    }
    if (c.autoFail && !checked?.('condition-instant')) autoFail = c.label;
  }
  return { dice, notes, autoFail };
}

/**
 * Post the automatic failure of a roll made while Stunned.
 * @param {Actor} actor
 * @param {string} flavor
 * @param {string} condition
 */
export function postAutoFail(actor, flavor, condition) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor,
    content: `<div class="casus-belli-roll-result"><div class="success-summary"><span class="success-count">0</span> Successes</div><div class="foresight-note">Automatic failure: ${escape(actor.name)} is ${escape(condition)} and this is not an Instant action.</div></div>`,
  });
}

/* -------------------------------------------- */
/*  Turn events (active GM only)                */
/* -------------------------------------------- */

/**
 * Start of a creature's turn: the Madness test and the Terrified reminder.
 * @param {Actor} actor
 */
export async function conditionsStartTurn(actor) {
  if (!actor) return;
  const statuses = actor.statuses;

  if (statuses.has('madness')) {
    const roll = await rollPool(actor, {
      dice: 1,
      tn: CONFIG.CASUSBELLI.chakra.defaultTn,
      flavor: 'Madness: start-of-turn test',
      extraContent: '<div class="casus-belli-ninja-note"><p><strong>Failure:</strong> act erratically, attacking the nearest target or taking an action the GM chooses. <strong>Success:</strong> act as you wish, with two dice fewer on all actions.</p><p>Touched by Fate may spend a point of Luck to succeed automatically if failing would break a deeply held conviction.</p></div>',
    });
    return roll;
  }

  if (statuses.has('terrified')) {
    await note(actor, `${escape(actor.name)} is <strong>Terrified</strong> and must flee the source of their fear. Touched by Fate may spend a point of Luck to take this turn as normal (still suffering the Frightened penalties).`);
  }
}

/**
 * End of a creature's turn: Vulnerable loses a rank.
 * @param {Actor} actor
 */
export async function conditionsEndTurn(actor) {
  if (!actor) return;
  const effect = findCondition(actor, 'vulnerable');
  if (!effect || effect.getFlag(SCOPE, 'decays') === false) return;
  const rank = vulnerableRank(effect) - 1;
  if (rank <= 0) await effect.delete();
  else await effect.update({ name: `Vulnerable ${rank}`, [`flags.${SCOPE}.rank`]: rank });
}

/**
 * Expired conditions are removed rather than left suppressed (Foundry only marks them expired).
 * Runs on the active GM's client.
 * @param {ActiveEffect} effect
 * @param {object} changed
 */
export function onConditionUpdated(effect, changed) {
  if (!game.users.activeGM?.isSelf) return;
  if (!changed.duration?.expired) return;
  if (![...effect.statuses].some(isCondition)) return;
  effect.delete();
}
