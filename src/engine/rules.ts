import type { Bet, BetKind, Point, TableId } from './types';

export interface TableRules {
  id: TableId;
  name: string;
  short: string;
  /** Minimum on the pass line, don't pass, come, don't come and field. */
  min: number;
  /** Field pays this many to 1 on a 12 (the 2 always pays double). */
  field12: 2 | 3;
}

/** Two tables, like the blackjack trainer's two rule sets. The felt and the sign at each table have the final word. */
export const TABLES: Record<TableId, TableRules> = {
  strip: { id: 'strip', name: 'Strip table', short: '$25 minimum · 3-4-5× odds · Field 12 pays triple', min: 25, field12: 3 },
  classic: { id: 'classic', name: 'Classic table', short: '$10 minimum · 3-4-5× odds · Field 2 and 12 pay double', min: 10, field12: 2 },
};
export const TABLE_IDS: readonly TableId[] = ['strip', 'classic'];

export const CHIPS: readonly number[] = [5, 25, 100, 500];
export const START_BANKROLL = 1000;

export const isPoint = (n: number): n is Point => n === 4 || n === 5 || n === 6 || n === 8 || n === 9 || n === 10;

/** Ways to roll each total with two dice. */
export const WAYS: Record<number, number> = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };

/** 3-4-5× odds: 3× on 4 and 10, 4× on 5 and 9, 5× on 6 and 8. */
export function oddsMultiple(n: number): number {
  return n === 4 || n === 10 ? 3 : n === 5 || n === 9 ? 4 : 5;
}
/** Laying odds on the don't side: up to 6× the flat bet on any number (wins 3×, 4× or 5×). */
export const LAY_MULTIPLE = 6;

/** Vig on a buy bet, charged only when it wins: 5% of the bet, at least $1, rounded down. */
export function buyVig(amount: number): number {
  return Math.max(1, Math.floor(amount * 0.05));
}

/** Profit when a bet wins. Casinos round down, which is why the trainer snaps bets to clean units. */
export function payout(kind: BetKind, num: number | undefined, amount: number, total: number, table: TableRules): number {
  const n = num ?? 0;
  switch (kind) {
    case 'pass':
    case 'dontPass':
    case 'come':
    case 'dontCome':
    case 'comeOn':
    case 'dcOn':
    case 'big':
      return amount;
    case 'passOdds':
    case 'comeOdds':
      return n === 4 || n === 10 ? amount * 2 : n === 5 || n === 9 ? Math.floor((amount * 3) / 2) : Math.floor((amount * 6) / 5);
    case 'dontPassOdds':
    case 'dcOdds':
      return n === 4 || n === 10 ? Math.floor(amount / 2) : n === 5 || n === 9 ? Math.floor((amount * 2) / 3) : Math.floor((amount * 5) / 6);
    case 'place':
      return n === 4 || n === 10 ? Math.floor((amount * 9) / 5) : n === 5 || n === 9 ? Math.floor((amount * 7) / 5) : Math.floor((amount * 7) / 6);
    case 'buy':
      return amount * 2 - buyVig(amount);
    case 'hard':
      return n === 6 || n === 8 ? amount * 9 : amount * 7;
    case 'field':
      return total === 2 ? amount * 2 : total === 12 ? amount * table.field12 : amount;
    case 'any7':
      return amount * 4;
    case 'anyCraps':
      return amount * 7;
    case 'two':
    case 'twelve':
      return amount * 30;
    case 'three':
    case 'yo':
      return amount * 15;
  }
}

/** Expected loss per dollar per decision. */
export function houseEdge(kind: BetKind, num: number | undefined, table: TableRules, amount = 100): number {
  const n = num ?? 0;
  switch (kind) {
    case 'pass':
    case 'come':
      return 7 / 495;
    case 'dontPass':
    case 'dontCome':
      return 3 / 220;
    case 'passOdds':
    case 'comeOdds':
    case 'dontPassOdds':
    case 'dcOdds':
    case 'comeOn':
    case 'dcOn':
      return 0;
    case 'place':
      return n === 4 || n === 10 ? 1 / 15 : n === 5 || n === 9 ? 1 / 25 : 1 / 66;
    case 'buy': {
      // Wins 1 time in 3 on the 4 or 10; the vig only comes out of a win.
      return buyVig(amount) / (3 * amount);
    }
    case 'big':
      return 1 / 11;
    case 'hard':
      return n === 6 || n === 8 ? 1 / 11 : 1 / 9;
    case 'field':
      return table.field12 === 3 ? 1 / 36 : 1 / 18;
    case 'any7':
      return 1 / 6;
    case 'anyCraps':
    case 'three':
    case 'yo':
      return 1 / 9;
    case 'two':
    case 'twelve':
      return 5 / 36;
  }
}

/** Bets that stay where they are until a decision, versus one-roll bets. */
export const ONE_ROLL: ReadonlySet<BetKind> = new Set(['field', 'any7', 'anyCraps', 'two', 'three', 'yo', 'twelve']);

/** Round a bet so it pays cleanly: up when the bankroll allows, otherwise down. */
export function snapUnit(kind: BetKind, num: number | undefined, amount: number, max: number): number {
  const unit = unitFor(kind, num);
  if (unit <= 1) return Math.min(amount, max);
  const up = Math.ceil(amount / unit) * unit;
  if (up <= max) return up;
  return Math.floor(Math.min(amount, max) / unit) * unit;
}

export function unitFor(kind: BetKind, num: number | undefined): number {
  const n = num ?? 0;
  switch (kind) {
    case 'place':
      return n === 6 || n === 8 ? 6 : 5;
    case 'passOdds':
    case 'comeOdds':
      return n === 5 || n === 9 ? 2 : n === 6 || n === 8 ? 5 : 1;
    case 'dontPassOdds':
    case 'dcOdds':
      return n === 4 || n === 10 ? 2 : n === 5 || n === 9 ? 3 : 6;
    default:
      return 1;
  }
}

/** Max odds behind a flat bet. */
export function maxOdds(kind: 'passOdds' | 'comeOdds' | 'dontPassOdds' | 'dcOdds', num: number, flat: number): number {
  return kind === 'dontPassOdds' || kind === 'dcOdds' ? flat * LAY_MULTIPLE : flat * oddsMultiple(num);
}

export const NUM_WORD: Record<number, string> = {
  2: 'Two',
  3: 'Three',
  4: 'Four',
  5: 'Five',
  6: 'Six',
  7: 'Seven',
  8: 'Eight',
  9: 'Nine',
  10: 'Ten',
  11: 'Eleven',
  12: 'Twelve',
};

/** Short bet name for chips, toasts and the coach. */
export function betName(b: Pick<Bet, 'kind' | 'num'>): string {
  const n = b.num;
  switch (b.kind) {
    case 'pass':
      return 'Pass line';
    case 'dontPass':
      return "Don't pass";
    case 'passOdds':
      return 'Pass odds';
    case 'dontPassOdds':
      return "Don't pass odds";
    case 'come':
      return 'Come';
    case 'dontCome':
      return "Don't come";
    case 'comeOn':
      return `Come on the ${n}`;
    case 'comeOdds':
      return `Odds on come ${n}`;
    case 'dcOn':
      return `Don't come on the ${n}`;
    case 'dcOdds':
      return `Odds on don't come ${n}`;
    case 'place':
      return `Place ${n}`;
    case 'buy':
      return `Buy ${n}`;
    case 'big':
      return `Big ${n}`;
    case 'hard':
      return `Hard ${n}`;
    case 'field':
      return 'Field';
    case 'any7':
      return 'Any 7';
    case 'anyCraps':
      return 'Any craps';
    case 'two':
      return 'Two (aces)';
    case 'three':
      return 'Three';
    case 'yo':
      return 'Eleven (yo)';
    case 'twelve':
      return 'Twelve';
  }
}

export const fmt$ = (n: number): string => {
  const neg = n < 0;
  const v = Math.abs(n);
  const s = Number.isInteger(v) ? v.toLocaleString('en-US') : v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${neg ? '−' : ''}$${s}`;
};

/** Mistake costs: always two decimals under $10, whole dollars above. */
export const fmtCost = (n: number): string => (n < 10 ? `$${n.toFixed(2)}` : `$${Math.round(n).toLocaleString('en-US')}`);
