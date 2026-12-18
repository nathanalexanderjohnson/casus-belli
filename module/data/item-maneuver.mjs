import CasusBelliItemBase from './base-item.mjs';

/**
 * A combat maneuver (Maneuvers v2): tier, Stamina cost, tags, requirements, and how it rolls.
 * Using it (see helpers/maneuvers.mjs) spends the Stamina and Tempo and opens the roll dialog.
 */
export default class CasusBelliManeuver extends CasusBelliItemBase {
  static defineSchema() {
    const fields = foundry.data.fields;
    const schema = super.defineSchema();
    const text = () => new fields.StringField({ required: true, blank: true, initial: '' });

    schema.tier = new fields.StringField({ required: true, blank: false, initial: 'basic' });
    /** Stamina cost; null when the maneuver has none ("N/A"). */
    schema.stamina = new fields.NumberField({ required: true, nullable: true, integer: true, initial: null, min: 0 });
    /** "Variable" / "1 + Variable": extra Stamina chosen when used. */
    schema.staminaVariable = new fields.BooleanField({ required: true, initial: false });
    schema.requirements = text();
    schema.tags = new fields.ArrayField(new fields.StringField({ max: 50 }), { initial: [] });
    /** Limited maneuvers: used this scene (cleared by End Scene). */
    schema.used = new fields.BooleanField({ required: true, initial: false });
    /** Gains Tempo: '' | 'use' | 'success'. */
    schema.grantsTempo = text();

    schema.roll = new fields.SchemaField({
      primary: text(), // Attribute or skill key; blank = no roll.
      secondary: text(), // Attribute, skill or 'combatantRank'; blank = player chooses.
      tnSource: text(), // See CONFIG.CASUSBELLI.maneuverTnSources.
      tn: new fields.NumberField({ required: true, nullable: true, integer: true, initial: null, min: 1, max: 10 }),
      fixedDice: new fields.NumberField({ required: true, nullable: true, integer: true, initial: null, min: 1 }),
      diceMod: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 0 }),
      tempoDice: text(), // '' | 'always' | 'conditional'
    });

    return schema;
  }

  /** Older maneuvers stored `cost` and `requiresTempo`. */
  static migrateData(source) {
    if (source.cost !== undefined && source.stamina === undefined) source.stamina = source.cost || null;
    if (source.requiresTempo) {
      source.tags ??= [];
      if (!source.tags.includes('Tempo')) source.tags.push('Tempo');
    }
    return super.migrateData(source);
  }

  /** The Reach X tag: {shift, optional} or null. */
  get reach() {
    for (const tag of this.tags) {
      const m = tag.match(/^Reach\s*([+-])\s*(\d+)\s*(Opt\.?)?$/i);
      if (m) return { shift: (m[1] === '-' ? -1 : 1) * Number(m[2]), optional: Boolean(m[3]) };
    }
    return null;
  }

  /** Ignores weapon length penalties (Ign. Reach, or Grapple: always at Grapple reach). */
  get ignoresReach() {
    return this.tags.includes('Ign. Reach') || this.tags.includes('Grapple');
  }

  get requiresTempo() { return this.tags.includes('Tempo'); }
  get limited() { return this.tags.includes('Limited'); }
  get isDefense() { return this.tags.includes('Defense'); }

  /** Stamina shown in lists: "—", "2", "Var.", "1 + Var.". */
  get staminaLabel() {
    if (this.staminaVariable) return this.stamina ? `${this.stamina} + Var.` : 'Var.';
    return this.stamina == null ? '—' : String(this.stamina);
  }
}
