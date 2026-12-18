/**
 * Attacks and defenses: an offensive maneuver's chat card gets a "Defend" button; the defender picks
 * one of their defensive maneuvers, rolls it, and the defense card compares the two results.
 * A defense succeeds only with more successes than the attack (ties go to the attacker).
 */

import { damageButtonHtml, promptDamage } from './damage.mjs';

const escape = (s) => Handlebars.escapeExpression(s ?? '');
const config = () => CONFIG.CASUSBELLI;
const SCOPE = 'casus-belli';

/** Defensive maneuvers: the Defense tag, plus those listed in config (Desperate Parry). */
export function isDefenseManeuver(maneuver) {
  return maneuver?.type === 'maneuver' && (maneuver.system.isDefense || config().extraDefenseManeuvers.includes(maneuver.name));
}

/** Offensive maneuvers: a Melee, Unarmed or Ranged roll that isn't a defense. */
export function isAttackManeuver(maneuver) {
  return maneuver?.type === 'maneuver' && config().attackSkills.includes(maneuver.system.roll.primary) && !isDefenseManeuver(maneuver);
}

/* -------------------------------------------- */
/*  Rolling                                     */
/* -------------------------------------------- */

/** Flags for an attack roll: who attacked with what, and the tokens targeted when it was rolled. */
export function attackFlags(actor, maneuver, man = null) {
  const speaker = ChatMessage.getSpeaker({ actor });
  const targets = [...(game.user.targets ?? [])].map((t) => ({ name: t.name, tokenUuid: t.document?.uuid ?? null, actorUuid: t.actor?.uuid ?? null }));
  return {
    attack: {
      maneuver: maneuver.name, attacker: actor.name, attackerUuid: actor.uuid, tokenId: speaker.token ?? null, targets,
      // What the damage is worked out from: the weapon, and Swing or Thrust.
      weaponId: man?.weaponId ?? null, attackType: man?.attack ?? '', tnSource: maneuver.system.roll.tnSource ?? '',
    },
  };
}

/** The attack card's footer: its targets and the Defend button. */
export function attackCardHtml(flags) {
  const targets = flags.attack.targets.length ? `<p class="hint">Target: ${flags.attack.targets.map((t) => escape(t.name)).join(', ')}</p>` : '';
  return `<div class="casus-belli-attack">${targets}<div class="cb-defense-buttons">
    <button type="button" class="cb-defend"><i class="fas fa-shield-halved"></i> Defend</button>
    <button type="button" class="cb-ally-defend"><i class="fas fa-people-arrows"></i> Ally Defense</button>
  </div></div>`;
}

/** The attack a defense roll answers, or null. */
export function attackMessage(messageId) {
  const message = messageId ? game.messages.get(messageId) : null;
  return message?.getFlag(SCOPE, 'attack') ? message : null;
}

/** Roll dialog hint for a defense. */
export function defenseRollHtml(messageId, { ally = null } = {}) {
  const message = attackMessage(messageId);
  if (!message) return '';
  const { attack, successes } = message.flags[SCOPE];
  const allyNote = ally
    ? ` <strong>Ally Defense:</strong> you defend an ally and are struck instead if the attack lands.${ally.maneuver ? ` Ally Defense costs ${escape(ally.maneuver.system.staminaLabel)} Stamina on top of this maneuver.` : ''}`
    : '';
  return `<p class="hint casus-belli-defense-hint">Defending against ${escape(attack.attacker)}'s ${escape(attack.maneuver)}: ${successes ?? '?'} successes. The defense needs more successes than the attack.${allyNote}</p>`;
}

/** Flags for a defense roll, linking it to the attack. */
export function defenseFlags(messageId, maneuver, { actor = null, ally = false } = {}) {
  return { defense: { attackMessageId: messageId, maneuver: maneuver.name, defender: actor?.name ?? '', defenderUuid: actor?.uuid ?? null, ally } };
}

/** The defender's own Ally Defense maneuver, if they know it. */
export function allyDefenseManeuver(actor) {
  return actor?.items.find((i) => i.type === 'maneuver' && i.name === config().allyDefenseManeuver) ?? null;
}

/** Placeholder the defense card's outcome is rendered into (it follows Luck re-rolls on either side). */
export const DEFENSE_OUTCOME_HTML = '<div class="cb-defense-outcome"></div>';

/* -------------------------------------------- */
/*  Defend button                               */
/* -------------------------------------------- */

/** Actors the current user may defend with against this attack. */
function defenderCandidates(attack) {
  const owned = (actors) => [...new Map(actors.filter((a) => a?.isOwner).map((a) => [a.uuid, a])).values()];
  const targeted = owned(attack.targets.map((t) => fromUuidSync(t.tokenUuid)?.actor ?? fromUuidSync(t.actorUuid)));
  if (targeted.length) return targeted;
  const controlled = owned((canvas.tokens?.controlled ?? []).map((t) => t.actor));
  if (controlled.length) return controlled;
  return owned([game.user.character]);
}

/** The characters selected on the canvas that the current user owns (Ally Defense). */
function selectedCharacters() {
  return [...new Map((canvas.tokens?.controlled ?? []).map((t) => t.actor).filter((a) => a?.isOwner).map((a) => [a.uuid, a])).values()];
}

/**
 * Pick a defensive maneuver against an attack message and roll it.
 * With ally, the selected character interposes: Void maneuvers are excluded, and the defender's
 * Ally Defense maneuver adds its cost.
 */
export async function promptDefense(message, { ally = false } = {}) {
  const attack = message.getFlag(SCOPE, 'attack');
  if (!attack) return;
  const defenders = ally ? selectedCharacters() : defenderCandidates(attack);
  if (!defenders.length) {
    if (ally) ui.notifications.error('Select the character making the Ally Defense first.');
    else ui.notifications.warn('Select a token you own (or be targeted by the attack) to defend.');
    return;
  }
  const warnings = [];
  if (ally) {
    for (const actor of defenders) {
      if (!allyDefenseManeuver(actor)) warnings.push(`${actor.name} doesn't know the ${config().allyDefenseManeuver} maneuver.`);
    }
  }
  for (const w of warnings) ui.notifications.warn(w);
  const groups = defenders.map((actor) => {
    // Only defenses with a roll of their own (not Ally Defense, which wraps another defense).
    // Ally Defense can't use a Void or evasion maneuver.
    const known = actor.items.filter((i) => isDefenseManeuver(i) && i.system.roll.primary && !(ally && i.system.tags.includes('Void'))).sort((a, b) => a.name.localeCompare(b.name));
    if (!known.length) return '';
    const options = known.map((m) => {
      const spent = m.system.limited && m.system.used;
      return `<option value="${actor.uuid}|${m.id}" ${spent ? 'disabled' : ''}>${escape(m.name)} (Stamina ${escape(m.system.staminaLabel)})${spent ? ' — used this scene' : ''}</option>`;
    }).join('');
    return `<optgroup label="${escape(actor.name)}">${options}</optgroup>`;
  }).filter(Boolean);
  if (!groups.length) {
    ui.notifications.warn(`${defenders.map((a) => a.name).join(', ')} ${defenders.length > 1 ? 'know' : 'knows'} no defensive maneuvers.`);
    return;
  }
  const { successes } = message.flags[SCOPE];
  const choice = await foundry.applications.api.DialogV2.prompt({
    window: { title: `${ally ? 'Ally Defense' : 'Defend'} against ${attack.maneuver}` },
    content: `${warnings.map((w) => `<p class="cb-dialog-warning">${escape(w)}</p>`).join('')}<p>${escape(attack.attacker)}'s ${escape(attack.maneuver)}: <strong>${successes ?? '?'}</strong> successes.</p>
      <div class="form-group"><label>Defense</label><select name="choice">${groups.join('')}</select></div>`,
    ok: { label: 'Defend', callback: (event, button) => button.form.elements.choice.value },
    rejectClose: false,
  });
  if (!choice) return;
  const [actorUuid, itemId] = choice.split('|');
  const actor = fromUuidSync(actorUuid);
  const maneuver = actor?.items.get(itemId);
  if (!maneuver) return;
  const { useManeuver } = await import('./maneuvers.mjs');
  return useManeuver(actor, maneuver, { defending: message.id, ally });
}

/* -------------------------------------------- */
/*  Outcome                                     */
/* -------------------------------------------- */

/** The outcome of a defense against its attack: success needs more successes than the attack. */
export function defenseOutcome(attackSuccesses, defenseSuccesses) {
  const success = defenseSuccesses > attackSuccesses;
  return { success, bonus: success ? defenseSuccesses - attackSuccesses : 0 };
}

function outcomeHtml(message) {
  const flags = message.flags[SCOPE];
  const attack = attackMessage(flags.defense.attackMessageId);
  if (!attack) return '<p class="hint">The attack this defended against is no longer in the chat log.</p>';
  const a = attack.flags[SCOPE].successes ?? 0;
  const d = flags.successes ?? 0;
  const { success, bonus } = defenseOutcome(a, d);
  const vs = `${d} vs ${a}`;
  return success
    ? `<p class="defense-result success"><i class="fas fa-shield-check"></i> Defended (${vs})${bonus ? `: ${bonus} bonus success${bonus > 1 ? 'es' : ''}` : ''}</p>`
    : `<p class="defense-result failure"><i class="fas fa-burst"></i> Defense failed (${vs}${d === a ? ', ties go to the attacker' : ''}): ${escape(attack.flags[SCOPE].attack.attacker)}'s ${escape(attack.flags[SCOPE].attack.maneuver)} lands${flags.defense.ally && flags.defense.defender ? ` on ${escape(flags.defense.defender)}, who interposed (Ally Defense)` : ''}</p>${damageButtonHtml()}`;
}

/** renderChatMessageHTML: wire the Defend button and fill in defense outcomes. */
export function onRenderChatMessage(message, html) {
  const flags = message.flags?.[SCOPE];
  if (flags?.attack) {
    html.querySelector('.cb-defend')?.addEventListener('click', (event) => {
      event.preventDefault();
      promptDefense(message);
    });
    html.querySelector('.cb-ally-defend')?.addEventListener('click', (event) => {
      event.preventDefault();
      promptDefense(message, { ally: true });
    });
  }
  if (flags?.defense) {
    const slot = html.querySelector('.cb-defense-outcome');
    if (slot) slot.innerHTML = outcomeHtml(message);
    slot?.querySelector('.cb-deal-damage')?.addEventListener('click', (event) => {
      event.preventDefault();
      promptDamage(message);
    });
  }
}

/** updateChatMessage: when an attack's total changes (Luck), re-render the defenses against it. */
export function onUpdateChatMessage(message, changes) {
  if (!foundry.utils.hasProperty(changes, `flags.${SCOPE}.successes`)) return;
  const id = message.getFlag(SCOPE, 'attack') ? message.id : null;
  if (!id) return;
  for (const m of game.messages) {
    if (m.getFlag(SCOPE, 'defense')?.attackMessageId === id) ui.chat.updateMessage(m);
  }
}

/** After a Luck re-roll, store the combined total on an attack or defense so the comparison uses it. */
export async function recordLuckTotal(message, total) {
  const flags = message.flags?.[SCOPE];
  if (!(flags?.attack || flags?.defense || flags?.grit) || !message.isOwner) return;
  await message.update({ [`flags.${SCOPE}.successes`]: total });
}
