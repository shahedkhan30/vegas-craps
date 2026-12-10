import type { Bet, PlayerId, Zone } from '../engine/types';

/**
 * Geometry of the Paper design "1 · Real table". The felt is 736×228 and sits at (10,10) inside the
 * 756×248 rail. Everything here is in felt coordinates unless it says otherwise.
 */
export const FELT_W = 736;
export const FELT_H = 228;
export const CHIP = 22;
const BOX_W = 200 / 6;
const NUMS = [4, 5, 6, 8, 9, 10] as const;

/**
 * Which end of the table a player stands at. You, Justin and Ludwig bet on the left; Jesse and Luna on the right.
 * Seats run clockwise in SHOOTER_ORDER, so the dice pass to the shooter's left: Ludwig, You, Justin, Luna, Jesse.
 */
export const HALF: Record<PlayerId, 'L' | 'R'> = { you: 'L', justin: 'L', ludwig: 'L', jesse: 'R', luna: 'R' };

/** Rail tags, in rail coordinates (756×248). */
export const SEATS: Record<PlayerId, { x: number; y: number }> = {
  justin: { x: 6, y: 18 },
  you: { x: 44, y: 232 },
  ludwig: { x: 226, y: 234 },
  jesse: { x: 462, y: 236 },
  luna: { x: 706, y: 18 },
};
/** Where chips go when they are paid to a player, in felt coordinates (just inside their seat). */
export const SEAT_FELT: Record<PlayerId, { x: number; y: number }> = {
  justin: { x: 30, y: 16 },
  you: { x: 60, y: 226 },
  ludwig: { x: 250, y: 232 },
  jesse: { x: 486, y: 232 },
  luna: { x: 706, y: 16 },
};
export const PLAYER_DOT: Record<PlayerId, string> = { you: '#E8C15A', justin: '#E2558F', jesse: '#1D4ED8', ludwig: '#F59E0B', luna: '#16A34A' };

export const boxCenter = (n: number, half: 'L' | 'R') => (half === 'L' ? 88 : 448) + BOX_W * NUMS.indexOf(n as (typeof NUMS)[number]) + BOX_W / 2;

/** The dice rest in front of the stickman between rolls (top-left of each 14px die). */
export const DICE_HOME = [
  { x: 351, y: 212 },
  { x: 369, y: 212 },
];
/** Dice land in the come area at the far end from the shooter. */
export const diceLanding = (half: 'L' | 'R') => (half === 'L' ? { x: 560, y: 92 } : { x: 160, y: 92 });

/* ----------------------------------------------------------------- hit test */

const CENTER = { x: 298, y: 14, w: 140, h: 200 };

/** The bet zone under a point on the felt. Forgiving: the whole printed area counts, out to the rail. */
export function zoneAt(x: number, y: number): Zone | null {
  if (x >= CENTER.x - 6 && x <= CENTER.x + CENTER.w + 6) {
    if (y < CENTER.y || y > CENTER.y + CENTER.h) return null;
    const cy = y - CENTER.y;
    const left = x < CENTER.x + 70;
    if (cy < 24) return 'any7';
    if (cy < 61) return left ? 'hard6' : 'hard10';
    if (cy < 98) return left ? 'hard8' : 'hard4';
    if (cy < 134) {
      const q = Math.max(0, Math.min(3, Math.floor((x - CENTER.x) / 35)));
      return (['two', 'three', 'twelve', 'yo'] as const)[q];
    }
    if (cy < 170) return 'anyCraps';
    return x < CENTER.x + 77 ? 'ce' : 'horn';
  }
  const half: 'L' | 'R' = x < 368 ? 'L' : 'R';
  const mx = half === 'L' ? x : FELT_W - x;
  if (mx >= 52 && y < 72) {
    if (mx < 88) return 'dontCome';
    const i = Math.max(0, Math.min(5, Math.floor((x - (half === 'L' ? 88 : 448)) / BOX_W)));
    return `box${NUMS[i]}` as Zone;
  }
  if (mx >= 52 && y >= 72 && y < 124) return 'come';
  if (mx >= 52 && y >= 124 && y < 176 && (mx >= 80 || y <= 148 || Math.hypot(mx - 80, y - 148) <= 28)) {
    if (mx >= 100) return 'field';
    if (half === 'L') return x < 76.5 ? 'big6' : 'big8';
    return x < 660.5 ? 'big6' : 'big8';
  }
  // The two end bands: don't pass bar inside, pass line outside (out to the rail, including the odds apron).
  const d = mx < 80 && y > 148 ? Math.hypot(mx - 80, y - 148) : mx < 80 ? 80 - mx : y - 148;
  if (d <= 50) return 'dontPass';
  return 'pass';
}

/* ------------------------------------------------------------- chip spots */

type Pt = { x: number; y: number };
const mirror = (p: Pt, half: 'L' | 'R'): Pt => (half === 'L' ? p : { x: FELT_W - p.x, y: p.y });

/** Left-end spots per seat; the right end mirrors them. */
const END: Record<'near' | 'mid' | 'corner', Record<string, Pt>> = {
  // You (bottom left).
  near: { pass: { x: 107, y: 204 }, passOdds: { x: 112, y: 219 }, dontPass: { x: 99, y: 187 }, dontPassOdds: { x: 104, y: 182 }, come: { x: 112, y: 99 }, dontCome: { x: 70, y: 58 }, field: { x: 124, y: 165 } },
  // Ludwig (bottom, left of the stickman) and Jesse (the mirror spot on the right).
  mid: { pass: { x: 257, y: 210 }, passOdds: { x: 262, y: 220 }, dontPass: { x: 274, y: 187 }, dontPassOdds: { x: 279, y: 182 }, come: { x: 250, y: 99 }, dontCome: { x: 70, y: 38 }, field: { x: 266, y: 165 } },
  // Justin and Luna at the corners.
  corner: { pass: { x: 17, y: 166 }, passOdds: { x: 17, y: 142 }, dontPass: { x: 41, y: 116 }, dontPassOdds: { x: 41, y: 94 }, come: { x: 72, y: 99 }, dontCome: { x: 70, y: 18 }, field: { x: 114, y: 140 } },
};
const SEAT_KIND: Record<PlayerId, 'near' | 'mid' | 'corner'> = { you: 'near', ludwig: 'mid', jesse: 'mid', justin: 'corner', luna: 'corner' };

/** Center props: per cell center; your chip sits left of the label, a friend's to the right. */
const CENTER_CELLS: Record<string, { x: number; y: number; w: number }> = {
  any7: { x: 368, y: 26, w: 140 },
  hard6: { x: 333, y: 56.5, w: 70 },
  hard10: { x: 403, y: 56.5, w: 70 },
  hard8: { x: 333, y: 93.5, w: 70 },
  hard4: { x: 403, y: 93.5, w: 70 },
  two: { x: 315.5, y: 130, w: 35 },
  three: { x: 350.5, y: 130, w: 35 },
  twelve: { x: 385.5, y: 130, w: 35 },
  yo: { x: 420.5, y: 130, w: 35 },
  anyCraps: { x: 368, y: 166, w: 140 },
};

function centerSpot(key: string, owner: PlayerId): Pt {
  const c = CENTER_CELLS[key];
  if (c.w <= 35) return { x: c.x, y: c.y + 2 };
  const side = owner === 'you' ? -1 : 1;
  return { x: c.x + side * (c.w / 2 - 13), y: c.y };
}

/** Where a bet's chips sit. Box bets take slots so two of your bets on one number don't hide each other. */
export function spotFor(b: Bet, all: Bet[]): Pt {
  const half = HALF[b.owner];
  const kind = SEAT_KIND[b.owner];
  switch (b.kind) {
    case 'pass':
    case 'passOdds':
    case 'dontPass':
    case 'dontPassOdds':
    case 'come':
    case 'dontCome':
    case 'field':
      return mirror(END[kind][b.kind], half);
    case 'big': {
      if (half === 'L') return { x: b.num === 6 ? 64 : 89, y: 160 };
      return { x: b.num === 6 ? 648 : 672, y: 160 };
    }
    case 'hard':
      return centerSpot(`hard${b.num}`, b.owner);
    case 'any7':
    case 'anyCraps':
    case 'two':
    case 'three':
    case 'yo':
    case 'twelve':
      return centerSpot(b.kind, b.owner);
    default: {
      // Place, buy, come and don't come on a number, and their odds.
      const n = b.num ?? 4;
      const cx = boxCenter(n, half);
      const flat = b.kind === 'comeOdds' ? 'comeOn' : b.kind === 'dcOdds' ? 'dcOn' : b.kind;
      const order = ['place', 'buy', 'comeOn', 'dcOn'];
      const taken = order.filter((k) => all.some((x) => x.owner === b.owner && x.num === n && x.kind === k));
      const slot = Math.max(0, taken.indexOf(flat));
      // A friend at your end of the table (Ludwig) stacks at the top of the box, so your chips stay in view.
      const ys = b.owner === 'you' ? [60, 22, 41] : [22, 41, 60];
      const p = { x: cx, y: ys[Math.min(slot, 2)] };
      // Odds ride on top of their come bet, nudged off-center like a dealer stacks them.
      return b.kind === 'comeOdds' || b.kind === 'dcOdds' ? { x: p.x + 5, y: p.y - 5 } : p;
    }
  }
}

/** Puck position (top-left) over a point box; OFF sits in the left don't come bar. */
export function puckSpot(point: number | null): { L: Pt; R: Pt } {
  if (point === null) return { L: { x: 60.5, y: 2 }, R: { x: 656.5, y: 2 } };
  return { L: { x: boxCenter(point, 'L') - 9.5, y: 9 }, R: { x: boxCenter(point, 'R') - 9.5, y: 9 } };
}
