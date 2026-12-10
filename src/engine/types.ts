/** All money is whole dollars. Mistake costs are expected dollars and may have cents. */

export type Point = 4 | 5 | 6 | 8 | 9 | 10;
export const POINTS: readonly Point[] = [4, 5, 6, 8, 9, 10];
export type HardNum = 4 | 6 | 8 | 10;

export type PlayerId = 'you' | 'justin' | 'ludwig' | 'jesse' | 'luna';
export type FriendId = Exclude<PlayerId, 'you'>;
export const FRIENDS: readonly FriendId[] = ['justin', 'ludwig', 'jesse', 'luna'];
/** Dice pass clockwise around the table, to the shooter's left. */
export const SHOOTER_ORDER: readonly PlayerId[] = ['ludwig', 'you', 'justin', 'luna', 'jesse'];

export type BetKind =
  | 'pass'
  | 'dontPass'
  | 'passOdds'
  | 'dontPassOdds'
  | 'come'
  | 'dontCome'
  | 'comeOn'
  | 'comeOdds'
  | 'dcOn'
  | 'dcOdds'
  | 'place'
  | 'buy'
  | 'big'
  | 'hard'
  | 'field'
  | 'any7'
  | 'anyCraps'
  | 'two'
  | 'three'
  | 'yo'
  | 'twelve';

export interface Bet {
  id: number;
  owner: PlayerId;
  kind: BetKind;
  /** The number for place, buy, big, hard, come/don't come on a number and their odds. */
  num?: number;
  amount: number;
  /** Dollars added since the last roll: these can be undone and the coach grades them at the roll. */
  fresh: number;
  /** Roll id after which this bet went down (friends' new bets stay hidden while that roll plays out). */
  since: number;
}

export type Zone =
  | 'pass'
  | 'dontPass'
  | 'come'
  | 'dontCome'
  | 'field'
  | 'box4'
  | 'box5'
  | 'box6'
  | 'box8'
  | 'box9'
  | 'box10'
  | 'big6'
  | 'big8'
  | 'hard4'
  | 'hard6'
  | 'hard8'
  | 'hard10'
  | 'any7'
  | 'anyCraps'
  | 'two'
  | 'three'
  | 'yo'
  | 'twelve'
  | 'ce'
  | 'horn';

export type TableId = 'strip' | 'classic';
export type CoachTiming = 'stop' | 'after';

export interface Settings {
  coachTiming: CoachTiming;
  friends: boolean;
  sound: boolean;
}

export type LeakId = 'big68' | 'place410' | 'placePoint' | 'field' | 'hardway' | 'prop';

export interface Mistake {
  leak: LeakId;
  betId: number;
  kind: BetKind;
  num?: number;
  amount: number;
  /** Expected dollars lost per decision versus the right play. */
  cost: number;
  headline: string;
  reason: string;
}

export interface CoachCard {
  id: number;
  /** Stop me mode: the roll waits for Fix it or Roll anyway. */
  blocking: boolean;
  mistakes: Mistake[];
  total: number;
}

export type Outcome = 'win' | 'lose' | 'push' | 'travel' | 'off';

export interface BetEvent {
  betId: number;
  owner: PlayerId;
  kind: BetKind;
  num?: number;
  amount: number;
  outcome: Outcome;
  /** Profit on a win (the stake is returned on top unless the bet stays up). */
  payout: number;
  /** Bet is still on the felt after this roll. */
  stays: boolean;
  /** A come or don't come bet moving to its number. */
  toNum?: number;
}

export interface RollRecord {
  id: number;
  d1: number;
  d2: number;
  total: number;
  shooter: PlayerId;
  pointBefore: Point | null;
  pointAfter: Point | null;
  sevenOut: boolean;
  pointMade: boolean;
  /** Next shooter after a seven out. */
  nextShooter: PlayerId | null;
  events: BetEvent[];
  /** Your chips back to the rail this roll (stakes returned plus winnings). */
  youBack: number;
  /** Your net result this roll: winnings minus losses. */
  youNet: number;
  call: string;
  detail: string;
}

export interface LeakStat {
  count: number;
  cost: number;
}

export interface Stats {
  rolls: number;
  decisions: number;
  good: number;
  mistakeCost: number;
  leaks: Record<LeakId, LeakStat>;
  /** Total bought in: the starting bankroll plus every reset. */
  bankIn: number;
  biggestWin: number;
  longestHand: number;
  yourShoots: number;
}

export interface Notice {
  id: number;
  text: string;
}

export type Prompt = 'needLineBet' | null;

export interface GameState {
  version: number;
  seq: number;
  rng: number;
  tableId: TableId;
  bankroll: number;
  point: Point | null;
  shooter: PlayerId;
  handRolls: number;
  bets: Bet[];
  nextId: number;
  /** One entry per tap since the last roll: the bets it touched and by how much. */
  undo: { betId: number; amount: number }[][];
  rollId: number;
  lastRoll: RollRecord | null;
  history: { d1: number; d2: number }[];
  friendsNet: Record<FriendId, number>;
  stats: Stats;
  settings: Settings;
  coach: CoachCard | null;
  notice: Notice | null;
  prompt: Prompt;
}

export type Tool = 'chip' | 'takeDown';

export type GameAction =
  | { type: 'TAP_ZONE'; zone: Zone; chip: number }
  | { type: 'TAP_BET'; betId: number; chip: number }
  | { type: 'TAKE_DOWN_ZONE'; zone: Zone }
  | { type: 'TAKE_DOWN_BET'; betId: number }
  | { type: 'UNDO' }
  | { type: 'ROLL'; seq: number; confirm?: boolean; dice?: [number, number] }
  | { type: 'FIX_COACH' }
  | { type: 'DISMISS_COACH' }
  | { type: 'PASS_DICE' }
  | { type: 'BET_LINE_MIN' }
  | { type: 'SET_TABLE'; tableId: TableId }
  | { type: 'SETTINGS'; patch: Partial<Settings> }
  | { type: 'RESET_BANKROLL' }
  | { type: 'START_OVER'; entropy: number };
