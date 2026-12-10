import { createInitialState, gameReducer } from '../engine/gameReducer';
import type { BetKind, GameAction, GameState, PlayerId, Point, RollRecord, Zone } from '../engine/types';

/**
 * The tutorial: how craps works, then Shah, a steady player, plays two shooters at the $25 Strip table and says why at every step.
 * Every move runs through the real game engine with fixed dice, so the felt, the payouts and the coach are
 * exactly what you'd see playing. The tests replay this script and check every number the narration quotes.
 */

export const WATCH_NAME = 'Shah';

export type StepKind = 'intro' | 'bet' | 'roll' | 'lesson' | 'trap' | 'fix' | 'recap';

type Move = { bet: Zone; chip: number } | { roll: [number, number] } | { tryRoll: true } | { fix: true };

/** Parts of the felt a lesson points at (Shah's end of the table). */
export type Area = 'pass' | 'points' | 'puck' | 'dice' | 'come' | 'field';
/** What a lesson lights up: a printed area, or someone's chips (found on the felt at that step). */
export type Spot = { area: Area } | { bet: { owner: PlayerId; kind: BetKind; num?: number } };

export interface DemoStep {
  chapter: number;
  kind: StepKind;
  title: string;
  why: string;
  moves?: Move[];
  spots?: Spot[];
  /** A player's name tag to light up. */
  seat?: PlayerId;
  /** Checked by the tests against the engine, so the narration can't drift from the game. */
  expect?: { bankroll?: number; point?: Point | null; net?: number; shooter?: PlayerId; coach?: boolean };
}

export const CHAPTERS = ['How craps works', 'First bets', 'Smart strategy', 'Spot the trap', 'Around the table', 'Shah shoots', 'Recap'] as const;

const bet = (owner: PlayerId, kind: BetKind, num?: number): Spot => ({ bet: { owner, kind, num } });

export const STEPS: DemoStep[] = [
  /* ------------------------------------------------------------ 1 · How craps works */
  {
    chapter: 0,
    kind: 'intro',
    title: 'Learn craps in a few minutes',
    why: 'First how the game works, then Shah plays a full game with a smart strategy. Tap Next to go on, or the back arrow if anything is confusing.',
  },
  {
    chapter: 0,
    kind: 'lesson',
    title: 'One shooter, everyone bets',
    why: 'Ludwig is the shooter and throws the two dice. Everyone at the table bets on Ludwig’s rolls, and when the turn ends the dice move to the next player, clockwise.',
    seat: 'ludwig',
  },
  {
    chapter: 0,
    kind: 'lesson',
    title: 'Every roll is a number',
    why: 'Add the two dice: 2 to 12. A 7 comes up most, 6 of the 36 ways the dice can land. Keep that in mind: the whole game turns on the 7.',
    spots: [{ area: 'dice' }],
  },
  {
    chapter: 0,
    kind: 'lesson',
    title: 'The pass line',
    why: 'The main bet, and the one to learn first. You’re betting with the shooter, and most players at any table have chips here.',
    spots: [{ area: 'pass' }],
  },
  {
    chapter: 0,
    kind: 'lesson',
    title: 'The come-out roll',
    why: 'Each round starts with a come-out roll. 7 or 11 wins the pass line, and 2, 3 or 12 loses it. Any other number becomes the point.',
    spots: [{ area: 'pass' }],
  },
  {
    chapter: 0,
    kind: 'lesson',
    title: 'The point',
    why: 'With a point set, the shooter keeps rolling. The point again: the pass line wins. A 7 first: the pass line loses, and the dice move on.',
    spots: [{ area: 'points' }],
  },
  {
    chapter: 0,
    kind: 'lesson',
    title: 'The puck keeps score',
    why: 'OFF means the next roll is a come-out. ON, sitting on a number, means that number is the point. Look at it whenever you’re lost.',
    spots: [{ area: 'puck' }],
  },

  /* ------------------------------------------------------------------ 2 · First bets */
  {
    chapter: 1,
    kind: 'bet',
    title: 'Shah bets $25 on the pass line',
    why: 'You always start here. The casino keeps only $1.41 of every $100 bet on the pass line, less than almost any other bet.',
    moves: [{ bet: 'pass', chip: 25 }],
    expect: { bankroll: 975 },
  },
  {
    chapter: 1,
    kind: 'roll',
    title: 'Seven! Front line winner',
    why: 'A 7 on the come-out wins even money: Shah gets $25, and the bet stays up for the next come-out. Jesse bet against the shooter, so Jesse loses.',
    moves: [{ roll: [5, 2] }],
    expect: { net: 25, bankroll: 1000, point: null },
  },
  {
    chapter: 1,
    kind: 'roll',
    title: 'Craps three: the line loses',
    why: '2, 3 or 12 on the come-out lose the pass line. Only 4 of 36 rolls do that, while 8 win it (six 7s and two 11s). The come-out favors Shah.',
    moves: [{ roll: [1, 2] }],
    expect: { net: -25, bankroll: 1000 },
  },
  {
    chapter: 1,
    kind: 'bet',
    title: 'Shah bets the line again',
    why: 'Dice have no memory. A loss doesn’t make the next roll better or worse, so Shah makes the same smart bet again.',
    moves: [{ bet: 'pass', chip: 25 }],
    expect: { bankroll: 975 },
  },
  {
    chapter: 1,
    kind: 'roll',
    title: 'The point is 6',
    why: 'Now Shah needs a 6 before a 7. The puck flips ON over the 6, and the pass bet is locked in until one of them rolls.',
    moves: [{ roll: [4, 2] }],
    spots: [{ area: 'puck' }],
    expect: { point: 6, net: 0 },
  },

  /* -------------------------------------------------------------- 3 · Smart strategy */
  {
    chapter: 2,
    kind: 'lesson',
    title: 'The strategy in one line',
    why: 'Bet the pass line, add the most odds you can afford, then place the 6 and 8. Watch each piece go down, and why it’s there.',
  },
  {
    chapter: 2,
    kind: 'bet',
    title: 'Shah adds $125 of odds',
    why: 'Always take the odds: the only bet in the casino with no house edge. On the 6, $5 wins $6, and this table allows 5× the line bet.',
    moves: [{ bet: 'pass', chip: 125 }],
    expect: { bankroll: 850 },
  },
  {
    chapter: 2,
    kind: 'bet',
    title: 'Shah places the 8 for $30',
    why: 'After the 7, the 6 and 8 roll most. Place 8 pays $7 for every $6, so bet it in $6 chunks. The casino keeps just $1.52 of $100.',
    moves: [{ bet: 'box8', chip: 30 }],
    expect: { bankroll: 820 },
  },
  {
    chapter: 2,
    kind: 'roll',
    title: 'Eight, easy',
    why: 'Place 8 wins $35 and stays up. Luna’s hard 8 loses: it only wins on 4 and 4, so any other 8 kills it. That’s why Shah skips hardways.',
    moves: [{ roll: [5, 3] }],
    expect: { net: 35, bankroll: 855 },
  },
  {
    chapter: 2,
    kind: 'bet',
    title: 'Shah bets come',
    why: 'Come is a pass line you bet once a point is set. On the next roll 7 or 11 wins it, 2, 3 or 12 loses it, and any other number becomes its point.',
    moves: [{ bet: 'come', chip: 25 }],
    expect: { bankroll: 830 },
  },
  {
    chapter: 2,
    kind: 'roll',
    title: 'Five: the come bet moves',
    why: 'The dealer slides Shah’s come bet onto the 5. Now it wins if a 5 rolls before a 7, like a second point.',
    moves: [{ roll: [4, 1] }],
    spots: [bet('you', 'comeOn', 5)],
    expect: { net: 0, point: 6 },
  },
  {
    chapter: 2,
    kind: 'bet',
    title: 'Shah backs the 5 with $100 of odds',
    why: 'Same rule as the pass line: always take free odds. On the 5 they pay $3 for every $2, so Shah bets even dollars, up to 4× here.',
    moves: [{ bet: 'box5', chip: 100 }],
    expect: { bankroll: 730 },
  },
  {
    chapter: 2,
    kind: 'roll',
    title: 'Eleven: nothing for Shah',
    why: 'An 11 doesn’t touch any of Shah’s bets. Luna’s field bet won this time, but the field loses on 20 of 36 rolls, so Shah lets it go by.',
    moves: [{ roll: [6, 5] }],
    expect: { net: 0 },
  },
  {
    chapter: 2,
    kind: 'roll',
    title: 'Five! The come bet wins $175',
    why: '$25 on the come bet plus $150 from the odds. The free odds paid six times what the bet in front of them did. That’s why you always take them.',
    moves: [{ roll: [2, 3] }],
    expect: { net: 175, bankroll: 1030 },
  },
  {
    chapter: 2,
    kind: 'roll',
    title: 'Six, winner! Point made',
    why: 'The pass line pays $25 and the odds pay $150. Ludwig keeps the dice, and the next roll is a fresh come-out.',
    moves: [{ roll: [4, 2] }],
    expect: { net: 175, bankroll: 1330, point: null },
  },

  /* --------------------------------------------------------------- 4 · Spot the trap */
  {
    chapter: 3,
    kind: 'lesson',
    title: 'Shah’s Place 8 stays up',
    why: 'On a come-out roll, place bets are off: a 7 can’t lose them. Shah leaves the 8 up so it works again once there’s a point.',
    spots: [bet('you', 'place', 8)],
  },
  {
    chapter: 3,
    kind: 'roll',
    title: 'The point is 4',
    why: 'The 4 is hard to make: 3 ways to roll it against 6 ways to roll a 7. That’s why the odds on the 4 pay 2 to 1.',
    moves: [{ roll: [3, 1] }],
    expect: { point: 4, net: 0 },
  },
  {
    chapter: 3,
    kind: 'bet',
    title: 'Shah adds $75 of odds',
    why: 'On the 4 and 10 this table allows 3× odds. A smaller chance to win, a bigger payout, and still zero house edge.',
    moves: [{ bet: 'pass', chip: 75 }],
    expect: { bankroll: 1255 },
  },
  {
    chapter: 3,
    kind: 'trap',
    title: 'Shah tries the Big 6',
    why: 'Watch this trap. Big 6 sits right in front of the players and looks like Place 6, but it pays only even money. Let’s see the coach catch it.',
    moves: [{ bet: 'big6', chip: 25 }],
    expect: { bankroll: 1230 },
  },
  {
    chapter: 3,
    kind: 'trap',
    title: 'The coach stops the roll',
    why: 'Big 6 pays $25 on $25. Place 6 pays $7 for every $6. Same number, same risk, less money. You never bet the Big 6 or Big 8.',
    moves: [{ tryRoll: true }],
    expect: { coach: true, bankroll: 1230 },
  },
  {
    chapter: 3,
    kind: 'fix',
    title: 'Fixed: Place 6 for $30',
    why: 'The coach moves the chips to Place 6 and makes it $30, the $25 minimum in $6 chunks. It wins $35, where the Big 6 would win $25. Tap Fix it every time.',
    moves: [{ fix: true }],
    expect: { coach: false, bankroll: 1225 },
  },
  {
    chapter: 3,
    kind: 'roll',
    title: 'Eight, easy',
    why: 'Place 8 wins $35 again. Every time a 6 or 8 rolls, Shah gets paid without having to make the point.',
    moves: [{ roll: [2, 6] }],
    expect: { net: 35, bankroll: 1260 },
  },
  {
    chapter: 3,
    kind: 'roll',
    title: 'Six the hard way',
    why: 'Place 6 wins $35. The same $30 on the Big 6 would have won $30. Small leaks like that add up over a night.',
    moves: [{ roll: [3, 3] }],
    expect: { net: 35, bankroll: 1295 },
  },
  {
    chapter: 3,
    kind: 'roll',
    title: 'Four the hard way, winner!',
    why: 'Point made. The pass line pays $25 and the $75 of odds pays 2 to 1: $150. Ludwig still has the dice.',
    moves: [{ roll: [2, 2] }],
    expect: { net: 175, bankroll: 1545, point: null },
  },

  /* ------------------------------------------------------------ 5 · Around the table */
  {
    chapter: 4,
    kind: 'roll',
    title: 'The point is 9',
    why: 'Shah’s place bets on the 6 and 8 work again now that there’s a point. Before Shah adds odds, look at what everyone else is betting.',
    moves: [{ roll: [5, 4] }],
    expect: { point: 9, net: 0 },
  },
  {
    chapter: 4,
    kind: 'lesson',
    title: 'Ludwig: Place 6 and 8',
    why: 'Very common, and smart. Ludwig places the 6 and 8 every hand: they roll most after the 7, and the casino keeps just $1.52 of $100.',
    spots: [bet('ludwig', 'place', 6), bet('ludwig', 'place', 8)],
    seat: 'ludwig',
  },
  {
    chapter: 4,
    kind: 'lesson',
    title: 'Luna: the field',
    why: 'Common, but it costs twice what the pass line does. The field wins on 7 numbers so it feels safe, but they come up only 16 times in 36.',
    spots: [bet('luna', 'field')],
    seat: 'luna',
  },
  {
    chapter: 4,
    kind: 'lesson',
    title: 'Luna: the hard 8',
    why: 'Fun, but pricey. A hard 8 needs 4 and 4 before any other 8 or a 7. The casino keeps about $9 of every $100, six times the pass line.',
    spots: [bet('luna', 'hard', 8)],
    seat: 'luna',
  },
  {
    chapter: 4,
    kind: 'lesson',
    title: 'Jesse: the don’t pass',
    why: 'Smart, but lonely. Jesse bets the shooter loses. It costs about the same as the pass line, but Jesse wins when everyone else loses, so cheer quietly.',
    spots: [bet('jesse', 'dontPass')],
    seat: 'jesse',
  },
  {
    chapter: 4,
    kind: 'lesson',
    title: 'Justin: pass line and full odds',
    why: 'Justin plays like Shah: a pass bet with the most odds allowed behind it. Bigger swings, but the casino keeps only about 37¢ of every $100.',
    spots: [bet('justin', 'pass'), bet('justin', 'passOdds', 9)],
    seat: 'justin',
  },
  {
    chapter: 4,
    kind: 'bet',
    title: 'Shah adds $100 of odds',
    why: 'Back to Shah. Odds on the 9 pay $3 for every $2, up to 4× the line bet. Every point: the line bet, then full odds.',
    moves: [{ bet: 'pass', chip: 100 }],
    expect: { bankroll: 1445 },
  },
  {
    chapter: 4,
    kind: 'bet',
    title: 'Another come bet',
    why: 'Shah already has the 6, 8 and 9 working and adds a fourth. More numbers mean more ways to get paid, and more to lose when a 7 rolls.',
    moves: [{ bet: 'come', chip: 25 }],
    expect: { bankroll: 1420 },
  },
  {
    chapter: 4,
    kind: 'roll',
    title: 'Ten: the come bet moves',
    why: 'Shah’s come bet travels to the 10. Luna’s field bet wins on a 10 and pays even money.',
    moves: [{ roll: [6, 4] }],
    spots: [bet('you', 'comeOn', 10)],
    expect: { net: 0 },
  },
  {
    chapter: 4,
    kind: 'bet',
    title: 'Shah backs the 10 with $75 of odds',
    why: 'Odds on the 10 pay 2 to 1. Shah never places the 4 or 10, where the casino keeps $6.67 of $100. A come bet with odds costs far less.',
    moves: [{ bet: 'box10', chip: 75 }],
    expect: { bankroll: 1345 },
  },
  {
    chapter: 4,
    kind: 'lesson',
    title: 'Table talk',
    why: 'Yo: an 11. Hard way: a 4, 6, 8 or 10 rolled as a pair. Press: bet more after a win. Seven out: the 7 that ends a hand. Color up: swap for big chips to leave.',
  },
  {
    chapter: 4,
    kind: 'lesson',
    title: 'Table manners',
    why: 'Bet before the stickman pushes the dice to the shooter. Keep your hands clear while they roll. And don’t say “seven” out loud: players hate it.',
    spots: [{ area: 'dice' }],
  },
  {
    chapter: 4,
    kind: 'roll',
    title: 'Seven out',
    why: 'Shah loses the line, the come bet, both odds bets and both place bets: $285. Every pass bet loses, and Jesse, on the don’t, wins. The dice go to Shah.',
    moves: [{ roll: [4, 3] }],
    expect: { net: -285, bankroll: 1345, point: null, shooter: 'you' },
  },

  /* ------------------------------------------------------------------ 6 · Shah shoots */
  {
    chapter: 5,
    kind: 'lesson',
    title: 'The dice come to Shah',
    why: 'The shooter needs a line bet before rolling. Shooting doesn’t change the odds at all, but it is the fun part.',
    seat: 'you',
  },
  {
    chapter: 5,
    kind: 'bet',
    title: 'Shah bets the pass line',
    why: 'Shah’s own roll, same first move as always: $25 on the pass line.',
    moves: [{ bet: 'pass', chip: 25 }],
    expect: { bankroll: 1320 },
  },
  {
    chapter: 5,
    kind: 'roll',
    title: 'Yo-leven, winner',
    why: 'An 11 on the come-out wins the pass line too, so Shah gets $25. Shah keeps shooting: you only lose the dice on a seven out.',
    moves: [{ roll: [5, 6] }],
    expect: { net: 25, bankroll: 1345, point: null },
  },
  {
    chapter: 5,
    kind: 'roll',
    title: 'The point is 10',
    why: 'The 10 is tough to make, only 3 ways. Shah still takes full odds, because odds are free no matter how hard the number is.',
    moves: [{ roll: [5, 5] }],
    expect: { point: 10, net: 0 },
  },
  {
    chapter: 5,
    kind: 'bet',
    title: 'Shah adds $75 of odds',
    why: '3× on the 10, paying 2 to 1. The casino’s edge is only on the $25 line bet, so the odds shrink its cut of everything Shah has riding.',
    moves: [{ bet: 'pass', chip: 75 }],
    expect: { bankroll: 1270 },
  },
  {
    chapter: 5,
    kind: 'bet',
    title: 'Shah places the 6 and 8',
    why: 'Both lost on the seven out, so Shah sets them back up: $30 each, in $6 chunks so each one wins $35.',
    moves: [
      { bet: 'box6', chip: 30 },
      { bet: 'box8', chip: 30 },
    ],
    expect: { bankroll: 1210 },
  },
  {
    chapter: 5,
    kind: 'roll',
    title: 'Eight the hard way',
    why: 'Place 8 wins $35. Luna’s hard 8 finally hits for $45, but only 1 hard 8 bet in 11 ever wins. Remember all the times it lost tonight.',
    moves: [{ roll: [4, 4] }],
    expect: { net: 35, bankroll: 1245 },
  },
  {
    chapter: 5,
    kind: 'roll',
    title: 'Six, easy',
    why: 'Place 6 wins $35. Shah could press it (bet more), but takes the cash: a steady player collects and keeps the same bets.',
    moves: [{ roll: [5, 1] }],
    expect: { net: 35, bankroll: 1280 },
  },
  {
    chapter: 5,
    kind: 'roll',
    title: 'Ten, winner! Shah made the point',
    why: 'The pass line pays $25 and the odds pay $150. Making the point keeps the dice, so Shah rolls a new come-out.',
    moves: [{ roll: [6, 4] }],
    expect: { net: 175, bankroll: 1530, point: null, shooter: 'you' },
  },
  {
    chapter: 5,
    kind: 'roll',
    title: 'Seven, front line winner',
    why: 'On the come-out a 7 wins the line, and Shah’s place bets are off, so they’re safe. The same 7 one roll later would have taken them.',
    moves: [{ roll: [3, 4] }],
    expect: { net: 25, bankroll: 1555, point: null },
  },
  {
    chapter: 5,
    kind: 'roll',
    title: 'The point is 5',
    why: 'Back to the routine. Notice Shah never has to think hard: the smart bets are the same every hand.',
    moves: [{ roll: [3, 2] }],
    expect: { point: 5, net: 0 },
  },
  {
    chapter: 5,
    kind: 'bet',
    title: 'Shah adds $100 of odds',
    why: '4× on the 5, paid 3 to 2. Line bet, full odds, Place 6 and 8: that’s the whole system.',
    moves: [{ bet: 'pass', chip: 100 }],
    expect: { bankroll: 1455 },
  },
  {
    chapter: 5,
    kind: 'roll',
    title: 'Seven out',
    why: 'Shah’s hand is over: the line, the odds and both place bets lose $185, and the dice pass to Justin. Win or lose, every bet Shah made was a smart one.',
    moves: [{ roll: [1, 6] }],
    expect: { net: -185, bankroll: 1455, shooter: 'justin' },
  },

  /* ---------------------------------------------------------------------- 7 · Recap */
  {
    chapter: 6,
    kind: 'recap',
    title: 'Shah’s night: $1,000 to $1,455',
    why: 'Shah got lucky tonight. Smart bets don’t promise a win, they keep the casino’s cut as small as it can be. Over many nights, that’s the whole game.',
  },
];

export interface DemoFrame {
  index: number;
  step: DemoStep;
  /** The table just before this step's moves. */
  before: GameState;
  /** The table after them. */
  state: GameState;
  /** The roll this step made, if it rolled. */
  roll: RollRecord | null;
}

/** Shah plays the Strip table with the friends seated and the coach on Stop me, sound as you have it. */
export function demoStart(sound = true): GameState {
  return createInitialState(1, 'strip', { coachTiming: 'stop', friends: true, sound });
}

function apply(s: GameState, m: Move): GameState {
  let a: GameAction;
  if ('bet' in m) a = { type: 'TAP_ZONE', zone: m.bet, chip: m.chip };
  else if ('roll' in m) a = { type: 'ROLL', seq: s.seq, dice: m.roll };
  else if ('tryRoll' in m) a = { type: 'ROLL', seq: s.seq };
  else a = { type: 'FIX_COACH' };
  const next = gameReducer(s, a);
  if (next === s) throw new Error(`Demo move refused: ${JSON.stringify(m)}`);
  return next;
}

/** Replay the whole script once. Pure, so stepping back is just picking an earlier frame. */
export function buildDemo(sound = true): DemoFrame[] {
  let s = demoStart(sound);
  return STEPS.map((step, index) => {
    const before = s;
    for (const m of step.moves ?? []) s = apply(s, m);
    const rolled = s.lastRoll && s.lastRoll.id !== before.lastRoll?.id ? s.lastRoll : null;
    return { index, step, before, state: s, roll: rolled };
  });
}

/** Seconds to read a step: about 15 characters a second, never under 4 or over 9.5. */
export function dwellMs(step: DemoStep): number {
  const chars = step.title.length + step.why.length;
  return Math.round(Math.min(9500, Math.max(4000, 1200 + chars * 42)));
}
