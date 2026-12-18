export const CASUSBELLI = {};

/**
 * Body locations shared by wounds (single-value dropdown) and armor (per-location checkboxes).
 * Each entry exposes:
 *   label – the human-readable name used as the wound bodyLocation value and display text.
 *   field – the corresponding boolean field name on the armor data model.
 * @type {Array<{label: string, field: string}>}
 */
CASUSBELLI.bodyLocations = [
  { label: 'Head',  field: 'locationHead'  },
  { label: 'Arms',  field: 'locationArms'  },
  { label: 'Chest', field: 'locationChest' },
  { label: 'Legs',  field: 'locationLegs'  },
];

/**
 * The set of Attributes used within the system.
 * @type {Object}
 */
CASUSBELLI.attributes = {
  str: 'CASUSBELLI.Attribute.Str.long',
  agi: 'CASUSBELLI.Attribute.Agi.long',
  end: 'CASUSBELLI.Attribute.End.long',
  wil: 'CASUSBELLI.Attribute.Wil.long',
  wit: 'CASUSBELLI.Attribute.Wit.long',
  ins: 'CASUSBELLI.Attribute.Ins.long',
};

CASUSBELLI.attributeAbbreviations = {
  str: 'CASUSBELLI.Attribute.Str.abbr',
  agi: 'CASUSBELLI.Attribute.Agi.abbr',
  end: 'CASUSBELLI.Attribute.End.abbr',
  wil: 'CASUSBELLI.Attribute.Wil.abbr',
  wit: 'CASUSBELLI.Attribute.Wit.abbr',
  ins: 'CASUSBELLI.Attribute.Ins.abbr',
};

/**
 * The set of Skills used within the system.
 * @type {Object}
 */
CASUSBELLI.skills = {
  athletics: 'CASUSBELLI.Skill.Athletics',
  unarmed: 'CASUSBELLI.Skill.Unarmed',
  melee: 'CASUSBELLI.Skill.Melee',
  ranged: 'CASUSBELLI.Skill.Ranged',
  stealth: 'CASUSBELLI.Skill.Stealth',
  survival: 'CASUSBELLI.Skill.Survival',
  riding: 'CASUSBELLI.Skill.Riding',
  persuasion: 'CASUSBELLI.Skill.Persuasion',
  intimidation: 'CASUSBELLI.Skill.Intimidation',
  subterfuge: 'CASUSBELLI.Skill.Subterfuge',
  performance: 'CASUSBELLI.Skill.Performance',
  etiquette: 'CASUSBELLI.Skill.Etiquette',
  awareness: 'CASUSBELLI.Skill.Awareness',
  empathy: 'CASUSBELLI.Skill.Empathy',
  leadership: 'CASUSBELLI.Skill.Leadership',
  tactics: 'CASUSBELLI.Skill.Tactics',
  scholarship: 'CASUSBELLI.Skill.Scholarship',
  stewardship: 'CASUSBELLI.Skill.Stewardship',
  crafting: 'CASUSBELLI.Skill.Crafting',
  medicine: 'CASUSBELLI.Skill.Medicine',
};

/**
 * Canonical list of maneuver tags available system-wide.
 * These are merged with any tags found on existing world maneuver items
 * when building the tag picker in the maneuver sheet.
 * @type {string[]}
 */
CASUSBELLI.maneuverTags = [
  'Defense',
  'Grapple',
  'Ign. Reach',
  'Instant',
  'Limited',
  'Reach +1',
  'Reach +1 Opt.',
  'Reach -1',
  'Reach -1 Opt.',
  'Repeatable',
  'Secondary',
  'Tempo',
  'Unarmed',
  'Void',
];

/** Rules text of the maneuver tags (Maneuvers v2 key). "Reach X" covers every Reach tag. */
CASUSBELLI.maneuverTagRules = {
  'Defense': 'May be performed in reaction to an attack',
  'Grapple': 'May only be performed if you in a dominant position in a Grapple. All Grapple maneuvers are performed at Grapple reach regardless of normal reach.',
  'Ign. Reach': 'Ignore any reach penalties',
  'Instant': 'May be used out of normal turn sequence as described by the maneuver',
  'Reach X': 'Increase or decrease the reach of your weapon by X for this maneuver. If Opt. is included at the end the reach change is optional. On a success you may either close to your normal reach or the new reach.',
  'Secondary': 'May be performed as a secondary action',
  'Void': "Counts as a Void maneuver even if doesn't include Void in the name",
  'Tempo': 'You must have Tempo to execute this maneuver. After completing it the Tempo is spent.',
  'Limited': 'You may only use this Maneuver once per scene.',
  'Repeatable': 'May be used multiple times per round against additional triggers of the effect.',
};

/** Maneuver tiers, in order. */
CASUSBELLI.maneuverTiers = {
  basic: 'Basic',
  intermediate: 'Intermediate',
  expert: 'Expert',
  master: 'Master',
  legendary: 'Legendary',
};

/** Where a maneuver's roll takes its TN from: a stat of the weapon used. */
CASUSBELLI.maneuverTnSources = {
  '': 'Default TN',
  swing: 'Weapon Swing TN',
  thrust: 'Weapon Thrust TN',
  swingOrThrust: 'Swing or Thrust TN (chosen)',
  defense: 'Weapon Defense (shield: Block TN)',
  block: 'Shield Block TN',
  bash: 'Shield Shieldbash TN',
  shoot: 'Weapon Shoot TN',
};

/** "As if you had spent Tempo": how a maneuver grants the Tempo dice. */
CASUSBELLI.maneuverTempoDice = {
  '': 'No',
  always: 'Always',
  conditional: 'When its condition is met (asked)',
};

/** When a maneuver grants Tempo. */
CASUSBELLI.maneuverGrantsTempo = {
  '': 'No',
  use: 'When used',
  success: 'On a success',
};

/** Dice added by spending Tempo on a roll (or by a maneuver that counts as spending it). */
CASUSBELLI.tempoDice = 2;

// Maneuvers usable once per combat round with each weapon (a warning, not a block).
CASUSBELLI.oncePerRoundManeuvers = ['Parry'];

// Maneuvers that need an equipped shield (a warning, not a block).
// Defensive maneuvers without the Defense tag (offered by an attack's Defend button).
CASUSBELLI.extraDefenseManeuvers = ['Desperate Parry'];

// Maneuvers rolled with these skills are attacks (their card gets a Defend button), unless defensive.
CASUSBELLI.attackSkills = ['melee', 'unarmed', 'ranged'];

// The maneuver whose cost the Ally Defense button adds (when the defender knows it).
CASUSBELLI.allyDefenseManeuver = 'Ally Defense';

// Maneuvers that change an attack's damage: weapon replaces the Weapon Damage, bonus adds to it.
CASUSBELLI.maneuverDamage = {
  'Kick': { weapon: '1b' },
  'Power Strike': { bonus: 2 },
};

CASUSBELLI.shieldManeuvers = ['Block', 'Shield Bind', 'Shield Bash'];

/**
 * Skills grouped by category for display on the character sheet.
 * @type {Object}
 */
CASUSBELLI.skillGroups = {
  physical: {
    label: 'Physical',
    skills: ['athletics', 'unarmed', 'melee', 'ranged', 'stealth', 'survival', 'riding'],
  },
  social: {
    label: 'Social',
    skills: ['persuasion', 'intimidation', 'subterfuge', 'performance', 'etiquette', 'awareness', 'empathy'],
  },
  professional: {
    label: 'Professional',
    skills: ['leadership', 'tactics', 'scholarship', 'stewardship', 'crafting', 'medicine'],
  },
};

/* -------------------------------------------- */
/*  Ninja                                       */
/* -------------------------------------------- */

/**
 * Ninja skills. These live in system.ninjaSkills (not CASUSBELLI.skills) so only ninja get them.
 * Locked skills are shown but cannot be used yet (no rules available).
 * @type {Object<string, {label: string, locked?: boolean}>}
 */
CASUSBELLI.ninjaSkills = {
  ninjutsu: { label: 'Ninjutsu' },
  taijutsu: { label: 'Taijutsu' },
  genjutsu: { label: 'Genjutsu' },
  senjutsu: { label: 'Senjutsu', locked: true },
};

/** Elemental affinities a ninja may possess. */
CASUSBELLI.elements = {
  fire: 'Fire',
  wind: 'Wind',
  lightning: 'Lightning',
  earth: 'Earth',
  water: 'Water',
};

/** Element choices for a technique (includes "none" for N/A). */
CASUSBELLI.techniqueElements = {
  none: 'N/A',
  ...CASUSBELLI.elements,
};

/** Technique categories. Bloodline techniques are tied to a specific bloodline. */
CASUSBELLI.techniqueCategories = {
  ninjutsu: 'Ninjutsu',
  taijutsu: 'Taijutsu',
  genjutsu: 'Genjutsu',
  senjutsu: 'Senjutsu',
  bloodline: 'Bloodline',
};

/**
 * Technique ranks: base learning cost (progress) and minimum Arcane Might to learn normally.
 * S rank techniques can only be gained through roleplay.
 */
CASUSBELLI.techniqueRanks = {
  D: { label: 'D', cost: 10, minArcaneMight: 0 },
  C: { label: 'C', cost: 20, minArcaneMight: 2 },
  B: { label: 'B', cost: 50, minArcaneMight: 3 },
  A: { label: 'A', cost: 100, minArcaneMight: 4 },
  S: { label: 'S', cost: null, minArcaneMight: null },
};

/** How often a technique may be used. */
CASUSBELLI.techniqueFrequencies = {
  atWill: 'At Will',
  scene: 'Once per Scene',
  rest: 'Once per Rest',
};

/** Which roll (if any) a technique calls for. Ninja skills roll skill + Agility. */
CASUSBELLI.techniqueRolls = {
  none: 'No Roll',
  ninjutsu: 'Ninjutsu',
  taijutsu: 'Taijutsu',
  genjutsu: 'Genjutsu',
  arcaneMight: 'Ninja Ability (Arcane Might)',
};

/** Starting technique progress by Arcane Might (cumulative). */
CASUSBELLI.startingTechniqueProgress = [
  { arcaneMight: 1, points: 30, ranks: 'D' },
  { arcaneMight: 2, points: 60, ranks: 'D or C' },
  { arcaneMight: 3, points: 150, ranks: 'D, C or B' },
];

/** Bloodline potency: bonus chakra and learning cost modifier (progress). */
CASUSBELLI.bloodlinePotencies = {
  meager: { label: 'Meager', chakra: 2, learningModifier: -20, note: '' },
  modest: { label: 'Modest', chakra: 4, learningModifier: -10, note: '' },
  standard: { label: 'Standard', chakra: 6, learningModifier: 0, note: '' },
  vast: { label: 'Vast', chakra: 9, learningModifier: 10, note: '' },
  immense: { label: 'Immense', chakra: 14, learningModifier: 20, note: 'Costs one boon point.' },
  monstrous: { label: 'Monstrous', chakra: 20, learningModifier: 30, note: 'Costs two boon points and requires GM approval.' },
};

/**
 * Special bloodlines.
 *  stageLabel/minStage/maxStage – an optional progression track (tomoe, gates open, seals opened).
 *  canManifest                  – the bloodline can be toggled active (manifested).
 *  variants                     – sub-types (e.g. which creature is sealed in a Jinchuriki).
 */
CASUSBELLI.bloodlines = {
  byakugan: { label: 'Byakugan', canManifest: true },
  sharingan: { label: 'Sharingan', canManifest: true, stageLabel: 'Tomoe', minStage: 1, maxStage: 3 },
  divineLineage: { label: 'Divine Lineage' },
  mixedAffinity: { label: 'Mixed Affinity' },
  eightGates: { label: 'Eight Gates', stageLabel: 'Gates Open', minStage: 0, maxStage: 5 },
  jinchuriki: {
    label: 'Jinchuriki',
    stageLabel: 'Seals Opened',
    minStage: 0,
    maxStage: 8,
    variants: {
      devouringFlame: { label: 'The Devouring Flame', element: 'fire' },
    },
  },
};

/** The Eight Gates that currently have rules, in opening order. */
CASUSBELLI.eightGates = [
  'Gate of Opening',
  'Gate of Healing',
  'Gate of Life',
  'Gate of Pain',
  'Gate of Limit',
];

/**
 * Jinchuriki flaws. A new Jinchuriki starts with at least one; more may be gained through
 * roleplay, and the creature within may remove them (so zero flaws is allowed).
 */
CASUSBELLI.jinchurikiFlaws = {
  sealedPower: {
    label: 'Sealed Power',
    description: 'The creature within disdains you and prevents you from using its powers. Your Arcane Might falls by one.',
  },
  brokenMind: {
    label: 'Broken Mind',
    description: 'Automatically fail rolls with zero successes to resist a mental effect such as Genjutsu, so long as they do not deal damage to you.',
  },
  wrackedByPain: {
    label: 'Wracked by Pain',
    description: 'Suffer four Pain which may not be reduced in any way save by a power of equal or greater Arcane Might than the creature within you.',
  },
  weakenedBody: {
    label: 'Weakened Body',
    description: 'Halve your Stamina and count all your physical stats as one lower, potentially disabling you if this reduces a stat to zero.',
  },
  chakraSeal: {
    label: 'Chakra Seal',
    description: 'Reduce your natural Chakra by ten more. If this reduces your maximum Chakra to zero, you are in a constant state of Chakra exhaustion unless you draw on the power of the creature within you.',
  },
  leakyVessel: {
    label: 'Leaky Vessel',
    description: 'Double the Chakra cost of all your techniques. This does not affect Chakra Surge.',
  },
  allConsuming: {
    label: 'All Consuming',
    description: 'You cannot use any techniques that are of a different element than the creature sealed within you.',
  },
};

/** Physical attributes (halved by Chakra exhaustion, lowered by Weakened Body). */
CASUSBELLI.physicalAttributes = ['str', 'agi', 'end'];

/** Chakra rules constants. */
CASUSBELLI.chakra = {
  surgeCost: 2,
  /** Chakra Surge armor is this plus Arcane Might. */
  surgeArmorBase: 3,
  /** Successes needed on the roll made when spending Chakra you don't have. */
  exhaustionDifficulty: 3,
  /** Default target number for system-made rolls. */
  defaultTn: 6,
  /** Maximum chakra reductions for being a Jinchuriki and for the Chakra Seal flaw. */
  jinchurikiPenalty: 10,
  chakraSealPenalty: 10,
};

/* -------------------------------------------- */
/*  Miko                                        */
/* -------------------------------------------- */

/** Miko traditions. A Miko follows exactly one. */
CASUSBELLI.mikoTraditions = {
  dosojin: 'Dosojin',
  harai: 'Harai',
};

/** Tradition choices for a Miko ability ("" = available to every Miko). */
CASUSBELLI.mikoAbilityTraditions = {
  '': 'Any Miko',
  ...CASUSBELLI.mikoTraditions,
};

/** Rite kinds: blessings on the land, and curses. */
CASUSBELLI.riteKinds = {
  kannagara: 'Kannagara',
  miasma: 'Miasma',
};

/** Miko rules constants. */
CASUSBELLI.miko = {
  /** Maximum Unmei that may be spent on one roll. */
  maxUnmeiPerRoll: 2,
  /** Maximum Favor per level of Arcane Might. */
  favorPerArcaneMight: 30,
  /** Favor cost of the once-per-rest Unmei restore and Talisman re-etch. */
  restFavorCost: 10,
  /** Progress needed to learn an additional Talisman. */
  talismanLearningCost: 100,
  /** Spirit Ward hit points, and the Arcane Might at which it gains them. */
  wardHp: 20,
  wardHpArcaneMight: 5,
  /** Kannagara maintenance capacity by minimum Arcane Might (highest match wins). */
  kannagaraCapacity: [
    { arcaneMight: 7, capacity: 1000 },
    { arcaneMight: 5, capacity: 100 },
    { arcaneMight: 3, capacity: 10 },
    { arcaneMight: 1, capacity: 1 },
  ],
};

/* -------------------------------------------- */
/*  Samurai                                     */
/* -------------------------------------------- */

/** Samurai ability categories. Core abilities are reference cards; their rules are automatic. */
CASUSBELLI.samuraiAbilityCategories = {
  core: 'Core',
  martialSpirit: 'Martial Spirit',
  warriorsPresence: "Warrior's Presence",
  dragonBlood: 'Dragon Blood',
};

/** Bushido infractions and the Stress they inflict. */
CASUSBELLI.bushidoInfractions = {
  minor: { label: 'Minor', formula: '1d4' },
  moderate: { label: 'Moderate', formula: '2d4' },
  major: { label: 'Major', formula: '4d4' },
};

/** Samurai rules constants. */
CASUSBELLI.samurai = {
  /** Retainers a Samurai may maintain, by minimum Arcane Might (highest match wins). */
  retainers: [
    { arcaneMight: 6, count: 1000 },
    { arcaneMight: 4, count: 100 },
    { arcaneMight: 2, count: 10 },
  ],
  /** Martial Spirits whose numeric effects are automated, matched by name (or compendium flag). */
  automatedSpirits: {
    innerStrength: 'Inner Strength',
    feelNoPain: 'Feel No Pain',
  },
};

/**
 * Combat conditions. They replace Foundry's default token status effects (see helpers/conditions.mjs).
 *  next     – the condition you become if you suffer this one again before recovering.
 *  expiry   – 'inflicter': cleared at the end of the inflicting creature's next turn (the default rule);
 *             'manual': lasts until removed (Prone until you stand, Obscured while visibility is limited,
 *             Terrified until you have been away from the fear for a minute);
 *             'rank': Vulnerable, which loses a rank at the end of each of your turns.
 *  penalty  – dice removed from every roll.
 *  situational – a dice penalty that only applies to some rolls; the roll dialog asks with a checkbox.
 *  autoFail – rolls automatically fail with zero successes, except for Instant actions.
 */
CASUSBELLI.conditions = {
  offBalance: {
    label: 'Off-Balance',
    img: 'icons/svg/leg.svg',
    next: 'prone',
    expiry: 'inflicter',
    situational: { dice: 2, label: 'Defensive maneuver, defensive Agility test, or keeping your footing', default: 'defense' },
    description: '<p>Your footing is unstable and is difficult to defend yourself or dodge incoming attacks. Remove two dice from all defensive maneuvers, defensive Agility tests or any test made to maintain your footing. If you suffer the Off-Balance condition again before recovering you are knocked Prone.</p>',
  },
  prone: {
    label: 'Prone',
    img: 'icons/svg/falling.svg',
    expiry: 'manual',
    situational: { dice: 2, label: 'Maneuver other than Grab, Unarmed Defense, or one with the Grapple tag', default: ['melee', 'ranged'] },
    description: '<p>Remove two dice from all Maneuvers save for Grab, Unarmed Defense and those with the Grapple tag and count yourself as in cover against any ranged attack performed outside of melee range. This condition is removed once you stand up. If you are knocked prone while holding Tempo, you lose it.</p><p>While prone you may not perform any movement save to crawl, creatures have a crawl speed of one unless otherwise stated, nor may you utilize any maneuvers that require movement such as any Void maneuver.</p>',
  },
  disoriented: {
    label: 'Disoriented',
    img: 'icons/svg/direction.svg',
    next: 'dazed',
    expiry: 'inflicter',
    description: '<p>You cannot take a secondary action. If you suffer the Disoriented condition again before recovering, become Dazed.</p>',
  },
  dazed: {
    label: 'Dazed',
    img: 'icons/svg/daze.svg',
    next: 'stunned',
    expiry: 'inflicter',
    penalty: 1,
    description: '<p>You cannot take a secondary action, suffer a one dice penalty to all rolls. If you suffer the Dazed condition again before recovering, become Stunned.</p>',
  },
  stunned: {
    label: 'Stunned',
    img: 'icons/svg/paralysis.svg',
    expiry: 'inflicter',
    autoFail: true,
    description: '<p>You cannot take any actions save for Instant actions. Your movement speed is halved. Automatically fail any tests except those made when performing Instant actions with zero successes while suffering this condition.</p>',
  },
  shaken: {
    label: 'Shaken',
    img: 'icons/svg/down.svg',
    next: 'frightened',
    expiry: 'inflicter',
    penalty: 1,
    description: '<p>Suffer a one dice penalty to all rolls. If you suffer the Shaken condition again before recovering, become Frightened.</p>',
  },
  frightened: {
    label: 'Frightened',
    img: 'icons/svg/hazard.svg',
    next: 'terrified',
    expiry: 'inflicter',
    penalty: 1,
    fear: true,
    description: '<p>Suffer a one dice penalty to all rolls or a two dice penalty to any test made against the source of your fear. You cannot willingly move towards the source of your fear if they are in sight or you believe your movement will bring you into their presence without first making a pure Will roll against the same roll that was made to frighten you (the GM should determine a difficulty in the event you were Frightened without a roll). If you attempt and fail this roll you cannot move for the rest of your turn. If you suffer the Frightened condition again before recovering, become Terrified.</p>',
  },
  terrified: {
    label: 'Terrified',
    img: 'icons/svg/terror.svg',
    expiry: 'manual',
    penalty: 1,
    fear: true,
    reducesTo: 'frightened',
    description: '<p>Suffer a one dice penalty to all rolls or a two dice penalty to any test made against the source of your fear. Each turn you must run as far as you are able away from the source of your fear and may not take any other actions unless you are incapable of escaping. If you cannot flee you may fight back or take actions that will best facilitate your immediate escape. After being away from any source of fear for a minute reduce this to the Frightened condition.</p><p>At the start of each turn while under this effect those Touched by Fate may spend a point of Luck to take their turn as normal while Terrified. However even when doing so still suffer any related dice penalties and all other penalties that would be inflicted by the Frightened condition.</p>',
  },
  madness: {
    label: 'Madness',
    img: 'icons/svg/radiation.svg',
    expiry: 'inflicter',
    penalty: 2,
    description: '<p>You cannot take any actions which require attention to detail or great focus while suffering from this condition. At the start of each turn roll a basic d10 test, on a failure you act in an erratic manner, spending your turn attacking the nearest target or performing a different action determined by the GM, on a success you may act as you wish but suffer a two dice penalty to all actions. Those who are Touched by Fate may spend a point of Luck to automatically succeed on the test if failing it would result in them breaking a deeply held conviction.</p>',
  },
  impeded: {
    label: 'Impeded',
    img: 'icons/svg/net.svg',
    expiry: 'inflicter',
    situational: { dice: 1, label: 'Physical action', default: 'physical' },
    description: '<p>Suffer a one dice penalty to all physical actions.</p>',
  },
  vulnerable: {
    label: 'Vulnerable',
    img: 'icons/svg/target.svg',
    expiry: 'rank',
    description: '<p>Increase any damage dealt by the value of your Vulnerable condition. If you are already Vulnerable and suffer an effect that is of equal rank to your current Vulnerable condition, increase your level of Vulnerability by one. For example, if you are Vulnerable 2 and suffer an effect that grants Vulnerable 2 you become Vulnerable 3. If the effect’s rank is greater it simply overrides the previous level, and if it is lesser it has no effect.</p><p>If an ability does not say how long it makes you Vulnerable, assume that your Vulnerable level decreases by one at the end of each of your turns. If it is not stated what rank of Vulnerable is inflicted an ability inflicts Vulnerable 1.</p>',
  },
  obscured: {
    label: 'Obscured',
    img: 'icons/svg/blind.svg',
    expiry: 'manual',
    situational: { dice: 2, label: 'Action requiring sight against a target you have limited visibility towards', default: true },
    description: '<p>When performing an action that requires sight against a target you have limited visibility towards suffer a two dice penalty on that roll. This condition ends when you no longer have limited visibility against your target. Characters may freely move out of a bout, if they are Obscured to all opponents in the bout.</p>',
  },
};

/** Skills that count as physical actions (alongside the physical attributes) for Impeded. */
CASUSBELLI.physicalSkills = ['athletics', 'unarmed', 'melee', 'ranged', 'stealth', 'riding'];

/**
 * Weapon lengths, shortest to longest. In a bout the fighter with the longer equipped weapon (reach
 * advantage) acts first; a bout's Combat Length uses the same steps.
 */
CASUSBELLI.weaponLengths = {
  short: 'Short',
  medium: 'Medium',
  long: 'Long',
  veryLong: 'Very Long',
  extremelyLong: 'Extremely Long',
};

/** Weapon categories (Castle Smithy). Melee weapons have Swing/Thrust; ranged and shields their own stats. */
CASUSBELLI.weaponCategories = {
  blade: 'Blade',
  dagger: 'Dagger',
  polearm: 'Polearm',
  axe: 'Axe',
  maul: 'Maul',
  specialty: 'Specialty',
  ranged: 'Ranged',
  shield: 'Shield',
};

/** Armor layers. */
CASUSBELLI.armorLayers = {
  '': '—',
  skin: 'Skin',
  middle: 'Middle',
  outer: 'Outer',
  middleOuter: 'Middle & Outer',
};

/**
 * Equipment trait glossary (Castle Smithy). Keys are the trait names as written on items; a trait
 * with a value ("AP 2", "Reload 1", "Club (Swing)") is looked up under its generic name.
 */
CASUSBELLI.equipmentTraits = {
  'Concealable': 'May be concealed without requiring a roll to hide the weapon from casual observation',
  'Parry Assist': 'Can be used to parry with another weapon. If so increase the parry by one dice and neither weapon may parry till the start of your next turn. Cannot be used against an attack by a weapon with the Heavy trait.',
  'Heavy': 'Attacks from this weapon may not be parried by a dagger and any parry attempted against this weapon may not benefit from Parry Assist.',
  'AP X': "Subtract X from the target's armor when calculating damage against Hard armor",
  'Haft-Strike': 'Enables Half-Strike maneuvers',
  'Variable Grip X': 'May be wielding in two hands to increase its damage by the amount listed',
  'Flail': 'Blocks and Parries are reduced by two dice against swings from this weapon.',
  'Reload X': 'Must spend X actions reloading this weapon',
  'Anti-Projectile X': 'Reduce the Block TN by X against arrows',
  'Formation Fighting': 'Reduce the Block TN by one when fighting in formation',
  'Emplacable': 'Able to be planted in the ground and hid behind granting you its AV when being fired at by ranged attacks in the direction it is protecting.',
  'Lance': 'Decrease the Thrust Difficulty of the weapon by one and add AP 3 to its attack when done on your first maneuver as part of a mounted charge. After a successful hit roll a 1d10 basic test. On a failure the lance breaks.',
  'Whirling Death': 'You can parry up to two additional times per turn with this weapon at the cost of one Stamina for each additional parry. You may use the Beat maneuver on a number of targets equal to the number you may strike with the Cleave maneuver.',
  'Thin-Blade': 'Allows the weapon to gain the benefits of the dagger specialization.',
  'Throwing': 'Able to be thrown without a penalty',
  'Precise': 'Allows Thrusts from this weapon to benefit from the dagger specialization',
  'Brutal': 'Add your full Strength to the damage of this weapon rather than half your Strength',
  'Weapon Group (Swing or Thrust)': "This grants the Weapon Specialization effect of the listed weapon group in addition to the weapon's normal specialization benefit on a Swing or Thrust type attack. For example Club (Swing) means that the weapon applies the Club specialization effect on a successful Swing type maneuver.",
  'Inaccurate': 'Drop one dice on all attack rolls made with the weapon',
  'Very Inaccurate': 'Drop two dice on all attack rolls made with the weapon',
  'Bullet Proof': 'Ignore AP from ranged attacks except those with the Penetrating trait',
  'Penetrating': 'Allows you to bypass Bullet Proof and apply your AP against armor with that trait',
  'Specialized': 'The armor value of this item is reduced to zero when it is depowered.',
  'Hard': 'Represents metalic armor. While providing no direct benefits or drawbacks has many interactions with other traits.',
  'Woolworm': 'Applies its armor values against Firearm attacks or other non-magical effects that are able to penetrate armor without the Hard tag.',
  'Uncommon': 'Cannot be purchased at a normal market. Only able to be found at large cities or country capitals.',
  'Rare': 'Cannot be purchased without a special contact who can provide this good.',
  'Arming Points': 'Count an entire set of Castle Forged Plate or Fitted Plate as two Weight lighter when wearing this item',
};
