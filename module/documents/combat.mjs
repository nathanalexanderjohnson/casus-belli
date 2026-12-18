import { conditionsEndTurn, conditionsStartTurn } from '../helpers/conditions.mjs';
import { orderTurnsByReach, refreshBoutOrder } from '../helpers/bouts.mjs';

/**
 * Combat with the turn-based condition rules: the Madness test and Terrified reminder at the start
 * of a creature's turn, and Vulnerable losing a rank at the end of it. Foundry runs these hooks on
 * the active GM's client only.
 *
 * Turn order also respects bouts: within each bout the fighter with the longer weapon acts first.
 * @extends {Combat}
 */
export class CasusBelliCombat extends Combat {
  /** @inheritDoc */
  setupTurns() {
    super.setupTurns();
    const turns = orderTurnsByReach(this, this.turns);
    if (turns === this.turns) return this.turns;
    if (this.turn !== null) turns.forEach((c, i) => (c.turnNumber = i));
    this.turns = turns;
    this.current = this._getCurrentState(turns[this.turn]);
    return this.turns;
  }

  /** @inheritDoc */
  _onUpdate(changed, options, userId) {
    super._onUpdate(changed, options, userId);
    if (foundry.utils.hasProperty(changed, 'flags.casus-belli.bouts')) refreshBoutOrder(this);
  }

  /** @inheritDoc */
  async _onStartTurn(combatant, context) {
    await super._onStartTurn(combatant, context);
    await conditionsStartTurn(combatant.actor);
  }

  /** @inheritDoc */
  async _onEndTurn(combatant, context) {
    await super._onEndTurn(combatant, context);
    await conditionsEndTurn(combatant.actor);
  }
}
