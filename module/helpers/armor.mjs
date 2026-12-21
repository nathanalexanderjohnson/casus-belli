/**
 * Natural armor: passive armor from class abilities, the same against slashing, piercing and blunt
 * damage on every location. The sheet's armor tracker and the damage calculation both add it to
 * whatever armor is worn.
 */

const plain = (name) => String(name ?? '').replace(/[’‘]/g, "'").trim().toLowerCase();

/**
 * Armor from the Iron Skin technique: half the armor a Chakra Surge adds, rounded up.
 * Zero unless the actor is a ninja who has finished learning it.
 * @param {Actor} actor
 * @returns {number}
 */
export function ironSkinArmor(actor) {
  if (!actor?.system.isNinja) return 0;
  const known = actor.items.some((i) => i.type === 'technique' && plain(i.name) === 'iron skin' && i.system.learned);
  if (!known) return 0;
  return Math.ceil((CONFIG.CASUSBELLI.chakra.surgeArmorBase + (actor.system.arcaneMight ?? 0)) / 2);
}

/**
 * The natural armor protecting an actor at one location.
 * @param {Actor} actor
 * @param {string} locationField  The location's armor field, e.g. "locationHead"
 * @returns {{name: string, av: number, hard: boolean}[]}
 */
export function naturalArmor(actor, locationField) {
  const system = actor?.system;
  if (!system) return [];
  const worn = actor.items.filter((i) => i.type === 'armor' && i.system.equipped);
  const base = 1 + (system.arcaneMight ?? 0);
  const sources = [];

  // Samurai (Steel Body): full on bare locations, half (rounded up) on armored ones.
  if (system.isSamurai) {
    const covered = worn.some((i) => i.system[locationField]);
    sources.push({ name: 'Steel Body', av: covered ? Math.ceil(base / 2) : base, hard: true });
  }

  // Harai Miko (Spellblade): only while wearing no armor at all.
  if (system.isMiko && system.tradition === 'harai' && !worn.length) {
    sources.push({ name: 'Spellblade', av: base, hard: false });
  }

  const ironSkin = ironSkinArmor(actor);
  if (ironSkin) sources.push({ name: 'Iron Skin', av: ironSkin, hard: false });

  return sources;
}
