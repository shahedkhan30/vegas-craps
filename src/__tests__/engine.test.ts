import { describe, expect, it } from 'vitest';
import { gradeBet } from '../engine/coach';
import { createInitialState, defaultSettings, gameReducer, intentFor, preview } from '../engine/gameReducer';
import { rollDie, nextRandom, seedFrom } from '../engine/rng';
import { buyVig, houseEdge, payout, snapUnit, TABLES, WAYS } from '../engine/rules';
import type { Bet, GameAction, GameState, Zone } from '../engine/types';

const solo = (over: Partial<GameState> = {}): GameState => ({
  ...createInitialState(7, 'strip', { ...defaultSettings(), friends: false, coachTiming: 'after' }),
  ...over,
});
const run = (s: GameState, ...acts: GameAction[]) => acts.reduce(gameReducer, s);
const tap = (s: GameState, zone: Zone, chip = 25) => gameReducer(s, { type: 'TAP_ZONE', zone, chip });
const roll = (s: GameState, d1: number, d2: number, confirm = false) => gameReducer(s, { type: 'ROLL', seq: s.seq, dice: [d1, d2], confirm });
const mineOf = (s: GameState, kind: Bet['kind'], num?: number) => s.bets.find((b) => b.owner === 'you' && b.kind === kind && (num === undefined || b.num === num));
const strip = TABLES.strip;
const classic = TABLES.classic;

/** Exact expected loss per decision by enumerating 36 dice outcomes for a bet that resolves on every roll it covers. */
function exactEdge(win: (t: number) => boolean, lose: (t: number) => boolean, pay: (t: number) => number): number {
  let ev = 0;
  let decided = 0;
  for (let a = 1; a <= 6; a++)
    for (let b = 1; b <= 6; b++) {
      const t = a + b;
      if (win(t)) {
        ev += pay(t);
        decided++;
      } else if (lose(t)) {
        ev -= 1;
        decided++;
      }
    }
  return -ev / decided;
}

describe('payouts and house edge', () => {
  it('place bets pay casino odds', () => {
    expect(payout('place', 6, 30, 6, strip)).toBe(35);
    expect(payout('place', 8, 6, 8, strip)).toBe(7);
    expect(payout('place', 5, 25, 5, strip)).toBe(35);
    expect(payout('place', 4, 25, 4, strip)).toBe(45);
  });
  it('odds pay true odds and round down', () => {
    expect(payout('passOdds', 4, 50, 4, strip)).toBe(100);
    expect(payout('passOdds', 9, 50, 9, strip)).toBe(75);
    expect(payout('passOdds', 6, 25, 6, strip)).toBe(30);
    expect(payout('dontPassOdds', 4, 50, 7, strip)).toBe(25);
    expect(payout('dontPassOdds', 6, 30, 7, strip)).toBe(25);
  });
  it('buy 4/10 pays 2 to 1 less a 5% vig on the win', () => {
    expect(buyVig(25)).toBe(1);
    expect(buyVig(20)).toBe(1);
    expect(buyVig(100)).toBe(5);
    expect(payout('buy', 4, 25, 4, strip)).toBe(49);
  });
  it('field pays double on 2 and 2× or 3× on 12 by table', () => {
    expect(payout('field', undefined, 25, 2, strip)).toBe(50);
    expect(payout('field', undefined, 25, 12, strip)).toBe(75);
    expect(payout('field', undefined, 25, 12, classic)).toBe(50);
    expect(payout('field', undefined, 25, 9, classic)).toBe(25);
  });
  it('props pay as printed: 30 to 1, 15 to 1, 7 to 1, 4 to 1', () => {
    expect(payout('two', undefined, 5, 2, strip)).toBe(150);
    expect(payout('yo', undefined, 5, 11, strip)).toBe(75);
    expect(payout('anyCraps', undefined, 5, 3, strip)).toBe(35);
    expect(payout('any7', undefined, 5, 7, strip)).toBe(20);
    expect(payout('hard', 8, 5, 8, strip)).toBe(45);
    expect(payout('hard', 10, 5, 10, strip)).toBe(35);
  });
  it('house edge table matches the dice', () => {
    const t7 = (t: number) => t === 7;
    expect(houseEdge('place', 6, strip)).toBeCloseTo(exactEdge((t) => t === 6, t7, () => 7 / 6), 10);
    expect(houseEdge('place', 5, strip)).toBeCloseTo(exactEdge((t) => t === 5, t7, () => 7 / 5), 10);
    expect(houseEdge('place', 4, strip)).toBeCloseTo(exactEdge((t) => t === 4, t7, () => 9 / 5), 10);
    expect(houseEdge('big', 8, strip)).toBeCloseTo(exactEdge((t) => t === 8, t7, () => 1), 10);
    const fieldWin = (t: number) => [2, 3, 4, 9, 10, 11, 12].includes(t);
    expect(houseEdge('field', undefined, strip)).toBeCloseTo(exactEdge(fieldWin, (t) => !fieldWin(t), (t) => (t === 2 ? 2 : t === 12 ? 3 : 1)), 10);
    expect(houseEdge('field', undefined, classic)).toBeCloseTo(exactEdge(fieldWin, (t) => !fieldWin(t), (t) => (t === 2 || t === 12 ? 2 : 1)), 10);
    expect(houseEdge('any7', undefined, strip)).toBeCloseTo(exactEdge(t7, (t) => t !== 7, () => 4), 10);
    expect(houseEdge('yo', undefined, strip)).toBeCloseTo(exactEdge((t) => t === 11, (t) => t !== 11, () => 15), 10);
    expect(houseEdge('two', undefined, strip)).toBeCloseTo(exactEdge((t) => t === 2, (t) => t !== 2, () => 30), 10);
    expect(houseEdge('pass', undefined, strip)).toBeCloseTo(7 / 495, 12);
    expect(houseEdge('pass', undefined, strip) * 100).toBeCloseTo(1.41, 2);
    // Field: 16 ways win, 20 ways lose.
    expect([2, 3, 4, 9, 10, 11, 12].reduce((a, t) => a + WAYS[t], 0)).toBe(16);
  });
  it('snaps bets to amounts that pay cleanly', () => {
    expect(snapUnit('place', 6, 25, 1000)).toBe(30);
    expect(snapUnit('place', 6, 25, 27)).toBe(24);
    expect(snapUnit('passOdds', 9, 25, 1000)).toBe(26);
    expect(snapUnit('passOdds', 6, 23, 1000)).toBe(25);
    expect(snapUnit('field', undefined, 25, 1000)).toBe(25);
  });
});

describe('rng', () => {
  it('rolls fair-looking dice from a seed', () => {
    let r = seedFrom(42);
    const counts = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 6000; i++) {
      r = nextRandom(r);
      counts[rollDie(r) - 1]++;
    }
    for (const c of counts) expect(c).toBeGreaterThan(850);
  });
});

describe('the line and the point', () => {
  it('come-out 7 pays the pass line and the bet stays up', () => {
    let s = tap(solo(), 'pass');
    expect(s.bankroll).toBe(975);
    s = roll(s, 3, 4);
    expect(s.bankroll).toBe(1000);
    expect(mineOf(s, 'pass')?.amount).toBe(25);
    expect(s.point).toBeNull();
  });
  it('sets a point, locks the pass line, makes the point', () => {
    let s = roll(tap(solo(), 'pass'), 4, 5);
    expect(s.point).toBe(9);
    s = gameReducer(s, { type: 'TAKE_DOWN_ZONE', zone: 'pass' });
    expect(mineOf(s, 'pass')).toBeTruthy();
    expect(s.notice?.text).toMatch(/stay up/);
    // Odds on the pass line: 4× on the 9, snapped to even dollars.
    s = gameReducer(s, { type: 'TAP_ZONE', zone: 'pass', chip: 25 });
    expect(mineOf(s, 'passOdds', 9)?.amount).toBe(26);
    s = run(s, { type: 'TAP_ZONE', zone: 'pass', chip: 100 });
    expect(mineOf(s, 'passOdds', 9)?.amount).toBe(100);
    s = tap(s, 'pass');
    expect(s.notice?.text).toMatch(/maxed/);
    const before = s.bankroll;
    s = roll(s, 5, 4);
    expect(s.point).toBeNull();
    // Pass pays 25 (stake stays), odds 100 at 3:2 pays 150 + stake back.
    expect(s.bankroll).toBe(before + 25 + 250);
  });
  it('seven out loses the line and odds and passes the dice', () => {
    let s = createInitialState(3, 'strip', { ...defaultSettings(), coachTiming: 'after' });
    expect(s.shooter).toBe('ludwig');
    s = roll(tap(s, 'pass'), 2, 2);
    s = tap(s, 'pass');
    s = roll(s, 3, 4);
    expect(s.point).toBeNull();
    expect(s.shooter).toBe('you');
    expect(s.lastRoll?.sevenOut).toBe(true);
    expect(mineOf(s, 'pass')).toBeUndefined();
  });
  it('the pass line only takes bets before the come-out', () => {
    let s = roll(tap(solo(), 'dontPass'), 3, 3);
    expect(s.point).toBe(6);
    s = tap(s, 'pass');
    expect(mineOf(s, 'pass')).toBeUndefined();
    expect(s.notice?.text).toMatch(/Use Come/);
  });
  it('don\'t pass pushes on 12 and wins on 2', () => {
    let s = tap(solo(), 'dontPass');
    s = roll(s, 6, 6);
    expect(s.bankroll).toBe(975);
    expect(mineOf(s, 'dontPass')?.amount).toBe(25);
    s = roll(s, 1, 1);
    expect(s.bankroll).toBe(1000);
  });
  it('you need a line bet to shoot', () => {
    let s = solo();
    expect(s.shooter).toBe('you');
    s = roll(s, 3, 4);
    expect(s.prompt).toBe('needLineBet');
    expect(s.rollId).toBe(0);
    s = gameReducer(s, { type: 'BET_LINE_MIN' });
    expect(mineOf(s, 'pass')?.amount).toBe(25);
  });
});

describe('come, place, buy and the props', () => {
  it('come bets travel to the number and win there', () => {
    let s = roll(tap(solo(), 'pass'), 4, 6);
    s = tap(s, 'come');
    s = roll(s, 3, 3);
    const c = mineOf(s, 'comeOn', 6);
    expect(c?.amount).toBe(25);
    s = tap(s, 'box6');
    expect(mineOf(s, 'comeOdds', 6)?.amount).toBe(25);
    const before = s.bankroll;
    s = roll(s, 4, 2);
    expect(mineOf(s, 'comeOn', 6)).toBeUndefined();
    expect(s.bankroll).toBe(before + 50 + 55);
  });
  it('place bets are off on the come-out', () => {
    let s = roll(tap(solo(), 'pass'), 4, 6);
    s = tap(s, 'box6');
    expect(mineOf(s, 'place', 6)?.amount).toBe(30);
    expect(s.notice?.text).toMatch(/\$7 for every \$6/);
    s = roll(s, 6, 4);
    expect(s.point).toBeNull();
    const before = s.bankroll;
    s = roll(s, 4, 4);
    expect(s.point).toBe(8);
    expect(s.bankroll).toBe(before);
    s = roll(s, 2, 4);
    expect(s.bankroll).toBe(before + 35);
    expect(mineOf(s, 'place', 6)?.amount).toBe(30);
  });
  it('come odds are off on the come-out', () => {
    let s = roll(tap(solo(), 'pass'), 4, 5);
    s = roll(tap(s, 'come'), 2, 2);
    s = tap(s, 'box4');
    s = roll(s, 5, 4);
    expect(s.point).toBeNull();
    const before = s.bankroll;
    s = roll(s, 4, 3);
    // Come on 4 loses, its odds come back.
    expect(mineOf(s, 'comeOn', 4)).toBeUndefined();
    expect(s.bankroll - before).toBe(25 + 25);
  });
  it('hardways win hard, lose easy or on 7', () => {
    let s = roll(tap(solo(), 'pass'), 4, 5);
    s = tap(s, 'hard8', 5);
    s = roll(s, 4, 4);
    expect(s.lastRoll?.youNet).toBe(45);
    s = roll(s, 5, 3);
    expect(mineOf(s, 'hard', 8)).toBeUndefined();
  });
  it('C & E and Horn split the chip and come down after one roll', () => {
    let s = tap(solo(), 'ce', 5);
    expect(s.notice?.text).toMatch(/Made it \$4/);
    expect(mineOf(s, 'anyCraps')?.amount).toBe(2);
    expect(mineOf(s, 'yo')?.amount).toBe(2);
    s = tap(s, 'pass');
    s = roll(s, 5, 6);
    expect(mineOf(s, 'yo')).toBeUndefined();
    expect(s.lastRoll?.youNet).toBe(25 + 30 - 2);
    s = tap(s, 'horn', 25);
    expect(mineOf(s, 'two')?.amount).toBe(6);
    expect(s.notice?.text).toMatch(/Made it \$24/);
  });
  it('buy pays less the vig', () => {
    let s = roll(tap(solo(), 'pass'), 4, 5);
    s = tap(s, 'box10');
    s = run(s, { type: 'FIX_COACH' });
    // After mode has no coach card before the roll, so place it then fix via a stop-mode coach instead.
    s = { ...s, settings: { ...s.settings, coachTiming: 'stop' } };
    s = roll(s, 1, 1);
    expect(s.coach?.mistakes[0].leak).toBe('place410');
    s = gameReducer(s, { type: 'FIX_COACH' });
    expect(mineOf(s, 'buy', 10)?.amount).toBe(25);
    expect(mineOf(s, 'place', 10)).toBeUndefined();
    s = roll(s, 6, 4);
    expect(s.lastRoll?.events.find((e) => e.kind === 'buy')?.payout).toBe(49);
  });
});

describe('the coach', () => {
  const pointOn = (n: [number, number], over: Partial<GameState> = {}) => roll(tap(solo(over), 'pass'), ...n);
  it('$25 Big 8 costs $1.89 against Place 8', () => {
    const s = tap(pointOn([4, 5]), 'big8');
    const m = gradeBet(s, mineOf(s, 'big', 8)!, 25);
    expect(m?.cost).toBe(1.89);
    expect(m?.headline).toBe('PLACE 8, not Big 8');
  });
  it('never grades smart bets', () => {
    let s = pointOn([4, 5]);
    for (const z of ['pass', 'come', 'dontCome', 'box6', 'box8', 'box5'] as Zone[]) s = tap(s, z);
    expect(preview(s)).toBeNull();
  });
  it('flags the field only when 12 pays double', () => {
    const strip = tap(pointOn([4, 5]), 'field');
    expect(preview(strip)).toBeNull();
    const cl = tap(roll(tap(solo({ tableId: 'classic' }), 'pass'), 4, 5), 'field');
    expect(preview(cl)?.mistakes[0].leak).toBe('field');
    expect(preview(cl)?.total).toBe(1.39);
  });
  it('placing your own 4 or 10 points you to odds, not to buying it', () => {
    const s = tap(pointOn([2, 2]), 'box4');
    expect(preview(s)?.mistakes[0].leak).toBe('placePoint');
  });
  it('place bets meet the table minimum in clean units', () => {
    let s = tap(pointOn([4, 5]), 'box6', 5);
    expect(mineOf(s, 'place', 6)?.amount).toBe(30);
    expect(s.notice?.text).toBe('Table minimum is $25. Made it $30.');
    s = tap(s, 'box5', 25);
    expect(mineOf(s, 'place', 5)?.amount).toBe(25);
  });
  it('tapping the number a don’t come bet moved to lays odds on it', () => {
    let s = roll(tap(solo(), 'pass'), 4, 5);
    s = roll(tap(s, 'dontCome'), 3, 3);
    expect(mineOf(s, 'dcOn', 6)?.amount).toBe(25);
    s = tap(s, 'box6', 25);
    expect(mineOf(s, 'dcOdds', 6)?.amount).toBeGreaterThan(0);
    expect(mineOf(s, 'place', 6)).toBeUndefined();
  });
  it('placing your own point is a mistake only while odds have room', () => {
    let s = tap(pointOn([3, 3]), 'box6');
    expect(preview(s)?.mistakes[0].leak).toBe('placePoint');
    s = solo();
    s = roll(gameReducer(s, { type: 'TAP_ZONE', zone: 'pass', chip: 25 }), 3, 3);
    s = run(s, { type: 'TAP_ZONE', zone: 'pass', chip: 100 }, { type: 'TAP_ZONE', zone: 'pass', chip: 25 });
    expect(mineOf(s, 'passOdds')?.amount).toBe(125);
    s = tap(s, 'box6');
    expect(preview(s)).toBeNull();
  });
  it('stop mode blocks the roll, counts nothing, and Fix it swaps the bet', () => {
    let s = pointOn([4, 5], { settings: { ...defaultSettings(), friends: false, coachTiming: 'stop' } });
    const decisions = s.stats.decisions;
    s = tap(s, 'big8');
    s = roll(s, 6, 1);
    expect(s.coach?.blocking).toBe(true);
    expect(s.rollId).toBe(1);
    expect(s.stats.decisions).toBe(decisions);
    s = gameReducer(s, { type: 'FIX_COACH' });
    // A dealer won't take $24 on the 8 at a $25 table: the fix rounds up to $30.
    expect(mineOf(s, 'place', 8)?.amount).toBe(30);
    expect(s.bankroll).toBe(1000 - 25 - 30);
    s = roll(s, 6, 2);
    expect(s.stats.decisions).toBe(decisions + 1);
    expect(s.stats.good).toBe(s.stats.decisions);
    expect(s.stats.mistakeCost).toBe(0);
  });
  it('Roll anyway counts the mistake once', () => {
    let s = pointOn([4, 5], { settings: { ...defaultSettings(), friends: false, coachTiming: 'stop' } });
    s = roll(tap(s, 'big8'), 6, 2);
    s = roll(s, 6, 2, true);
    expect(s.rollId).toBe(2);
    expect(s.stats.mistakeCost).toBe(1.89);
    expect(s.stats.leaks.big68.count).toBe(1);
    s = roll(s, 6, 2);
    expect(s.stats.leaks.big68.count).toBe(1);
  });
  it('undo before the roll removes the chip ungraded', () => {
    let s = tap(pointOn([4, 5]), 'any7', 5);
    s = gameReducer(s, { type: 'UNDO' });
    const d = s.stats.decisions;
    s = roll(s, 2, 3);
    expect(s.stats.decisions).toBe(d);
  });
  it('after mode shows the card once the dice land', () => {
    let s = tap(pointOn([4, 5]), 'hard6', 5);
    s = roll(s, 1, 2);
    expect(s.rollId).toBe(2);
    expect(s.coach?.blocking).toBe(false);
    expect(s.coach?.mistakes[0].leak).toBe('hardway');
  });
});

describe('friends and the table', () => {
  it('dice pass clockwise on a seven out', () => {
    let s = createInitialState(9, 'strip', { ...defaultSettings(), coachTiming: 'after' });
    const order: string[] = [s.shooter];
    for (let i = 0; i < 4; i++) {
      s = roll(s, 2, 2);
      s = roll(s, 3, 4);
      if (s.shooter === 'you') s = tap(s, 'pass');
      order.push(s.shooter);
    }
    expect(order).toEqual(['ludwig', 'you', 'justin', 'luna', 'jesse']);
  });
  it('friends bet their styles', () => {
    let s = createInitialState(9, 'strip', { ...defaultSettings(), coachTiming: 'after' });
    expect(s.bets.filter((b) => b.owner !== 'you').map((b) => `${b.owner}:${b.kind}`).sort()).toEqual(['jesse:dontPass', 'justin:pass', 'ludwig:pass', 'luna:pass']);
    s = roll(s, 4, 5);
    const k = (o: string) => s.bets.filter((b) => b.owner === o).map((b) => b.kind + (b.num ?? '')).sort();
    expect(k('justin')).toEqual(['pass', 'passOdds9']);
    expect(k('ludwig')).toEqual(['pass', 'place6', 'place8']);
    expect(k('luna')).toEqual(['field', 'hard8', 'pass']);
  });
  it('tables change only with your chips off the felt', () => {
    let s = tap(solo(), 'pass');
    s = gameReducer(s, { type: 'SET_TABLE', tableId: 'classic' });
    expect(s.tableId).toBe('strip');
    s = gameReducer(s, { type: 'UNDO' });
    s = gameReducer(s, { type: 'SET_TABLE', tableId: 'classic' });
    expect(s.tableId).toBe('classic');
  });
  it('reset unlocks below the table minimum', () => {
    let s = solo({ bankroll: 20 });
    s = gameReducer(s, { type: 'RESET_BANKROLL' });
    expect(s.bankroll).toBe(1000);
    s = gameReducer(s, { type: 'RESET_BANKROLL' });
    expect(s.bankroll).toBe(1000);
  });
  it('stale taps are ignored', () => {
    const s = tap(solo(), 'pass');
    expect(gameReducer(s, { type: 'ROLL', seq: s.seq - 1, dice: [3, 4] })).toBe(s);
  });
  it('zone intents follow the point', () => {
    const s = solo();
    expect('error' in intentFor(s, 'come')).toBe(true);
    expect(intentFor(roll(tap(s, 'pass'), 2, 2), 'pass')).toEqual({ parts: [{ kind: 'passOdds', num: 4, share: 1 }] });
  });
});

describe('a long session stays consistent', () => {
  it('money is conserved across 2000 random rolls', () => {
    let s = createInitialState(11, 'strip', { ...defaultSettings(), coachTiming: 'after' });
    const zones: Zone[] = ['pass', 'come', 'box6', 'box8', 'field', 'hard8', 'box4', 'dontPass', 'dontCome', 'any7', 'horn'];
    let r = 5;
    for (let i = 0; i < 2000; i++) {
      r = nextRandom(r);
      const z = zones[rollDie(r) + (i % 5)];
      if (z) s = tap(s, z, 5);
      if (s.shooter === 'you' && s.point === null && !mineOf(s, 'pass') && !mineOf(s, 'dontPass')) s = gameReducer(s, { type: 'BET_LINE_MIN' });
      const onTable = s.bets.filter((b) => b.owner === 'you').reduce((a, b) => a + b.amount, 0);
      const before = s.bankroll + onTable;
      s = gameReducer(s, { type: 'ROLL', seq: s.seq });
      const after = s.bankroll + s.bets.filter((b) => b.owner === 'you').reduce((a, b) => a + b.amount, 0);
      expect(after - before).toBe(s.lastRoll!.youNet);
      expect(s.bankroll).toBeGreaterThanOrEqual(0);
      if (s.bankroll < 30) s = { ...s, bankroll: 1000 };
    }
  });
});
