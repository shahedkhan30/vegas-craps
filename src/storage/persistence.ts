import { createInitialState, defaultSettings, emptyLeaks, emptyStats, STATE_VERSION } from '../engine/gameReducer';
import { isPoint, TABLES } from '../engine/rules';
import { FRIENDS, SHOOTER_ORDER, type Bet, type BetKind, type GameState, type LeakId } from '../engine/types';

export const STORAGE_KEY = 'vegas-craps:state';

/** Minimal Storage surface so this module stays DOM-free and testable. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LoadResult {
  state: GameState;
  /** 'fresh' = nothing saved, 'restored' = saved state loaded, 'recovered' = saved state was corrupt and replaced. */
  status: 'fresh' | 'restored' | 'recovered';
}

const isInt = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

const KINDS: ReadonlySet<BetKind> = new Set<BetKind>([
  'pass', 'dontPass', 'passOdds', 'dontPassOdds', 'come', 'dontCome', 'comeOn', 'comeOdds', 'dcOn', 'dcOdds',
  'place', 'buy', 'big', 'hard', 'field', 'any7', 'anyCraps', 'two', 'three', 'yo', 'twelve',
]);
const OWNERS = new Set<string>(SHOOTER_ORDER);
const LEAKS: readonly LeakId[] = ['big68', 'place410', 'placePoint', 'field', 'hardway', 'prop'];

function isBet(x: unknown): x is Bet {
  return (
    isObj(x) &&
    isInt(x.id) &&
    typeof x.owner === 'string' &&
    OWNERS.has(x.owner) &&
    typeof x.kind === 'string' &&
    KINDS.has(x.kind as BetKind) &&
    (x.num === undefined || isInt(x.num)) &&
    isInt(x.amount) &&
    x.amount > 0 &&
    isInt(x.fresh) &&
    x.fresh >= 0 &&
    x.fresh <= x.amount
  );
}

/** The friends were renamed: Priya, Maya, Dev and Jay became Justin, Ludwig, Jesse and Luna. */
const OLD_IDS: Record<string, string> = { priya: 'justin', maya: 'ludwig', dev: 'jesse', jay: 'luna' };

/** Carries a save from before the rename across: player ids as values (shooter, bet owners) and as keys (friendsNet). */
export function renameOldIds(x: unknown): unknown {
  if (typeof x === 'string') return OLD_IDS[x] ?? x;
  if (Array.isArray(x)) return x.map(renameOldIds);
  if (isObj(x)) return Object.fromEntries(Object.entries(x).map(([k, v]) => [OLD_IDS[k] ?? k, renameOldIds(v)]));
  return x;
}

/** Structural validation. Anything that fails is treated as corrupt. */
export function validateState(x: unknown): x is GameState {
  if (!isObj(x)) return false;
  if (x.version !== STATE_VERSION) return false;
  if (!isInt(x.seq) || !isInt(x.rng) || !isInt(x.bankroll) || x.bankroll < 0) return false;
  if (typeof x.tableId !== 'string' || !(x.tableId in TABLES)) return false;
  if (x.point !== null && !(isInt(x.point) && isPoint(x.point))) return false;
  if (typeof x.shooter !== 'string' || !OWNERS.has(x.shooter)) return false;
  if (!Array.isArray(x.bets) || !x.bets.every(isBet)) return false;
  if (!isInt(x.nextId) || !isInt(x.rollId) || !isInt(x.handRolls)) return false;
  if (!isObj(x.settings) || !isObj(x.stats) || !isObj(x.friendsNet)) return false;
  return true;
}

/** Fill fields added after a save was written, without trusting unknown keys. */
function normalize(s: GameState): GameState {
  const stats = { ...emptyStats(), ...s.stats };
  const leaks = emptyLeaks();
  for (const c of LEAKS) {
    const l = (s.stats?.leaks as Record<string, unknown> | undefined)?.[c];
    if (isObj(l) && isInt(l.count) && isNum(l.cost)) leaks[c] = { count: l.count, cost: l.cost };
  }
  const settings = { ...defaultSettings(), ...s.settings };
  if (settings.coachTiming !== 'stop' && settings.coachTiming !== 'after') settings.coachTiming = 'stop';
  const friendsNet = { justin: 0, ludwig: 0, jesse: 0, luna: 0 };
  for (const f of FRIENDS) if (isNum(s.friendsNet[f])) friendsNet[f] = s.friendsNet[f];
  return {
    ...s,
    settings,
    stats: { ...stats, leaks },
    friendsNet,
    undo: Array.isArray(s.undo) ? s.undo : [],
    history: Array.isArray(s.history) ? s.history.slice(0, 12) : [],
    lastRoll: s.lastRoll ?? null,
    // A mistake card from the last session is stale; the chips are still there to fix.
    coach: null,
    notice: null,
    prompt: null,
  };
}

export function serialize(state: GameState): string {
  return JSON.stringify(state);
}

export function loadState(store: KeyValueStore | null | undefined, entropy: number): LoadResult {
  if (!store) return { state: createInitialState(entropy), status: 'fresh' };
  let raw: string | null = null;
  try {
    raw = store.getItem(STORAGE_KEY);
  } catch {
    return { state: createInitialState(entropy), status: 'fresh' };
  }
  if (raw === null) return { state: createInitialState(entropy), status: 'fresh' };
  try {
    const parsed: unknown = renameOldIds(JSON.parse(raw));
    if (validateState(parsed)) return { state: normalize(parsed), status: 'restored' };
  } catch {
    // fall through to recovery
  }
  return { state: createInitialState(entropy), status: 'recovered' };
}

/** Synchronous save so a reload can never land on an older state. Returns false if storage is unavailable or full. */
export function saveState(store: KeyValueStore | null | undefined, state: GameState): boolean {
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, serialize(state));
    return true;
  } catch {
    return false;
  }
}
