import CasusBelliItemBase from './base-item.mjs';

/** A riding mount (Castle Smithy): armor values, speed, mettle and toughness. */
export default class CasusBelliMount extends CasusBelliItemBase {
  static defineSchema() {
    const fields = foundry.data.fields;
    const schema = super.defineSchema();
    const integer = (initial = 0) => new fields.NumberField({ required: true, nullable: false, integer: true, initial, min: 0 });
    const text = () => new fields.StringField({ required: true, blank: true, initial: '' });

    schema.avs = integer();
    schema.avp = integer();
    schema.avb = integer();
    schema.speed = integer();
    schema.mettle = text(); // Minor, Major, Critical, Lethal
    schema.toughness = integer();
    schema.traits = text();
    schema.cost = text(); // In sous; "-" when it can't be bought.

    return schema;
  }
}
