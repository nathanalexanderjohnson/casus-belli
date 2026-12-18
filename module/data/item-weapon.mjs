import CasusBelliItemBase from './base-item.mjs';

/**
 * A weapon or shield (Castle Smithy). Melee weapons use Swing/Thrust/Defense and a length (reach,
 * used by bouts); ranged weapons use Shoot TN, Range and Damage; shields use Block/Shieldbash TN,
 * Damage, AV, Hardness and Size. Stats that don't apply are left blank.
 */
export default class CasusBelliWeapon extends CasusBelliItemBase {
  static defineSchema() {
    const fields = foundry.data.fields;
    const schema = super.defineSchema();
    const optionalNumber = () => new fields.NumberField({ required: true, nullable: true, initial: null });
    const text = () => new fields.StringField({ required: true, blank: true, initial: '' });

    schema.category = new fields.StringField({ required: true, blank: false, initial: 'blade' });
    schema.weaponType = text(); // As listed on the sheet: Blade, Dagger, Bow, Flatbow, Pistol...
    schema.equipped = new fields.BooleanField({ required: true, initial: false });
    schema.quantity = new fields.NumberField({ required: true, nullable: false, integer: true, initial: 1, min: 0 });
    schema.weight = new fields.NumberField({ required: true, nullable: false, initial: 0, min: 0 });
    schema.cost = text(); // In sous; "-" when it can't be bought.
    schema.traits = text(); // Comma-separated, e.g. "Two-Handed, Heavy, AP 2".

    // Melee
    schema.weaponLength = text(); // A key of CONFIG.CASUSBELLI.weaponLengths; blank for ranged weapons and shields.
    schema.swingTn = optionalNumber();
    schema.thrustTn = optionalNumber();
    schema.defense = optionalNumber();
    schema.swingDamage = text();
    schema.thrustDamage = text();

    // Ranged
    schema.shootTn = optionalNumber();
    schema.range = optionalNumber();

    // Shields
    schema.blockTn = optionalNumber();
    schema.bashTn = optionalNumber();
    schema.av = optionalNumber();
    schema.hardness = optionalNumber();
    schema.size = text();

    // Ranged and shield damage
    schema.damage = text();

    return schema;
  }

  /** Whether the weapon is used in melee (has Swing/Thrust stats). */
  get isMelee() {
    return !['ranged', 'shield'].includes(this.category);
  }

  /** One-line stat summary for lists. */
  get summary() {
    const part = (label, tn, dmg) => (tn == null && !dmg ? null : `${label} ${tn ?? '—'}${dmg ? ` (${dmg})` : ''}`);
    let parts;
    if (this.category === 'ranged') {
      parts = [part('Shoot', this.shootTn, this.damage), this.range != null ? `Range ${this.range}` : null];
    } else if (this.category === 'shield') {
      parts = [`Block ${this.blockTn ?? '—'}`, part('Bash', this.bashTn, this.damage), this.av != null ? `AV ${this.av}` : null];
    } else {
      parts = [part('Swing', this.swingTn, this.swingDamage), part('Thrust', this.thrustTn, this.thrustDamage), this.defense != null ? `Def ${this.defense}` : null];
    }
    return parts.filter(Boolean).join(' · ');
  }
}
