import { conditionsEndTurn, conditionsStartTurn } from '../helpers/conditions.mjs';

/**
 * Combat with the turn-based condition rules: the Madness test and Terrified reminder at the start
 * of a creature's turn, and Vulnerable losing a rank at the end of it. Foundry runs these hooks on
 * the active GM's client only.
 * @extends {Combat}
 */
export class CasusBelliCombat extends Combat {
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
