import { betName, buyVig, fmtCost, houseEdge, maxOdds, payout, TABLES } from './rules';
import type { Bet, GameState, LeakId, Mistake } from './types';

/**
 * The coach grades each bet you add, once, when it first faces a roll. One rule for every bet:
 *
 *  - If a better bet wins on exactly the same roll, the cost is the difference in expected loss
 *    (Big 6/8 vs Place 6/8, Place 4/10 vs Buy 4/10, Place on the point vs Odds on it).
 *  - If no bet does the same job, a sucker bet costs its whole expected loss (Field when 12 pays
 *    only double, hardways, the middle box).
 *  - Smart bets (pass, don't pass, come, don't come, any odds, Place 6/8, Place 5/9, Buy 4/10,
 *    a triple-12 Field) are never graded. Taking odds costs $0, so skipping them is not a mistake.
 *
 * Costs are per decision: what the bet loses on average each time it wins or loses.
 */

/** Below this a difference is a rounding wash, not a lesson. */
const MIN_COST = 0.1;

export function gradeBet(state: GameState, bet: Bet, dollars: number): Mistake | null {
  if (bet.owner !== 'you' || dollars <= 0) return null;
  const table = TABLES[state.tableId];
  const n = bet.num ?? 0;
  const per100 = (edge: number) => `$${(edge * 100).toFixed(2)}`;
  let leak: LeakId | null = null;
  let cost = 0;
  let headline = '';
  let reason = '';

  switch (bet.kind) {
    case 'big': {
      leak = 'big68';
      cost = dollars * (houseEdge('big', n, table) - houseEdge('place', n, table));
      headline = `PLACE ${n}, not Big ${n}`;
      reason = `On $6, Place ${n} wins $7 and Big ${n} wins $6.`;
      break;
    }
    case 'place': {
      // Odds on your own point beat everything, buying included, so that check goes first.
      if (state.point === n) {
        const room = oddsRoom(state, n);
        if (room > 0) {
          leak = 'placePoint';
          cost = Math.min(dollars, room) * houseEdge('place', n, table);
          headline = `ODDS on the ${n}, not Place ${n}`;
          reason = `${n} is your point. Odds on it pay true odds, and the casino keeps $0.`;
        }
      }
      if (!leak && (n === 4 || n === 10)) {
        const placeLoss = dollars * houseEdge('place', n, table);
        const buyLoss = buyVig(dollars) / 3;
        if (placeLoss - buyLoss >= MIN_COST) {
          leak = 'place410';
          cost = placeLoss - buyLoss;
          headline = `BUY the ${n}, don't place it`;
          reason = `On $${dollars}: Buy pays $${payout('buy', n, dollars, n, table)}, Place pays $${payout('place', n, dollars, n, table)}.`;
        }
      }
      break;
    }
    case 'field': {
      if (table.field12 === 2) {
        leak = 'field';
        cost = dollars * houseEdge('field', n, table);
        headline = 'SKIP the field here';
        reason = 'This table pays 12 only double, so the casino keeps $5.56 of every $100.';
      }
      break;
    }
    case 'hard': {
      leak = 'hardway';
      const e = houseEdge('hard', n, table);
      cost = dollars * e;
      headline = `SKIP the hard ${n}`;
      reason = `Casino keeps ${per100(e)} of every $100. Pass keeps $1.41.`;
      break;
    }
    case 'any7':
    case 'anyCraps':
    case 'two':
    case 'three':
    case 'yo':
    case 'twelve': {
      leak = 'prop';
      const e = houseEdge(bet.kind, n, table);
      cost = dollars * e;
      headline = `SKIP ${betName(bet)}`;
      reason = `Casino keeps ${per100(e)} of every $100. Pass keeps $1.41.`;
      break;
    }
    default:
      return null;
  }
  if (!leak || cost < MIN_COST - 1e-9) return null;
  return { leak, betId: bet.id, kind: bet.kind, num: bet.num, amount: dollars, cost: Math.round(cost * 100) / 100, headline, reason };
}

/** Dollars of pass-line odds you could still add on the point. 0 with no pass bet. */
export function oddsRoom(state: GameState, n: number): number {
  if (state.point !== n) return 0;
  const pass = state.bets.find((b) => b.owner === 'you' && b.kind === 'pass');
  if (!pass) return 0;
  const odds = state.bets.find((b) => b.owner === 'you' && b.kind === 'passOdds');
  return Math.max(0, maxOdds('passOdds', n, pass.amount) - (odds?.amount ?? 0));
}

/** Your bets with chips added since the last roll: the coach grades these when the dice go. */
export function ungraded(state: GameState): Bet[] {
  return state.bets.filter((b) => b.owner === 'you' && b.fresh > 0);
}

export function coachLine(total: number): string {
  return `−${fmtCost(total)}`;
}
