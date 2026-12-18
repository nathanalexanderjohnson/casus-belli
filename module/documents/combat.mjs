import { conditionsEndTurn, conditionsStartTurn } from '../helpers/conditions.mjs';
import { orderTurnsByReach, refreshBoutOrder } from '../helpers/bouts.mjs';

/** Every pair of natural 10s among a roll's dice adds two successes (a crit). */
function critBonus(roll) {
  const tens = roll.dice.flatMap((d) => d.results).filter((r) => r.active !== false && r.result === 10).length;
  return Math.floor(tens / 2) * 2;
}

/**
 * The initiative roll: a success-counting pool whose total also counts crits.
 * @extends {Roll}
 */
export class CasusBelliInitiativeRoll extends Roll {
  /** @inheritDoc */
  async evaluate(options = {}) {
    await super.evaluate(options);
    this._total += critBonus(this);
    return this;
  }

  /** @inheritDoc */
  evaluateSync(options = {}) {
    super.evaluateSync(options);
    this._total += critBonus(this);
    return this;
  }

  /** Rebuilding a roll from chat data recomputes its total here. */
  _evaluateTotal() {
    return super._evaluateTotal() + critBonus(this);
  }
}

/**
 * Combatants roll initiative with crits counted.
 * @extends {Combatant}
 */
export class CasusBelliCombatant extends Combatant {
  /** @inheritDoc */
  getInitiativeRoll(formula) {
    formula = formula || this._getInitiativeFormula();
    return new CasusBelliInitiativeRoll(formula, this.actor?.getRollData() || {});
  }
}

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
