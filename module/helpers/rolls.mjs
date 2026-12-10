/**
 * Shared dice-pool roll helpers.
 *
 * Rolls are pools of d10s; each die at or above the target number (TN, normally 6) is a success,
 * and every pair of 10s adds two bonus successes (a crit).
 */

import { conditionRollHtml, conditionRollModifiers, postAutoFail } from './conditions.mjs';

const escape = (value) => Handlebars.escapeExpression(String(value ?? ''));

/**
 * Count the successes in an evaluated roll, including crit bonuses.
 * @param {Roll} roll
 * @returns {{successes: number, critCount: number, dice: number[]}}
 */
export function countSuccesses(roll) {
  const dice = roll.dice.flatMap((die) => die.results.map((r) => r.result));
  const critCount = Math.floor(dice.filter((r) => r === 10).length / 2);
  return { successes: roll.total + (critCount * 2), critCount, dice };
}

/**
 * Build the chat HTML for an evaluated dice pool.
 * @param {Roll} roll
 * @param {number|null} [tn]            Target number (parsed from the formula when omitted)
 * @param {object} [options]
 * @param {number} [options.minSuccesses]    A floor on the success count (Sharingan foresight)
 * @param {number} [options.bonusSuccesses]  Automatic successes added to the roll (Unmei)
 * @param {boolean} [options.bonusAreTens]   The automatic successes count as natural 10s when
 *                                           pairing for crits (Beloved Above All)
 * @returns {string}
 */
export function formatRollContent(roll, tn = null, { minSuccesses = 0, bonusSuccesses = 0, bonusAreTens = false } = {}) {
  const { successes: baseSuccesses, dice } = countSuccesses(roll);
  const extra = bonusSuccessTotal(roll, bonusSuccesses, bonusAreTens);
  const critCount = Math.floor((dice.filter((r) => r === 10).length + (bonusAreTens ? bonusSuccesses : 0)) / 2);
  const successes = baseSuccesses + extra - bonusSuccesses;
  const hasCrit = critCount > 0;

  let effectiveTn = tn;
  if (effectiveTn === null && roll.formula) {
    const match = roll.formula.match(/cs>=?(\d+)/);
    if (match) effectiveTn = parseInt(match[1]);
  }

  const diceHtml = dice.map((result) => {
    const classes = ['die-box', 'd10'];
    if (effectiveTn !== null && result >= effectiveTn) classes.push('success');
    if (result === 10) classes.push('max');
    return `<div class="${classes.join(' ')}">${result}</div>`;
  }).join('');

  const critHtml = hasCrit
    ? ` <span class="crit-tag">+${critCount * 2} CRIT${critCount > 1 ? 'S' : ''}</span>`
    : '';

  const rolled = successes + bonusSuccesses;
  const total = Math.max(rolled, minSuccesses);
  const bonusHtml = bonusSuccesses > 0
    ? `<div class="foresight-note">Includes ${bonusSuccesses} automatic success${bonusSuccesses > 1 ? 'es' : ''}${bonusAreTens ? ' (counted as natural 10s)' : ''}</div>`
    : '';
  const foresightHtml = minSuccesses > rolled
    ? `<div class="foresight-note">Foresight: raised from ${rolled} to ${minSuccesses} (the pool's average)</div>`
    : '';

  return `
    <div class="casus-belli-roll-result">
      <div class="dice-pool">${diceHtml}</div>
      <div class="success-summary ${hasCrit ? 'crit' : ''}">
        <span class="success-count">${total}</span> Successes${critHtml}
      </div>
      ${bonusHtml}
      ${foresightHtml}
    </div>
  `;
}

/**
 * The average number of successes for a dice pool at a target number: each d10 succeeds on
 * TN through 10, a (11 − TN) in 10 chance. Rounded up, the system default.
 * (Crit bonuses are not counted.)
 * @param {number} dice
 * @param {number} tn
 * @returns {number}
 */
export function averageSuccesses(dice, tn) {
  // Integer math: dice * 0.3 would be 3.0000000000000004 and round up to 4.
  const successFaces = Math.max(0, Math.min(10, 11 - tn));
  return Math.ceil((dice * successFaces) / 10);
}

/**
 * Successes added on top of the dice by automatic successes. Normally that is just their count;
 * when they count as natural 10s they can also complete crit pairs (two bonus successes each).
 * @param {Roll} roll
 * @param {number} bonusSuccesses
 * @param {boolean} bonusAreTens
 * @returns {number}
 */
export function bonusSuccessTotal(roll, bonusSuccesses, bonusAreTens) {
  if (!bonusAreTens || bonusSuccesses <= 0) return bonusSuccesses;
  const { critCount, dice } = countSuccesses(roll);
  const tens = dice.filter((r) => r === 10).length;
  const critsWithBonus = Math.floor((tens + bonusSuccesses) / 2);
  return bonusSuccesses + (critsWithBonus - critCount) * 2;
}

/**
 * Roll a dice pool and post it to chat.
 * @param {Actor} actor
 * @param {object} options
 * @param {number} options.dice
 * @param {number} options.tn
 * @param {string} options.flavor
 * @param {number} [options.minSuccesses]
 * @param {number} [options.bonusSuccesses]  Automatic successes (Unmei)
 * @param {boolean} [options.bonusAreTens]   Automatic successes count as natural 10s for crits
 * @param {string} [options.extraContent]  Extra HTML appended under the result
 * @returns {Promise<Roll>}
 */
export async function rollPool(actor, { dice, tn, flavor, minSuccesses = 0, bonusSuccesses = 0, bonusAreTens = false, extraContent = '' }) {
  const formula = `${Math.max(1, dice)}d10cs>=${tn}`;
  const roll = new Roll(formula, actor.getRollData());
  await roll.evaluate();
  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor,
    content: formatRollContent(roll, tn, { minSuccesses, bonusSuccesses, bonusAreTens }) + extraContent,
    rollMode: game.settings.get('core', 'rollMode'),
    flags: {
      'casus-belli': {
        actorId: actor.id,
        tn,
        // Everything the automatic successes added (including crits they completed), so a
        // Luck re-roll's combined total stays correct.
        bonusSuccesses: bonusSuccessTotal(roll, bonusSuccesses, bonusAreTens),
      },
    },
  });
  return roll;
}

/**
 * Resolve the display label for an attribute, skill, or ninja skill key.
 * @param {string} key
 * @returns {string}
 */
export function labelForKey(key) {
  const config = CONFIG.CASUSBELLI;
  if (config.attributes[key]) return game.i18n.localize(config.attributes[key]);
  if (config.skills[key]) return game.i18n.localize(config.skills[key]);
  if (config.ninjaSkills[key]) return config.ninjaSkills[key].label;
  if (key === 'spiritualism') return 'Spiritualism';
  if (key === 'arcaneMight') return 'Arcane Might';
  return key;
}

/**
 * Open the standard roll dialog (TN, dice modifier, optional second attribute/skill), with ninja
 * options (Chakra Surge, Sharingan, reckless surge, foresight, Taijutsu substitution) for ninja.
 *
 * @param {Actor} actor
 * @param {object} options
 * @param {string} options.key            The primary attribute/skill/ninja skill key
 * @param {number} options.value          The primary dice value
 * @param {string} options.label          Display label
 * @param {string} [options.defaultSecond] Key pre-selected as the second attribute/skill
 */
export async function openRollDialog(actor, { key, value, label, defaultSecond = '' }) {
  // Imported lazily to avoid a circular import (ninja.mjs imports this module).
  const ninja = await import('./ninja.mjs');
  const config = CONFIG.CASUSBELLI;
  const system = actor.system;
  const isNinja = actor.type === 'character' && system.isNinja;
  const rollData = actor.getRollData();
  const arcaneMight = Number(system.arcaneMight ?? 0);

  // ── Second attribute/skill options ────────────────────────────────────────
  let options = '<option value="">None (Single Roll)</option>';
  for (const [attrKey, attrLabel] of Object.entries(config.attributes)) {
    const abbr = game.i18n.localize(config.attributeAbbreviations[attrKey]);
    const selected = attrKey === defaultSecond ? ' selected' : '';
    options += `<option value="${attrKey}"${selected}>${game.i18n.localize(attrLabel)} (${abbr})</option>`;
  }
  for (const [skillKey, skillLabel] of Object.entries(config.skills)) {
    const selected = skillKey === defaultSecond ? ' selected' : '';
    options += `<option value="${skillKey}"${selected}>${game.i18n.localize(skillLabel)}</option>`;
  }
  if (isNinja) {
    for (const [skillKey, def] of Object.entries(config.ninjaSkills)) {
      if (def.locked) continue;
      const selected = skillKey === defaultSecond ? ' selected' : '';
      options += `<option value="${skillKey}"${selected}>${def.label}</option>`;
    }
  }

  const isMiko = actor.type === 'character' && system.isMiko;
  const spiritualism = isMiko ? Number(system.spiritualism?.value ?? 0) : 0;
  if (isMiko) {
    const selected = defaultSecond === 'spiritualism' ? ' selected' : '';
    options += `<option value="spiritualism"${selected}>Spiritualism</option>`;
  }

  // ── Ninja options ─────────────────────────────────────────────────────────
  let ninjaHtml = '';
  const bloodline = isNinja ? system.bloodlineItem?.system : null;
  const sharinganActive = bloodline?.bloodline === 'sharingan' && bloodline.active;
  const foresight = sharinganActive && bloodline.stage >= 3;
  const canBeast = isNinja && ninja.canDrawFromBeast(actor);
  const taijutsu = isNinja ? (system.ninjaSkills?.taijutsu?.total ?? 0) : 0;

  if (isNinja) {
    const surgeCost = config.chakra.surgeCost;
    ninjaHtml += `
      <fieldset class="ninja-roll-options">
        <legend>Ninja</legend>
        <div class="form-group">
          <label><input type="checkbox" name="surge"/> Chakra Surge (+${arcaneMight} dice, ${surgeCost} Chakra)</label>
        </div>
        <p class="hint">Chakra: ${system.chakra?.value ?? 0} / ${system.chakra?.max ?? 0}. Surge applies to physical attributes, Awareness, and ninja skills.</p>`;
    if (sharinganActive) {
      ninjaHtml += `
        <p class="hint">Sharingan: a Chakra Surge gains one extra die, and surging on sight-based Awareness rolls costs no Chakra.</p>`;
    }
    if (canBeast) {
      ninjaHtml += `
        <div class="form-group">
          <label>Reckless surge dice (2 Chakra each, max ${arcaneMight})</label>
          <input type="number" name="recklessDice" value="0" min="0" max="${arcaneMight}"/>
        </div>
        <div class="form-group">
          <label><input type="checkbox" name="fromBeast"/> Draw this Chakra from the creature within</label>
        </div>`;
    }
    if (foresight) {
      ninjaHtml += `
        <div class="form-group">
          <label><input type="checkbox" name="foresight" checked/> Third Tomoe foresight (at least the pool's average successes)</label>
        </div>`;
    }
    if (['athletics', 'unarmed'].includes(key) && taijutsu > 0) {
      ninjaHtml += `
        <div class="form-group">
          <label><input type="checkbox" name="useTaijutsu" ${taijutsu > value ? 'checked' : ''}/> Use Taijutsu (${taijutsu}) instead of ${escape(label)} (${value})</label>
        </div>`;
    }
    ninjaHtml += '</fieldset>';
  }

  // ── Miko options ──────────────────────────────────────────────────────────
  let mikoHtml = '';
  // Beloved Above All has no Unmei points: each one spent is paid with the Kami's wound instead.
  const beloved = isMiko && system.belovedAboveAll;
  const maxUnmei = isMiko
    ? Math.min(config.miko.maxUnmeiPerRoll, beloved ? config.miko.maxUnmeiPerRoll : (system.unmei?.value ?? 0))
    : 0;
  // Spellblade (Harai): Spiritualism in place of Melee, Ranged, or Athletics.
  const spellblade = isMiko && system.tradition === 'harai' && ['melee', 'ranged', 'athletics'].includes(key) && spiritualism > 0;
  if (isMiko) {
    mikoHtml += `
      <fieldset class="ninja-roll-options">
        <legend>Miko</legend>
        <div class="form-group">
          <label>Unmei to spend (1 automatic success each, max ${maxUnmei})</label>
          <input type="number" name="unmei" value="0" min="0" max="${maxUnmei}"/>
        </div>
        <p class="hint">${beloved
          ? "Beloved Above All: each Unmei costs 1 Pain and 1 Stress (the Kami's wound) and counts as a natural 10, so two guarantee a critical."
          : `Unmei: ${system.unmei?.value ?? 0} / ${system.unmei?.max ?? 0}.`} It cannot be spent on a roll that Luck cannot be used on.</p>`;
    if (spellblade) {
      mikoHtml += `
        <div class="form-group">
          <label><input type="checkbox" name="useSpiritualism" ${spiritualism > value ? 'checked' : ''}/> Spellblade: use Spiritualism (${spiritualism}) instead of ${escape(label)} (${value})</label>
        </div>`;
    }
    mikoHtml += '</fieldset>';
  }

  const content = `
    <form>
      <div class="form-group">
        <label>Target Number:</label>
        <input type="number" name="tn" value="${config.chakra.defaultTn}" min="1" max="10"/>
      </div>
      <div class="form-group">
        <label>Dice Modifier:</label>
        <input type="number" name="diceMod" value="0"/>
      </div>
      <div class="form-group">
        <label>Combine with (optional):</label>
        <select name="secondKey">${options}</select>
      </div>
      ${ninjaHtml}
      ${mikoHtml}
      ${conditionRollHtml(actor, [key, defaultSecond].filter(Boolean))}
    </form>
  `;

  const onRoll = async (html) => {
    const field = (name) => html.find(`[name="${name}"]`);
    const checked = (name) => Boolean(field(name).prop('checked'));
    const tn = parseInt(field('tn').val()) || config.chakra.defaultTn;
    const diceMod = parseInt(field('diceMod').val()) || 0;
    const secondKey = field('secondKey').val();

    let primaryKey = key;
    let primaryLabel = label;
    let totalDice = Number(value) || 0;
    if (checked('useTaijutsu')) {
      primaryKey = 'taijutsu';
      primaryLabel = `Taijutsu (as ${label})`;
      totalDice = taijutsu;
    }

    if (spellblade && checked('useSpiritualism')) {
      primaryKey = 'spiritualism';
      primaryLabel = `Spiritualism (as ${label})`;
      totalDice = spiritualism;
    }

    let flavor = `${primaryLabel} (TN ${tn})`;
    if (secondKey) {
      const secondValue = Number(rollData[secondKey]?.value ?? system[secondKey] ?? 0);
      totalDice += secondValue;
      flavor = `${primaryLabel} + ${labelForKey(secondKey)} (TN ${tn})`;
    }

    const keys = [primaryKey, secondKey].filter(Boolean);
    const notes = [];

    // Conditions: a Stunned creature fails everything but Instant actions, before anything is spent.
    const conditionMods = conditionRollModifiers(actor, checked, keys);
    if (conditionMods.autoFail) {
      await postAutoFail(actor, flavor, conditionMods.autoFail);
      return;
    }

    if (isNinja) {
      const involvesNinjaSkill = keys.some((k) => k in config.ninjaSkills || k === 'arcaneMight');

      // Chakra exhaustion: rolls involving a ninja skill automatically fail.
      if (involvesNinjaSkill && system.isExhausted) {
        await ChatMessage.create({
          speaker: ChatMessage.getSpeaker({ actor }),
          flavor,
          content: `<div class="casus-belli-ninja-note"><p><strong>Automatic failure.</strong> ${escape(actor.name)} is suffering from Chakra exhaustion and cannot use ninja skills.</p></div>`,
        });
        return;
      }

      if (checked('surge')) {
        const eligible = keys.some((k) => config.physicalAttributes.includes(k) || k === 'awareness' || k in config.ninjaSkills || k === 'arcaneMight');
        if (!eligible) {
          ui.notifications.warn('Chakra Surge only applies to physical attributes, Awareness, and ninja skills. Rolling without it.');
        } else {
          const freeSight = sharinganActive && keys.includes('awareness');
          // First Tomoe: every Chakra Surge gains an additional die, at no extra cost.
          const sharinganDie = sharinganActive;
          const reckless = canBeast ? Math.max(0, Math.min(arcaneMight, parseInt(field('recklessDice').val()) || 0)) : 0;
          const cost = (freeSight ? 0 : config.chakra.surgeCost) + (reckless * 2);
          const ok = await ninja.spendChakra(actor, cost, { label: 'Chakra Surge', fromBeast: canBeast && checked('fromBeast') });
          if (!ok) return;
          const bonus = arcaneMight + (sharinganDie ? 1 : 0) + reckless;
          totalDice += bonus;
          flavor += ` [Chakra Surge +${bonus}]`;
          notes.push(`Chakra Surge: +${bonus} dice for ${cost} Chakra${freeSight ? ' (Sharingan sight)' : ''}.`);
        }
      }
    }

    if (diceMod !== 0) {
      totalDice += diceMod;
      flavor += ` [${diceMod > 0 ? `+${diceMod}` : diceMod} dice]`;
    }
    if (conditionMods.dice !== 0) {
      totalDice += conditionMods.dice;
      flavor += ` [${conditionMods.notes.join(', ')}]`;
    }
    totalDice = Math.max(1, totalDice);

    // Unmei: declared before the roll; each point is one automatic success.
    let bonusSuccesses = 0;
    if (isMiko) {
      bonusSuccesses = Math.max(0, Math.min(maxUnmei, parseInt(field('unmei').val()) || 0));
      if (bonusSuccesses > 0) {
        if (beloved) {
          const { inflictKamiWound } = await import('./miko.mjs');
          await inflictKamiWound(actor, bonusSuccesses, `Spending ${bonusSuccesses} Unmei on ${label}`);
        } else {
          await actor.update({ 'system.unmei.value': (system.unmei?.value ?? 0) - bonusSuccesses });
        }
        flavor += ` [Unmei +${bonusSuccesses}]`;
      }
    }

    const minSuccesses = foresight && checked('foresight') ? averageSuccesses(totalDice, tn) : 0;
    const extraContent = notes.length
      ? `<div class="casus-belli-ninja-note">${notes.map((n) => `<p>${n}</p>`).join('')}</div>`
      : '';
    await rollPool(actor, { dice: totalDice, tn, flavor, minSuccesses, bonusSuccesses, bonusAreTens: beloved, extraContent });
  };

  new Dialog({
    title: `Roll ${label}`,
    content,
    classes: ['casus-belli', 'casus-belli-roll-dialog'],
    buttons: {
      roll: { label: 'Roll', callback: onRoll },
    },
    default: 'roll',
  }).render(true);
}
