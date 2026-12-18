/**
 * Bouts: individual fights between two combatants within a Combat. A combatant may be in any number
 * of bouts at once. Bouts are stored on the Combat (flags.casus-belli.bouts) as
 * `{id, a, b, length}` (combatant ids and the bout's current Combat Length).
 *
 * Turn order: within each bout the fighter with the longer equipped weapon acts first (reach
 * advantage); otherwise the initiative roll decides. Lightning Reflexes counts as reach advantage
 * against anyone without it.
 */

const SCOPE = 'casus-belli';
const escape = (s) => Handlebars.escapeExpression(s ?? '');

/** Item types that can be equipped as weapons (generic gear with a length, and Castle Smithy weapons). */
const WEAPON_TYPES = ['item', 'weapon'];

/** Weapon length keys, shortest to longest. */
export function weaponLengthKeys() {
  return Object.keys(CONFIG.CASUSBELLI.weaponLengths);
}

/** Display label of a weapon length key ("Unarmed" when none). */
export function weaponLengthLabel(length) {
  return CONFIG.CASUSBELLI.weaponLengths[length] ?? 'Unarmed';
}

/**
 * The actor's reach: its longest equipped weapon (any number may be equipped).
 * @returns {{length: string|null, rank: number, weapon: Item|null, lightningReflexes: boolean}}
 */
export function actorReach(actor) {
  const keys = weaponLengthKeys();
  let best = null;
  let rank = -1;
  for (const item of actor?.items ?? []) {
    if (!WEAPON_TYPES.includes(item.type) || !item.system.equipped) continue;
    const r = keys.indexOf(item.system.weaponLength);
    if (r > rank) { rank = r; best = item; }
  }
  const lightningReflexes = !!actor?.items?.some((i) => i.type === 'samuraiAbility' && i.name === 'Lightning Reflexes');
  return { length: best?.system.weaponLength ?? null, rank, weapon: best, lightningReflexes };
}

/**
 * Compare two reaches: positive when `a` has reach advantage over `b`, negative for the reverse,
 * zero when neither does (initiative decides).
 */
export function compareReach(a, b) {
  if (a.lightningReflexes !== b.lightningReflexes) return a.lightningReflexes ? 1 : -1;
  return a.rank - b.rank;
}

/** The combat's bouts whose combatants are both still present. */
export function getBouts(combat) {
  const bouts = combat?.getFlag(SCOPE, 'bouts') ?? [];
  return bouts.filter((b) => combat.combatants.has(b.a) && combat.combatants.has(b.b));
}

/** Store the bouts (dropping any whose combatants left the combat). */
async function setBouts(combat, bouts) {
  return combat.setFlag(SCOPE, 'bouts', bouts.filter((b) => combat.combatants.has(b.a) && combat.combatants.has(b.b)));
}

/** Start a bout between two combatants. Its Combat Length starts at the longer of their weapons. */
export async function createBout(combat, aId, bId, length) {
  if (!aId || !bId || aId === bId) {
    ui.notifications.warn('A bout needs two different combatants.');
    return null;
  }
  const bouts = getBouts(combat);
  if (bouts.some((b) => (b.a === aId && b.b === bId) || (b.a === bId && b.b === aId))) {
    ui.notifications.warn('Those combatants are already in a bout.');
    return null;
  }
  if (!length) {
    const ranks = [aId, bId].map((id) => actorReach(combat.combatants.get(id)?.actor).rank);
    length = weaponLengthKeys()[Math.max(0, ...ranks)];
  }
  const bout = { id: foundry.utils.randomID(), a: aId, b: bId, length };
  await setBouts(combat, [...bouts, bout]);
  return bout;
}

/** End a bout. */
export async function removeBout(combat, boutId) {
  return setBouts(combat, getBouts(combat).filter((b) => b.id !== boutId));
}

/** Change a bout's current Combat Length (as fighters close or open distance). */
export async function setBoutLength(combat, boutId, length) {
  return setBouts(combat, getBouts(combat).map((b) => (b.id === boutId ? { ...b, length } : b)));
}

/**
 * Reorder turns so that within every bout the fighter with reach advantage acts first. The input is
 * already in initiative order; that order is kept wherever no bout says otherwise.
 * Reach is a strict ranking, so the bout constraints can never form a cycle.
 * @param {Combat} combat
 * @param {Combatant[]} turns  Combatants in initiative order.
 * @returns {Combatant[]}
 */
export function orderTurnsByReach(combat, turns) {
  const bouts = getBouts(combat);
  if (!bouts.length) return turns;
  const reach = new Map(turns.map((c) => [c.id, actorReach(c.actor)]));
  const before = new Map(turns.map((c) => [c.id, new Set()])); // id → ids that must act first
  for (const bout of bouts) {
    if (!reach.has(bout.a) || !reach.has(bout.b)) continue;
    const cmp = compareReach(reach.get(bout.a), reach.get(bout.b));
    if (cmp > 0) before.get(bout.b).add(bout.a);
    else if (cmp < 0) before.get(bout.a).add(bout.b);
  }
  // Walk in initiative order; when a combatant comes up, anyone with reach advantage over them in a
  // bout acts just before them (so a bout happens at its earliest initiative, reach deciding who strikes first).
  const byId = new Map(turns.map((c) => [c.id, c]));
  const rank = new Map(turns.map((c, i) => [c.id, i]));
  const ordered = [];
  const state = new Map(); // id → 'visiting' | 'placed'
  const visit = (c) => {
    if (state.has(c.id)) return; // Placed, or a cycle (impossible with a strict ranking).
    state.set(c.id, 'visiting');
    const preds = [...before.get(c.id)].sort((x, y) => rank.get(x) - rank.get(y));
    for (const id of preds) visit(byId.get(id));
    state.set(c.id, 'placed');
    ordered.push(c);
  };
  for (const c of turns) visit(c);
  return ordered;
}

/** Re-sort a combat's turns after its bouts or a fighter's weapons change. */
export async function refreshBoutOrder(combat) {
  if (!combat) return;
  const currentId = combat.combatant?.id;
  combat.setupTurns();
  // Keep the turn on the combatant who was acting (the turn is stored as an index).
  if (game.user.isActiveGM && combat.started && currentId) {
    const idx = combat.turns.findIndex((c) => c.id === currentId);
    if (idx >= 0 && idx !== combat.turn) await combat.update({ turn: idx }, { turnEvents: false });
  }
  if (combat.isView) ui.combat.render();
}

/** Item hook: re-sort combats when a fighter's weapons (or Lightning Reflexes) change. */
export function onWeaponChanged(item, changes) {
  const actor = item.parent;
  if (!(actor instanceof Actor)) return;
  const relevant = item.type === 'samuraiAbility'
    ? item.name === 'Lightning Reflexes'
    : WEAPON_TYPES.includes(item.type) && (!changes || ['equipped', 'weaponLength'].some((k) => foundry.utils.hasProperty(changes, `system.${k}`)));
  if (!relevant) return;
  for (const combat of game.combats ?? []) {
    if (!getBouts(combat).length) continue;
    if (combat.combatants.some((c) => c.actor === actor)) refreshBoutOrder(combat);
  }
}

/* -------------------------------------------- */
/*  Weapon length penalties on rolls            */
/* -------------------------------------------- */

const hasAbility = (actor, name) => !!actor?.items?.some((i) => i.type === 'samuraiAbility' && i.name === name);

/** Skills whose rolls default to counting as a bout action (weapon attacks and parries). */
const BOUT_SKILLS = ['melee', 'unarmed'];

/** The actor's equipped weapons. */
export function equippedWeapons(actor) {
  return (actor?.items ?? []).filter((i) => WEAPON_TYPES.includes(i.type) && i.system.equipped && weaponLengthKeys().includes(i.system.weaponLength));
}

/** The bouts the actor is in, in the current combat, with each bout's opponent. */
export function actorBouts(actor) {
  const combat = game.combat;
  if (!combat || !actor) return [];
  const mine = new Set(combat.combatants.filter((c) => c.actor === actor).map((c) => c.id));
  return getBouts(combat)
    .filter((b) => mine.has(b.a) || mine.has(b.b))
    .map((b) => ({ ...b, opponent: combat.combatants.get(mine.has(b.a) ? b.b : b.a) }));
}

/**
 * Dice penalty for fighting with a weapon of one length at a bout's Combat Length: one die per step
 * of difference either way. Close Combat ignores the penalty for being below the weapon's length
 * (weapon longer than the bout) unless an enclosed space constricts the length. Unarmed counts as Short.
 * @returns {{dice: number, note: string|null}}
 */
export function lengthPenalty(weaponLength, boutLength, { closeCombat = false, enclosed = false } = {}) {
  const keys = weaponLengthKeys();
  const w = Math.max(0, keys.indexOf(weaponLength));
  const b = keys.indexOf(boutLength);
  if (b < 0 || w === b) return { dice: 0, note: null };
  const steps = Math.abs(w - b);
  if (w > b && closeCombat && !enclosed) return { dice: 0, note: 'Close Combat: no penalty below weapon length' };
  const where = w < b ? 'shorter than' : 'longer than';
  return { dice: -steps, note: `Weapon ${where} the ${weaponLengthLabel(boutLength)} Combat Length −${steps}` };
}

/** The equipped weapon (or unarmed) with the smallest penalty at a Combat Length. */
function bestWeapon(actor, boutLength, opts) {
  const options = [...equippedWeapons(actor).map((w) => ({ id: w.id, name: w.name, length: w.system.weaponLength })), { id: 'unarmed', name: 'Unarmed', length: 'short' }];
  return options.reduce((best, o) => (lengthPenalty(o.length, boutLength, opts).dice > lengthPenalty(best.length, boutLength, opts).dice ? o : best));
}

/**
 * The "Bout" section of a roll dialog: which bout the roll is for and which weapon is used.
 * Defaults to the bout against the targeted token, or the first bout for Melee/Unarmed rolls.
 */
export function boutRollHtml(actor, keys, { maneuver = null, opponentTokenId = null } = {}) {
  const bouts = actorBouts(actor);
  if (!bouts.length) return '';
  const targeted = new Set([...(game.user.targets ?? [])].map((t) => t.id));
  if (opponentTokenId) targeted.add(opponentTokenId);
  const isBoutSkill = keys.some((k) => BOUT_SKILLS.includes(k));
  // A maneuver picks its own weapon (in its section), so only the bout is asked here.
  if (maneuver) {
    const defaultBout = bouts.find((b) => targeted.has(b.opponent?.tokenId)) ?? (isBoutSkill ? bouts[0] : null);
    const boutOptions = ['<option value="">Not a bout action</option>', ...bouts.map((b) =>
      `<option value="${b.id}" ${b === defaultBout ? 'selected' : ''}>vs ${escape(b.opponent?.name)} (${escape(weaponLengthLabel(b.length))})</option>`)].join('');
    const reachNote = maneuver.system.ignoresReach
      ? 'This maneuver ignores reach penalties.'
      : '−1 die per step the weapon (after any Reach change) is shorter or longer than the bout\'s Combat Length.';
    const closeCombat = hasAbility(actor, 'Close Combat') && !maneuver.system.ignoresReach
      ? '<div class="form-group"><label><input type="checkbox" name="bout-enclosed"/> Enclosed space constricts the Combat Length (Close Combat doesn\'t apply)</label></div>'
      : '';
    return `<fieldset class="ninja-roll-options bout-roll-options"><legend>Bout</legend>
      <div class="form-group"><label>Bout</label><select name="bout-id">${boutOptions}</select></div>
      ${closeCombat}
      <p class="hint">${reachNote}</p>
    </fieldset>`;
  }
  const defaultBout = bouts.find((b) => targeted.has(b.opponent?.tokenId)) ?? (isBoutSkill ? bouts[0] : null);
  const boutOptions = ['<option value="">Not a bout action</option>', ...bouts.map((b) =>
    `<option value="${b.id}" ${b === defaultBout ? 'selected' : ''}>vs ${escape(b.opponent?.name)} (${escape(weaponLengthLabel(b.length))})</option>`)].join('');
  const weaponOptions = ['<option value="">Best fit of equipped weapons</option>', ...equippedWeapons(actor).map((w) =>
    `<option value="${w.id}">${escape(w.name)} (${escape(weaponLengthLabel(w.system.weaponLength))})</option>`), '<option value="unarmed">Unarmed (Short)</option>'].join('');
  const closeCombat = hasAbility(actor, 'Close Combat')
    ? '<div class="form-group"><label><input type="checkbox" name="bout-enclosed"/> Enclosed space constricts the Combat Length (Close Combat doesn\'t apply)</label></div>'
    : '';
  return `<fieldset class="ninja-roll-options bout-roll-options"><legend>Bout</legend>
    <div class="form-group"><label>Bout</label><select name="bout-id">${boutOptions}</select></div>
    <div class="form-group"><label>Weapon</label><select name="bout-weapon">${weaponOptions}</select></div>
    ${closeCombat}
    <p class="hint">−1 die per step your weapon is shorter or longer than the bout's Combat Length.</p>
  </fieldset>`;
}

/**
 * Work out the weapon length penalty for a roll from the dialog's Bout section.
 * @param {Actor} actor
 * @param {(name: string) => string} value  Reads a dialog field's value
 * @param {(name: string) => boolean} checked  Reads a dialog checkbox
 * @param {object} [maneuver]  From a maneuver: the weapon it uses and its reach change.
 * @param {string} [maneuver.weaponId]  Weapon item id, or 'unarmed'
 * @param {number} [maneuver.reachShift]  Steps added to the weapon's length (Reach X)
 * @param {boolean} [maneuver.ignoreReach]  Ign. Reach / Grapple
 * @returns {{dice: number, note: string|null}}
 */
export function boutRollModifiers(actor, value, checked, maneuver = null) {
  const bout = actorBouts(actor).find((b) => b.id === value('bout-id'));
  if (!bout) return { dice: 0, note: null };
  if (maneuver?.ignoreReach) return { dice: 0, note: 'Ignores reach penalties' };
  const opts = { closeCombat: hasAbility(actor, 'Close Combat'), enclosed: checked('bout-enclosed') };
  const weaponId = maneuver ? maneuver.weaponId : value('bout-weapon');
  const weapon = weaponId === 'unarmed'
    ? { name: 'Unarmed', length: 'short' }
    : weaponId
      ? { name: actor.items.get(weaponId)?.name, length: actor.items.get(weaponId)?.system.weaponLength || 'short' }
      : bestWeapon(actor, bout.length, opts);
  let length = weapon.length;
  const shift = maneuver?.reachShift ?? 0;
  if (shift) {
    const keys = weaponLengthKeys();
    length = keys[Math.min(keys.length - 1, Math.max(0, Math.max(0, keys.indexOf(length)) + shift))];
  }
  const result = lengthPenalty(length, bout.length, opts);
  const reachText = shift ? ` (Reach ${shift > 0 ? '+' : ''}${shift}: ${weaponLengthLabel(length)})` : '';
  return { dice: result.dice, note: result.note ? `${weapon.name}${reachText}: ${result.note}` : null };
}

/* -------------------------------------------- */
/*  Combat Tracker                              */
/* -------------------------------------------- */

/** Ask the GM for the two fighters of a new bout (prefilled from the controlled and targeted tokens). */
export async function promptCreateBout(combat) {
  const combatants = combat.turns.filter((c) => c.actor);
  if (combatants.length < 2) {
    ui.notifications.warn('A bout needs at least two combatants.');
    return;
  }
  const byToken = (token) => combatants.find((c) => c.tokenId === token?.id)?.id;
  const first = byToken(canvas.tokens?.controlled[0]) ?? combatants[0].id;
  const second = [...(game.user.targets ?? [])].map(byToken).find((id) => id && id !== first)
    ?? combatants.find((c) => c.id !== first).id;
  const options = (selected) => combatants
    .map((c) => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${escape(c.name)} (${escape(weaponLengthLabel(actorReach(c.actor).length))})</option>`)
    .join('');
  const lengths = `<option value="">Longest weapon</option>${weaponLengthKeys()
    .map((k) => `<option value="${k}">${escape(weaponLengthLabel(k))}</option>`).join('')}`;
  const data = await foundry.applications.api.DialogV2.input({
    window: { title: 'New Bout' },
    content: `
      <div class="form-group"><label>Fighter</label><select name="a">${options(first)}</select></div>
      <div class="form-group"><label>Opponent</label><select name="b">${options(second)}</select></div>
      <div class="form-group"><label>Combat Length</label><select name="length">${lengths}</select></div>`,
    ok: { label: 'Start Bout', icon: 'fa-solid fa-swords' },
  });
  if (data) await createBout(combat, data.a, data.b, data.length || null);
}

/** One fighter of a bout, for the tracker. */
function fighterHtml(combat, bout, id, reach) {
  const c = combat.combatants.get(id);
  const best = bestWeapon(c.actor, bout.length, { closeCombat: hasAbility(c.actor, 'Close Combat') });
  const { dice } = lengthPenalty(best.length, bout.length, { closeCombat: hasAbility(c.actor, 'Close Combat') });
  const warn = dice
    ? ` <i class="fa-solid fa-triangle-exclamation cb-bout-below" data-tooltip="${escape(`${best.name} (${weaponLengthLabel(best.length)}): ${dice} dice at this Combat Length`)}"></i>`
    : '';
  return `<span class="cb-bout-fighter" data-tooltip="${escape(reach.weapon?.name ?? 'No equipped weapon')}">${escape(c.name)} <em>(${escape(weaponLengthLabel(reach.length))})</em>${warn}</span>`;
}

/** renderCombatTracker hook: add the Bouts panel and each combatant's reach and opponents. */
export function renderBoutTracker(app, element) {
  const html = element instanceof HTMLElement ? element : element?.[0];
  const combat = app.viewed;
  const tracker = html?.querySelector('ol.combat-tracker');
  html?.querySelector('.cb-bouts')?.remove();
  if (!combat || !tracker) return;
  const isGM = game.user.isGM;
  const visible = (id) => combat.combatants.get(id)?.visible;
  const bouts = getBouts(combat).filter((b) => visible(b.a) && visible(b.b));
  const reaches = new Map(combat.combatants.map((c) => [c.id, actorReach(c.actor)]));

  // Per-combatant line: reach and current opponents.
  for (const li of tracker.querySelectorAll('li.combatant')) {
    const id = li.dataset.combatantId;
    const opponents = bouts.filter((b) => b.a === id || b.b === id).map((b) => combat.combatants.get(b.a === id ? b.b : b.a).name);
    const line = document.createElement('div');
    line.className = 'cb-combatant-bouts';
    line.innerHTML = `<i class="fa-solid fa-sword"></i> ${escape(weaponLengthLabel(reaches.get(id)?.length))}`
      + (opponents.length ? ` · vs ${opponents.map(escape).join(', ')}` : '');
    li.querySelector('.token-name')?.append(line);
  }

  if (!bouts.length && !isGM) return;
  const lengthSelect = (bout) => `<select class="cb-bout-length" data-tooltip="Combat Length">${weaponLengthKeys()
    .map((k) => `<option value="${k}" ${k === bout.length ? 'selected' : ''}>${escape(weaponLengthLabel(k))}</option>`).join('')}</select>`;
  const rows = bouts.map((bout) => {
    const ra = reaches.get(bout.a);
    const rb = reaches.get(bout.b);
    const cmp = compareReach(ra, rb);
    const firstName = cmp ? combat.combatants.get(cmp > 0 ? bout.a : bout.b).name : null;
    const order = firstName ? `${escape(firstName)} acts first (reach)` : 'Equal reach: initiative decides';
    return `<li class="cb-bout" data-bout-id="${bout.id}">
      <div class="cb-bout-fighters">${fighterHtml(combat, bout, bout.a, ra)} <span class="cb-bout-vs">vs</span> ${fighterHtml(combat, bout, bout.b, rb)}</div>
      <div class="cb-bout-meta">
        ${isGM ? lengthSelect(bout) : `<span>${escape(weaponLengthLabel(bout.length))}</span>`}
        <span class="cb-bout-order">${order}</span>
        ${isGM ? '<a class="cb-bout-remove" data-tooltip="End Bout"><i class="fa-solid fa-xmark"></i></a>' : ''}
      </div>
    </li>`;
  }).join('');

  const section = document.createElement('section');
  section.className = 'cb-bouts';
  section.innerHTML = `
    <header class="cb-bouts-header">
      <h4><i class="fa-solid fa-swords"></i> Bouts</h4>
      ${isGM ? '<a class="cb-bout-create"><i class="fa-solid fa-plus"></i> New Bout</a>' : ''}
    </header>
    ${rows ? `<ol class="plain">${rows}</ol>` : '<p class="cb-bouts-empty">No bouts.</p>'}`;
  tracker.after(section);

  if (!isGM) return;
  section.querySelector('.cb-bout-create')?.addEventListener('click', () => promptCreateBout(combat));
  for (const li of section.querySelectorAll('.cb-bout')) {
    const id = li.dataset.boutId;
    li.querySelector('.cb-bout-remove')?.addEventListener('click', () => removeBout(combat, id));
    li.querySelector('.cb-bout-length')?.addEventListener('change', (ev) => setBoutLength(combat, id, ev.currentTarget.value));
  }
}
