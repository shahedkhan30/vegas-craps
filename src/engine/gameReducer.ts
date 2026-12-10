import { gradeBet, ungraded } from './coach';
import { nextRandom, rollDie, seedFrom } from './rng';
import { betName, fmt$, isPoint, LAY_MULTIPLE, maxOdds, NUM_WORD, payout, snapUnit, START_BANKROLL, TABLES, unitFor, type TableRules } from './rules';
import {
  FRIENDS,
  SHOOTER_ORDER,
  type Bet,
  type BetEvent,
  type BetKind,
  type CoachCard,
  type FriendId,
  type GameAction,
  type GameState,
  type LeakId,
  type PlayerId,
  type Point,
  type RollRecord,
  type Settings,
  type Stats,
  type TableId,
  type Zone,
} from './types';

export const STATE_VERSION = 1;
const HISTORY = 12;

export const emptyLeaks = (): Stats['leaks'] => ({
  big68: { count: 0, cost: 0 },
  place410: { count: 0, cost: 0 },
  placePoint: { count: 0, cost: 0 },
  field: { count: 0, cost: 0 },
  hardway: { count: 0, cost: 0 },
  prop: { count: 0, cost: 0 },
});

export const emptyStats = (bankIn = START_BANKROLL): Stats => ({
  rolls: 0,
  decisions: 0,
  good: 0,
  mistakeCost: 0,
  leaks: emptyLeaks(),
  bankIn,
  biggestWin: 0,
  longestHand: 0,
  yourShoots: 0,
});

export const defaultSettings = (): Settings => ({ coachTiming: 'stop', friends: true, sound: true });

export function createInitialState(entropy: number, tableId: TableId = 'strip', settings: Settings = defaultSettings()): GameState {
  const base: GameState = {
    version: STATE_VERSION,
    seq: 0,
    rng: seedFrom(entropy),
    tableId,
    bankroll: START_BANKROLL,
    point: null,
    shooter: settings.friends ? 'ludwig' : 'you',
    handRolls: 0,
    bets: [],
    nextId: 1,
    undo: [],
    rollId: 0,
    lastRoll: null,
    history: [],
    friendsNet: { justin: 0, ludwig: 0, jesse: 0, luna: 0 },
    stats: emptyStats(),
    settings,
    coach: null,
    notice: null,
    prompt: null,
  };
  return settings.friends ? placeFriendBets(base) : base;
}

/* ------------------------------------------------------------------ helpers */

export const table = (s: GameState): TableRules => TABLES[s.tableId];
const mine = (s: GameState, kind: BetKind, num?: number) => s.bets.find((b) => b.owner === 'you' && b.kind === kind && (num === undefined || b.num === num));
export const yourBets = (s: GameState) => s.bets.filter((b) => b.owner === 'you');
export const yourOnTable = (s: GameState) => yourBets(s).reduce((a, b) => a + b.amount, 0);
const hasLineBet = (s: GameState) => !!mine(s, 'pass') || !!mine(s, 'dontPass');

function withNotice(s: GameState, text: string): GameState {
  return { ...s, notice: { id: (s.notice?.id ?? 0) + 1, text } };
}

/** The flat bet odds sit behind. */
function flatFor(s: GameState, owner: PlayerId, kind: BetKind, num: number | undefined): Bet | undefined {
  const find = (k: BetKind, n?: number) => s.bets.find((b) => b.owner === owner && b.kind === k && (n === undefined || b.num === n));
  if (kind === 'passOdds') return find('pass');
  if (kind === 'dontPassOdds') return find('dontPass');
  if (kind === 'comeOdds') return find('comeOn', num);
  if (kind === 'dcOdds') return find('dcOn', num);
  return undefined;
}

const isOdds = (k: BetKind): k is 'passOdds' | 'comeOdds' | 'dontPassOdds' | 'dcOdds' => k === 'passOdds' || k === 'comeOdds' || k === 'dontPassOdds' || k === 'dcOdds';
const NEEDS_MIN: ReadonlySet<BetKind> = new Set(['pass', 'dontPass', 'come', 'dontCome', 'field', 'place', 'buy', 'big']);

/** The smallest bet a dealer takes: the table minimum, rounded up to the bet's clean unit ($30 on the 6 at a $25 table). */
function minFor(kind: BetKind, num: number | undefined, t: TableRules): number {
  if (!NEEDS_MIN.has(kind)) return 0;
  const u = unitFor(kind, num);
  return Math.ceil(t.min / u) * u;
}

interface AddResult {
  state: GameState;
  added: number;
  betId: number | null;
}

/**
 * Put chips on a bet, the way a dealer would: odds capped at 3-4-5× (6× laying), table minimums on
 * line bets, and amounts rounded so the bet pays cleanly ($30 on the 6, even dollars of odds on the 9).
 */
function addChips(s: GameState, owner: PlayerId, kind: BetKind, num: number | undefined, chip: number, quiet = false, noMore = false): AddResult {
  const t = table(s);
  const existing = s.bets.find((b) => b.owner === owner && b.kind === kind && b.num === num);
  const have = existing?.amount ?? 0;
  const bank = owner === 'you' ? s.bankroll : Number.POSITIVE_INFINITY;
  let cap = Number.POSITIVE_INFINITY;
  if (isOdds(kind)) {
    const flat = flatFor(s, owner, kind, num);
    if (!flat) return { state: quiet ? s : withNotice(s, 'Odds need a bet in front of them.'), added: 0, betId: null };
    cap = maxOdds(kind, num ?? 0, flat.amount);
  }
  // noMore: a swap keeps to the money that was there, unless that is under the table minimum
  // ($25 of Big 8 becomes $30 on Place 8 at a $25 table, since a dealer won't take $24).
  const ceiling = Math.min(cap, have + bank, noMore ? have + chip : Number.POSITIVE_INFINITY);
  let total = snapUnit(kind, num, have + chip, ceiling);
  const min = minFor(kind, num, t);
  if (min > 0 && total < min && min <= have + bank) total = min;
  const added = total - have;
  if (added <= 0) {
    if (quiet) return { state: s, added: 0, betId: null };
    if (isOdds(kind) && have >= cap) {
      const x = kind === 'dontPassOdds' || kind === 'dcOdds' ? `${LAY_MULTIPLE}×` : `${cap / (flatFor(s, owner, kind, num)?.amount || 1)}×`;
      return { state: withNotice(s, `Odds are maxed: ${x} on the ${num}.`), added: 0, betId: null };
    }
    return { state: withNotice(s, min > 0 && have + bank < min ? `Table minimum is $${t.min}.` : 'Not enough chips for that.'), added: 0, betId: null };
  }
  if (min > 0 && have + chip < t.min && total === min && !quiet && owner === 'you') {
    s = withNotice(s, `Table minimum is $${t.min}. Made it $${min}.`);
  } else if (owner === 'you' && !quiet && added !== chip) {
    s = withNotice(s, snapNote(kind, num, total, added < chip && isOdds(kind) && total >= cap));
  }
  let id: number;
  let bets: Bet[];
  if (existing) {
    id = existing.id;
    bets = s.bets.map((b) => (b.id === id ? { ...b, amount: total, fresh: b.fresh + (owner === 'you' ? added : 0) } : b));
  } else {
    id = s.nextId;
    bets = [...s.bets, { id, owner, kind, num, amount: total, fresh: owner === 'you' ? added : 0, since: s.rollId }];
  }
  return {
    state: { ...s, bets, nextId: existing ? s.nextId : s.nextId + 1, bankroll: owner === 'you' ? s.bankroll - added : s.bankroll },
    added,
    betId: id,
  };
}

function snapNote(kind: BetKind, num: number | undefined, total: number, capped: boolean): string {
  if (capped) return `Odds are maxed at $${total} on the ${num}.`;
  if (kind === 'place' && (num === 6 || num === 8)) return `Made it $${total}: the ${num} pays $7 for every $6.`;
  if ((kind === 'passOdds' || kind === 'comeOdds') && (num === 5 || num === 9)) return `Made it $${total}: odds on the ${num} pay 3 to 2, so even dollars.`;
  if (kind === 'dontPassOdds' || kind === 'dcOdds') return `Made it $${total} so the lay pays evenly.`;
  return `Made it $${total}.`;
}

/* ------------------------------------------------------------- zone intents */

type Intent = { parts: { kind: BetKind; num?: number; share: number }[] } | { error: string };

/** What a tap on a zone means for you right now. */
export function intentFor(s: GameState, zone: Zone): Intent {
  const one = (kind: BetKind, num?: number): Intent => ({ parts: [{ kind, num, share: 1 }] });
  const p = s.point;
  switch (zone) {
    case 'pass':
      if (p === null) return one('pass');
      if (mine(s, 'pass')) return one('passOdds', p);
      return { error: 'The pass line only takes bets before the come-out roll. Use Come now.' };
    case 'dontPass':
      if (p === null) return one('dontPass');
      if (mine(s, 'dontPass')) return one('dontPassOdds', p);
      return { error: "Don't pass only takes bets before the come-out roll. Use Don't come now." };
    case 'come':
      return p === null ? { error: 'Come bets start once a point is set. Use the pass line now.' } : one('come');
    case 'dontCome':
      return p === null ? { error: "Don't come bets start once a point is set. Use don't pass now." } : one('dontCome');
    case 'field':
      return one('field');
    case 'box4':
    case 'box5':
    case 'box6':
    case 'box8':
    case 'box9':
    case 'box10': {
      const n = Number(zone.slice(3));
      const come = mine(s, 'comeOn', n);
      if (come) {
        const odds = mine(s, 'comeOdds', n);
        if ((odds?.amount ?? 0) < maxOdds('comeOdds', n, come.amount)) return one('comeOdds', n);
      }
      // Tapping the number your don't come bet moved to lays odds on it, like come odds above.
      const dc = mine(s, 'dcOn', n);
      if (dc) {
        const lay = mine(s, 'dcOdds', n);
        if ((lay?.amount ?? 0) < maxOdds('dcOdds', n, dc.amount)) return one('dcOdds', n);
      }
      if (mine(s, 'buy', n)) return one('buy', n);
      return one('place', n);
    }
    case 'big6':
      return one('big', 6);
    case 'big8':
      return one('big', 8);
    case 'hard4':
      return one('hard', 4);
    case 'hard6':
      return one('hard', 6);
    case 'hard8':
      return one('hard', 8);
    case 'hard10':
      return one('hard', 10);
    case 'any7':
    case 'anyCraps':
    case 'two':
    case 'three':
    case 'yo':
    case 'twelve':
      return one(zone);
    case 'ce':
      return { parts: [{ kind: 'anyCraps', share: 0.5 }, { kind: 'yo', share: 0.5 }] };
    case 'horn':
      return {
        parts: [
          { kind: 'two', share: 0.25 },
          { kind: 'three', share: 0.25 },
          { kind: 'yo', share: 0.25 },
          { kind: 'twelve', share: 0.25 },
        ],
      };
  }
}

function tapZone(s: GameState, zone: Zone, chip: number): GameState {
  const intent = intentFor(s, zone);
  if ('error' in intent) return withNotice(s, intent.error);
  let amounts: number[];
  if (intent.parts.length > 1) {
    // C&E splits in two, Horn in four: round down so every part gets the same whole dollars.
    const k = intent.parts.length;
    const each = Math.floor(Math.min(chip, s.bankroll) / k);
    if (each < 1) return withNotice(s, `${zone === 'ce' ? 'C & E' : 'Horn'} needs at least $${k}.`);
    amounts = intent.parts.map(() => each);
    if (each * k !== chip) s = withNotice(s, `Made it $${each * k}: ${zone === 'ce' ? 'C & E splits in two' : 'Horn splits in four'}.`);
  } else {
    amounts = [chip];
  }
  const entry: { betId: number; amount: number }[] = [];
  let next = s;
  intent.parts.forEach((part, i) => {
    const r = addChips(next, 'you', part.kind, part.num, amounts[i], intent.parts.length > 1);
    next = r.state;
    if (r.added > 0 && r.betId !== null) entry.push({ betId: r.betId, amount: r.added });
  });
  if (entry.length === 0) return next === s ? s : { ...next, seq: s.seq + 1 };
  return { ...next, seq: s.seq + 1, undo: [...s.undo, entry], coach: null, prompt: null };
}

function tapBet(s: GameState, betId: number, chip: number): GameState {
  const b = s.bets.find((x) => x.id === betId);
  if (!b || b.owner !== 'you') return s;
  let kind: BetKind = b.kind;
  let num = b.num;
  if (b.kind === 'pass' && s.point !== null) [kind, num] = ['passOdds', s.point];
  else if (b.kind === 'dontPass' && s.point !== null) [kind, num] = ['dontPassOdds', s.point];
  else if (b.kind === 'comeOn') kind = 'comeOdds';
  else if (b.kind === 'dcOn') kind = 'dcOdds';
  const r = addChips(s, 'you', kind, num, chip);
  if (r.added <= 0 || r.betId === null) return r.state === s ? s : { ...r.state, seq: s.seq + 1 };
  return { ...r.state, seq: s.seq + 1, undo: [...s.undo, [{ betId: r.betId, amount: r.added }]], coach: null, prompt: null };
}

/** Why a bet can't come down, or null if it can. */
export function lockedReason(s: GameState, b: Bet): string | null {
  if (b.kind === 'pass' && s.point !== null) return 'Pass bets stay up once the point is set.';
  if (b.kind === 'comeOn') return `Come bets on a number stay up until the ${b.num} or a 7 rolls.`;
  if (b.kind === 'come' && b.fresh < b.amount) return 'This come bet already faced a roll.';
  return null;
}

function removeBets(s: GameState, ids: number[]): GameState {
  const gone = s.bets.filter((b) => ids.includes(b.id));
  const back = gone.reduce((a, b) => a + b.amount, 0);
  return {
    ...s,
    seq: s.seq + 1,
    bets: s.bets.filter((b) => !ids.includes(b.id)),
    bankroll: s.bankroll + back,
    undo: s.undo.map((e) => e.filter((x) => !ids.includes(x.betId))).filter((e) => e.length > 0),
    coach: null,
  };
}

function takeDownBet(s: GameState, betId: number): GameState {
  const b = s.bets.find((x) => x.id === betId);
  if (!b || b.owner !== 'you') return s;
  const why = lockedReason(s, b);
  if (why) return withNotice(s, why);
  const ids = [b.id];
  // Odds come down with the bet in front of them.
  if (b.kind === 'dontPass') {
    const o = mine(s, 'dontPassOdds');
    if (o) ids.push(o.id);
  }
  if (b.kind === 'dcOn') {
    const o = mine(s, 'dcOdds', b.num);
    if (o) ids.push(o.id);
  }
  return withNotice(removeBets(s, ids), `${betName(b)} is down. ${fmt$(ids.reduce((a, id) => a + (s.bets.find((x) => x.id === id)?.amount ?? 0), 0))} back.`);
}

function takeDownZone(s: GameState, zone: Zone): GameState {
  const order: [BetKind, number | undefined][] = (() => {
    switch (zone) {
      case 'pass':
        return [['passOdds', undefined], ['pass', undefined]];
      case 'dontPass':
        return [['dontPassOdds', undefined], ['dontPass', undefined]];
      case 'box4':
      case 'box5':
      case 'box6':
      case 'box8':
      case 'box9':
      case 'box10': {
        const n = Number(zone.slice(3));
        return [['place', n], ['buy', n], ['comeOdds', n], ['dcOdds', n], ['dcOn', n], ['comeOn', n]];
      }
      case 'big6':
        return [['big', 6]];
      case 'big8':
        return [['big', 8]];
      case 'hard4':
      case 'hard6':
      case 'hard8':
      case 'hard10':
        return [['hard', Number(zone.slice(4))]];
      case 'ce':
        return [['anyCraps', undefined], ['yo', undefined]];
      case 'horn':
        return [['two', undefined], ['three', undefined], ['yo', undefined], ['twelve', undefined]];
      default:
        return [[zone as BetKind, undefined]];
    }
  })();
  if (zone === 'ce' || zone === 'horn') {
    const ids = order.map(([k]) => mine(s, k)?.id).filter((x): x is number => x !== undefined);
    return ids.length ? withNotice(removeBets(s, ids), 'Taken down.') : withNotice(s, 'Nothing of yours there.');
  }
  for (const [k, n] of order) {
    const b = mine(s, k, n);
    if (b) return takeDownBet(s, b.id);
  }
  return withNotice(s, 'Nothing of yours there.');
}

function undo(s: GameState): GameState {
  const entry = s.undo[s.undo.length - 1];
  if (!entry) return s;
  let bets = s.bets;
  let back = 0;
  for (const { betId, amount } of entry) {
    bets = bets
      .map((b) => {
        if (b.id !== betId) return b;
        back += amount;
        return { ...b, amount: b.amount - amount, fresh: Math.max(0, b.fresh - amount) };
      })
      .filter((b) => b.amount > 0);
  }
  return { ...s, seq: s.seq + 1, bets, bankroll: s.bankroll + back, undo: s.undo.slice(0, -1), coach: null };
}

/* ------------------------------------------------------------------- coach */

function addLeak(stats: Stats, leak: LeakId, cost: number): Stats {
  const l = stats.leaks[leak];
  return { ...stats, leaks: { ...stats.leaks, [leak]: { count: l.count + 1, cost: l.cost + cost } } };
}

/** What the coach would say about the chips you added since the last roll. Changes nothing. */
export function preview(s: GameState): CoachCard | null {
  const mistakes = ungraded(s)
    .map((b) => gradeBet(s, b, b.fresh))
    .filter((m): m is NonNullable<typeof m> => m !== null)
    .sort((a, b) => b.cost - a.cost);
  if (mistakes.length === 0) return null;
  const total = Math.round(mistakes.reduce((a, m) => a + m.cost, 0) * 100) / 100;
  return { id: s.rollId * 1000 + s.seq, blocking: false, mistakes, total };
}

/** Count the chips that are about to face the roll: one decision per bet you added to. */
function grade(s: GameState): { stats: Stats; card: CoachCard | null } {
  const todo = ungraded(s);
  if (todo.length === 0) return { stats: s.stats, card: null };
  const card = preview(s);
  const mistakes = card?.mistakes ?? [];
  let stats = { ...s.stats, decisions: s.stats.decisions + todo.length, good: s.stats.good + todo.length - mistakes.length };
  for (const m of mistakes) stats = addLeak({ ...stats, mistakeCost: Math.round((stats.mistakeCost + m.cost) * 100) / 100 }, m.leak, m.cost);
  return { stats, card };
}

/** Fix it: swap each flagged bet for the right one. A fixed bet is graded as a good one when the dice go. */
function fixCoach(s: GameState): GameState {
  const card = s.coach;
  if (!card) return s;
  let next: GameState = { ...s, coach: null, undo: [] };
  for (const m of card.mistakes) {
    const b = next.bets.find((x) => x.id === m.betId);
    if (!b) continue;
    // Pull the bet back, then put the right one down with the same money.
    next = { ...next, bets: next.bets.filter((x) => x.id !== b.id), bankroll: next.bankroll + b.amount };
    let target: { kind: BetKind; num?: number } | null = null;
    if (m.leak === 'big68') target = { kind: 'place', num: b.num };
    else if (m.leak === 'place410') target = { kind: 'buy', num: b.num };
    else if (m.leak === 'placePoint') target = { kind: 'passOdds', num: b.num };
    if (target) {
      next = addChips(next, 'you', target.kind, target.num, b.amount, true, true).state;
    }
  }
  const words = card.mistakes.length === 1 ? fixWords(card.mistakes[0]) : 'Fixed. Your bets are set.';
  return withNotice({ ...next, seq: s.seq + 1 }, words);
}

function fixWords(m: { leak: LeakId; num?: number }): string {
  switch (m.leak) {
    case 'big68':
      return `Moved to Place ${m.num}.`;
    case 'place410':
      return `Bought the ${m.num} instead.`;
    case 'placePoint':
      return `Moved to odds on the ${m.num}.`;
    default:
      return 'Taken down. Chips back in your rack.';
  }
}

/* -------------------------------------------------------------------- roll */

interface Resolution {
  bets: Bet[];
  events: BetEvent[];
  youBack: number;
  youNet: number;
  friendsNet: Record<FriendId, number>;
}

/** Settle every bet on the table for one roll. */
export function resolveBets(bets: Bet[], point: Point | null, d1: number, d2: number, t: TableRules, friendsNet: Record<FriendId, number>): Resolution {
  const total = d1 + d2;
  const hard = d1 === d2;
  const comeOut = point === null;
  const events: BetEvent[] = [];
  const kept: Bet[] = [];
  let youBack = 0;
  let youNet = 0;
  const fNet = { ...friendsNet };

  const credit = (owner: PlayerId, back: number, net: number) => {
    if (owner === 'you') {
      youBack += back;
      youNet += net;
    } else fNet[owner] += net;
  };

  for (const b of bets) {
    const n = b.num ?? 0;
    let outcome: BetEvent['outcome'] | null = null;
    let stays = false;
    let toNum: number | undefined;
    switch (b.kind) {
      case 'pass':
        if (comeOut) outcome = total === 7 || total === 11 ? 'win' : total === 2 || total === 3 || total === 12 ? 'lose' : null;
        else outcome = total === point ? 'win' : total === 7 ? 'lose' : null;
        stays = outcome === 'win';
        break;
      case 'dontPass':
        if (comeOut) outcome = total === 2 || total === 3 ? 'win' : total === 12 ? 'push' : total === 7 || total === 11 ? 'lose' : null;
        else outcome = total === 7 ? 'win' : total === point ? 'lose' : null;
        stays = outcome === 'win' || outcome === 'push';
        break;
      case 'passOdds':
        outcome = total === point ? 'win' : total === 7 ? 'lose' : null;
        break;
      case 'dontPassOdds':
        outcome = total === 7 ? 'win' : total === point ? 'lose' : null;
        break;
      case 'come':
        outcome = total === 7 || total === 11 ? 'win' : total === 2 || total === 3 || total === 12 ? 'lose' : 'travel';
        if (outcome === 'travel') toNum = total;
        break;
      case 'dontCome':
        outcome = total === 2 || total === 3 ? 'win' : total === 12 ? 'push' : total === 7 || total === 11 ? 'lose' : 'travel';
        if (outcome === 'travel') toNum = total;
        stays = outcome === 'push';
        break;
      case 'comeOn':
        outcome = total === n ? 'win' : total === 7 ? 'lose' : null;
        break;
      case 'comeOdds':
        // Off on the come-out roll: a 7 or the number just hands the odds back.
        if (total === n || total === 7) outcome = comeOut ? 'off' : total === n ? 'win' : 'lose';
        break;
      case 'dcOn':
        outcome = total === 7 ? 'win' : total === n ? 'lose' : null;
        break;
      case 'dcOdds':
        outcome = total === 7 ? 'win' : total === n ? 'lose' : null;
        break;
      case 'place':
      case 'buy':
        // Off on the come-out roll.
        if (!comeOut) outcome = total === n ? 'win' : total === 7 ? 'lose' : null;
        stays = outcome === 'win';
        break;
      case 'big':
        outcome = total === n ? 'win' : total === 7 ? 'lose' : null;
        stays = outcome === 'win';
        break;
      case 'hard':
        if (!comeOut) outcome = total === n ? (hard ? 'win' : 'lose') : total === 7 ? 'lose' : null;
        stays = outcome === 'win';
        break;
      case 'field':
        outcome = [2, 3, 4, 9, 10, 11, 12].includes(total) ? 'win' : 'lose';
        break;
      case 'any7':
        outcome = total === 7 ? 'win' : 'lose';
        break;
      case 'anyCraps':
        outcome = total === 2 || total === 3 || total === 12 ? 'win' : 'lose';
        break;
      case 'two':
        outcome = total === 2 ? 'win' : 'lose';
        break;
      case 'three':
        outcome = total === 3 ? 'win' : 'lose';
        break;
      case 'yo':
        outcome = total === 11 ? 'win' : 'lose';
        break;
      case 'twelve':
        outcome = total === 12 ? 'win' : 'lose';
        break;
    }
    if (outcome === null) {
      kept.push(b);
      continue;
    }
    let pay = 0;
    if (outcome === 'win') {
      pay = payout(b.kind, b.num, b.amount, total, t);
      credit(b.owner, stays ? pay : b.amount + pay, pay);
    } else if (outcome === 'lose') {
      credit(b.owner, 0, -b.amount);
    } else if (outcome === 'off') {
      credit(b.owner, b.amount, 0);
    }
    events.push({ betId: b.id, owner: b.owner, kind: b.kind, num: b.num, amount: b.amount, outcome, payout: pay, stays: stays || outcome === 'travel', toNum });
    if (outcome === 'travel') {
      // A come bet already on that number just won (or a don't come lost), so the new one takes its spot.
      kept.push({ ...b, kind: b.kind === 'come' ? 'comeOn' : 'dcOn', num: toNum });
    } else if (stays) {
      kept.push(b);
    }
  }
  return { bets: kept, events, youBack, youNet, friendsNet: fNet };
}

/** The stickman's call: short enough for one line of the talk card. */
function stickCall(d1: number, d2: number, before: Point | null, sevenOut: boolean): string {
  const t = d1 + d2;
  const hard = d1 === d2 && (t === 4 || t === 6 || t === 8 || t === 10);
  const word = NUM_WORD[t];
  if (before === null) {
    if (t === 7) return 'Seven, front line winner';
    if (t === 11) return 'Yo-leven, winner';
    if (t === 2) return 'Craps, aces';
    if (t === 3) return 'Craps, ace-deuce';
    if (t === 12) return 'Twelve, craps';
    return `The point is ${t}`;
  }
  if (sevenOut) return 'Seven out';
  if (t === before) return `${word}${hard ? ' the hard way' : ''}, winner`;
  if (hard) return `${word} the hard way`;
  if (t === 4 || t === 6 || t === 8 || t === 10) return `${word}, easy ${t}`;
  if (t === 11) return 'Eleven, yo';
  if (t === 2 || t === 3 || t === 12) return `${word}, craps`;
  return word;
}

/** What the roll meant for you, in at most two short sentences. */
function rollDetail(r: Omit<RollRecord, 'call' | 'detail'>, shooterName: string): string {
  const parts: string[] = [];
  if (r.youNet > 0) parts.push(`You won ${fmt$(r.youNet)}.`);
  else if (r.youNet < 0) parts.push(`You lost ${fmt$(-r.youNet)}.`);
  const moved = r.events.find((e) => e.owner === 'you' && e.outcome === 'travel');
  if (moved) parts.push(`Your ${moved.kind === 'come' ? 'come' : "don't come"} bet moves to the ${moved.toNum}.`);
  if (r.sevenOut && r.nextShooter) parts.push(r.nextShooter === 'you' ? 'The dice come to you.' : `Dice go to ${shooterName}.`);
  else if (r.pointBefore === null && r.pointAfter !== null) parts.push(`Puck is ON. ${r.pointAfter} before 7 wins the line.`);
  else if (r.pointMade) parts.push('New come-out roll next.');
  else if (r.pointAfter !== null && parts.length < 2) parts.push(`Point is still ${r.pointAfter}.`);
  if (parts.length === 0) parts.push('No action for you.');
  return parts.slice(0, 2).join(' ');
}

export const PLAYER_NAME: Record<PlayerId, string> = { you: 'You', justin: 'Justin', ludwig: 'Ludwig', jesse: 'Jesse', luna: 'Luna' };

export function nextShooter(s: GameState, from: PlayerId): PlayerId {
  if (!s.settings.friends) return 'you';
  const i = SHOOTER_ORDER.indexOf(from);
  return SHOOTER_ORDER[(i + 1) % SHOOTER_ORDER.length];
}

function roll(s: GameState, action: Extract<GameAction, { type: 'ROLL' }>): GameState {
  if (action.seq !== s.seq) return s;
  if (s.shooter === 'you' && s.point === null && !hasLineBet(s)) return { ...s, seq: s.seq + 1, prompt: 'needLineBet', coach: null };

  // Stop me mode: show the mistake before the dice fly. Nothing is counted until the roll.
  const confirmed = !!action.confirm && !!s.coach?.blocking;
  if (s.settings.coachTiming === 'stop' && !confirmed) {
    const card = preview(s);
    if (card) return { ...s, seq: s.seq + 1, coach: { ...card, blocking: true }, prompt: null };
  }
  const graded = grade(s);
  let state: GameState = { ...s, stats: graded.stats };
  const afterCard = s.settings.coachTiming === 'after' ? graded.card : null;

  let rng = state.rng;
  let d1: number;
  let d2: number;
  if (action.dice) [d1, d2] = action.dice;
  else {
    rng = nextRandom(rng);
    d1 = rollDie(rng);
    rng = nextRandom(rng);
    d2 = rollDie(rng);
  }
  const total = d1 + d2;
  const before = state.point;
  const res = resolveBets(
    state.bets.map((b) => ({ ...b, fresh: 0 })),
    before,
    d1,
    d2,
    table(state),
    state.friendsNet,
  );
  let after: Point | null = before;
  let sevenOut = false;
  let pointMade = false;
  if (before === null) {
    if (isPoint(total)) after = total;
  } else if (total === 7) {
    sevenOut = true;
    after = null;
  } else if (total === before) {
    pointMade = true;
    after = null;
  }
  const rollId = state.rollId + 1;
  const shooter = state.shooter;
  const next = sevenOut ? nextShooter(state, shooter) : null;
  const handRolls = sevenOut ? 0 : state.handRolls + 1;
  const base = {
    id: rollId,
    d1,
    d2,
    total,
    shooter,
    pointBefore: before,
    pointAfter: after,
    sevenOut,
    pointMade,
    nextShooter: next,
    events: res.events,
    youBack: res.youBack,
    youNet: res.youNet,
  };
  const record: RollRecord = { ...base, call: stickCall(d1, d2, before, sevenOut), detail: rollDetail(base, next ? PLAYER_NAME[next] : '') };
  const stats: Stats = {
    ...state.stats,
    rolls: state.stats.rolls + 1,
    biggestWin: Math.max(state.stats.biggestWin, res.youNet),
    longestHand: shooter === 'you' ? Math.max(state.stats.longestHand, state.handRolls + 1) : state.stats.longestHand,
    yourShoots: state.stats.yourShoots + (shooter === 'you' && state.handRolls === 0 ? 1 : 0),
  };
  state = {
    ...state,
    seq: s.seq + 1,
    rng,
    rollId,
    point: after,
    shooter: next ?? shooter,
    handRolls,
    bets: res.bets,
    bankroll: state.bankroll + res.youBack,
    friendsNet: res.friendsNet,
    undo: [],
    lastRoll: record,
    history: [{ d1, d2 }, ...state.history].slice(0, HISTORY),
    stats,
    coach: afterCard,
    prompt: null,
    notice: null,
  };
  return state.settings.friends ? placeFriendBets(state) : state;
}

/* ----------------------------------------------------------------- friends */

/**
 * Each friend plays a style, so the table shows the real mix:
 * Justin bets pass with full odds (the sharp), Ludwig bets pass and places the 6 and 8,
 * Jesse bets the don't (against the shooter), Luna bets pass, the field and the hard 8 (the fun one).
 */
export function placeFriendBets(s: GameState): GameState {
  const t = table(s);
  const has = (f: FriendId, kind: BetKind, num?: number) => s.bets.some((b) => b.owner === f && b.kind === kind && (num === undefined || b.num === num));
  const add = (f: FriendId, kind: BetKind, num: number | undefined, amount: number) => {
    s = addChips(s, f, kind, num, amount, true).state;
  };
  const p = s.point;
  for (const f of FRIENDS) {
    if (f === 'jesse') {
      if (p === null && !has(f, 'dontPass')) add(f, 'dontPass', undefined, t.min);
      continue;
    }
    if (p === null && !has(f, 'pass')) add(f, 'pass', undefined, t.min);
    if (p === null) continue;
    if (f === 'justin' && has(f, 'pass') && !has(f, 'passOdds')) {
      const flat = s.bets.find((b) => b.owner === f && b.kind === 'pass')!;
      add(f, 'passOdds', p, maxOdds('passOdds', p, flat.amount));
    }
    if (f === 'ludwig') {
      for (const n of [6, 8]) if (n !== p && !has(f, 'place', n)) add(f, 'place', n, Math.ceil(t.min / 6) * 6);
    }
    if (f === 'luna') {
      if (!has(f, 'field')) add(f, 'field', undefined, t.min);
      if (!has(f, 'hard', 8)) add(f, 'hard', 8, 5);
    }
  }
  return s;
}

function removeFriends(s: GameState): GameState {
  return { ...s, bets: s.bets.filter((b) => b.owner === 'you') };
}

/* ------------------------------------------------------------------ reducer */

export function canResetBankroll(s: GameState): boolean {
  return s.bankroll + yourOnTable(s) < table(s).min;
}

export function gameReducer(s: GameState, a: GameAction): GameState {
  switch (a.type) {
    case 'TAP_ZONE':
      return tapZone(s, a.zone, a.chip);
    case 'TAP_BET':
      return tapBet(s, a.betId, a.chip);
    case 'TAKE_DOWN_ZONE':
      return takeDownZone(s, a.zone);
    case 'TAKE_DOWN_BET':
      return takeDownBet(s, a.betId);
    case 'UNDO':
      return undo(s);
    case 'ROLL':
      return roll(s, a);
    case 'FIX_COACH':
      return fixCoach(s);
    case 'DISMISS_COACH':
      return s.coach ? { ...s, seq: s.seq + 1, coach: null } : s;
    case 'PASS_DICE': {
      if (s.shooter !== 'you' || s.point !== null || !s.settings.friends) return s;
      const next = nextShooter(s, 'you');
      return withNotice({ ...s, seq: s.seq + 1, shooter: next, handRolls: 0, prompt: null }, `You passed the dice. ${PLAYER_NAME[next]} shoots.`);
    }
    case 'BET_LINE_MIN': {
      const r = addChips({ ...s, prompt: null }, 'you', 'pass', undefined, table(s).min);
      if (r.added <= 0 || r.betId === null) return { ...r.state, seq: s.seq + 1 };
      return { ...r.state, seq: s.seq + 1, undo: [...s.undo, [{ betId: r.betId, amount: r.added }]] };
    }
    case 'SET_TABLE': {
      if (a.tableId === s.tableId || !(a.tableId in TABLES)) return s;
      if (yourBets(s).length > 0 || s.point !== null) return withNotice(s, 'Change tables between hands, with your chips off the felt.');
      let next: GameState = { ...removeFriends(s), seq: s.seq + 1, tableId: a.tableId, coach: null, prompt: null };
      if (next.settings.friends) next = placeFriendBets(next);
      return withNotice(next, `You moved to the ${TABLES[a.tableId].name.toLowerCase()}.`);
    }
    case 'SETTINGS': {
      const patch = { ...a.patch };
      if (patch.friends !== undefined && patch.friends !== s.settings.friends && s.point !== null) delete patch.friends;
      let next: GameState = { ...s, seq: s.seq + 1, settings: { ...s.settings, ...patch } };
      if (patch.friends === false) next = { ...removeFriends(next), shooter: 'you', handRolls: 0 };
      if (patch.friends === true && !s.settings.friends) next = placeFriendBets({ ...next, shooter: 'ludwig', handRolls: 0 });
      return next;
    }
    case 'RESET_BANKROLL': {
      if (!canResetBankroll(s)) return s;
      const back = yourOnTable(s);
      return withNotice(
        { ...s, seq: s.seq + 1, bets: s.bets.filter((b) => b.owner !== 'you'), bankroll: START_BANKROLL, undo: [], stats: { ...s.stats, bankIn: s.stats.bankIn + START_BANKROLL - s.bankroll - back } },
        `Fresh ${fmt$(START_BANKROLL)}. Good luck.`,
      );
    }
    case 'START_OVER':
      return { ...createInitialState(a.entropy, s.tableId, s.settings), seq: s.seq + 1 };
  }
}
