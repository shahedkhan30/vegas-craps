import { useRef, type CSSProperties } from 'react';
import { PLAYER_NAME } from '../engine/gameReducer';
import { TABLES } from '../engine/rules';
import type { Bet, BetEvent, GameState, PlayerId, RollRecord, Zone } from '../engine/types';
import { pointIn } from '../ui/landscape';
import { CHIP, DICE_HOME, diceLanding, FELT_H, FELT_W, HALF, PLAYER_DOT, puckSpot, SEAT_FELT, SEATS, spotFor, zoneAt } from '../ui/layout';
import { ChipStack } from './Chip';
import { FeltPrint } from './FeltPrint';
import { DieFace } from './Icons';

export type ShowPhase = 'throw' | 'settle';
export interface RollShow {
  before: GameState;
  roll: RollRecord;
  phase: ShowPhase;
}

export interface TapLabel {
  id: number;
  x: number;
  y: number;
  text: string;
}

interface Props {
  state: GameState;
  show: RollShow | null;
  flagged: ReadonlySet<number>;
  tapLabel: TapLabel | null;
  /** Felt coordinates of the tap, so the confirmation label appears under the finger. */
  onZone: (zone: Zone, x: number, y: number) => void;
  disabled: boolean;
  /** Watch a game: the player in your seat. */
  youName?: string;
  /** Tutorial: gold rings in felt coordinates. A ring pulses on chips that just went down; a steady one marks what a lesson is about. */
  focus?: { id: string; x: number; y: number; w?: number; h?: number; steady?: boolean }[];
  /** Tutorial: light up a player's name tag. */
  glowSeat?: PlayerId;
}

/** Losing chips go to the dealer working that end. */
const DEALER_FELT = { L: { x: 162, y: -6 }, R: { x: 582, y: -6 } };

export function Table({ state, show, flagged, tapLabel, onZone, disabled, youName, focus, glowSeat }: Props) {
  const felt = useRef<HTMLDivElement>(null);
  const shown = show ? show.before : state;
  const point = show ? show.before.point : state.point;
  const events = new Map<number, BetEvent>();
  if (show?.phase === 'settle') for (const e of show.roll.events) events.set(e.betId, e);

  const onDown = (e: React.PointerEvent) => {
    if (disabled || !felt.current) return;
    const { fx, fy } = pointIn(felt.current, e.clientX, e.clientY);
    const x = fx * FELT_W;
    const y = fy * FELT_H;
    const z = zoneAt(x, y);
    if (z) onZone(z, x, y);
  };

  const after = state.bets;
  const shooter = show ? show.roll.shooter : state.shooter;

  return (
    <div className="relative shrink-0" style={{ width: 756, height: 248, borderRadius: 90, background: '#2A1B12', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08), 0 12px 26px rgba(0,0,0,0.22)' }}>
      <div
        ref={felt}
        onPointerDown={onDown}
        className="absolute overflow-hidden"
        style={{
          left: 10,
          top: 10,
          width: FELT_W,
          height: FELT_H,
          borderRadius: 80,
          backgroundImage: 'radial-gradient(ellipse 70% 90% at 50% 45%, #178553 0%, #0F6640 60%, #0A4D30 100%)',
          boxShadow: 'inset 0 0 0 4px #0A4D30, inset 0 0 0 5.5px rgba(232,193,90,0.7)',
          cursor: disabled ? 'default' : 'pointer',
          touchAction: 'manipulation',
        }}
        role="application"
        aria-label="Craps table. Tap a bet to put your chip on it."
      >
        <FeltPrint field12={TABLES[state.tableId].field12} />

        {/* Chips */}
        {shown.bets.map((b) => (
          <BetChip key={b.id} bet={b} all={shown.bets} ev={events.get(b.id)} after={after} flagged={flagged.has(b.id)} />
        ))}
        {show?.phase === 'settle' &&
          show.roll.events
            .filter((e) => e.outcome === 'win' && e.payout > 0)
            .map((e) => {
              const b = show.before.bets.find((x) => x.id === e.betId);
              if (!b) return null;
              const p = spotFor(b, show.before.bets);
              const seat = SEAT_FELT[e.owner];
              return (
                <span
                  key={`pay-${e.betId}`}
                  className="pay-out absolute"
                  style={{ left: p.x - CHIP / 2, top: p.y - CHIP / 2, zIndex: 400, '--to-x': `${seat.x - p.x}px`, '--to-y': `${seat.y - p.y}px` } as CSSProperties}
                >
                  <ChipStack amount={e.payout} />
                </span>
              );
            })}

        <Pucks point={point} />
        <Dice show={show} last={state.lastRoll} shooter={shooter} />

        {tapLabel && (
          <span
            key={tapLabel.id}
            className="tap-label pointer-events-none absolute whitespace-nowrap rounded-full bg-ink/85 px-2 py-[3px] text-[10px] font-bold text-white"
            style={{ left: Math.min(FELT_W - 90, Math.max(8, tapLabel.x - 30)), top: Math.max(2, tapLabel.y - 34), zIndex: 500 }}
          >
            {tapLabel.text}
          </span>
        )}
      </div>

      {/* Rings sit on the rail layer, not inside the felt, so one near the edge is never clipped. */}
      {focus?.map((f) => {
        const w = f.w ?? 34;
        const h = f.h ?? 34;
        return (
          <span
            key={f.id}
            className={`${f.steady ? 'spot-ring' : 'focus-ring'} pointer-events-none absolute`}
            style={{ left: 10 + f.x - w / 2, top: 10 + f.y - h / 2, width: w, height: h, zIndex: 420, borderRadius: f.w ? 12 : 999 }}
            aria-hidden
          />
        );
      })}

      <RailTags shooter={shooter} youName={youName} glow={glowSeat} />
    </div>
  );
}

function BetChip({ bet, all, ev, after, flagged }: { bet: Bet; all: Bet[]; ev?: BetEvent; after: Bet[]; flagged: boolean }) {
  let p = spotFor(bet, all);
  let cls = 'chip-move';
  let style: CSSProperties = {};
  if (ev) {
    if (ev.outcome === 'travel') {
      const moved = after.find((x) => x.id === bet.id);
      if (moved) p = spotFor(moved, after);
    } else if (ev.outcome === 'lose') {
      // A short pull toward the dealer working that end, then gone: no chips crossing the whole layout.
      const d = DEALER_FELT[p.x < FELT_W / 2 ? 'L' : 'R'];
      cls = 'sweep';
      style = { '--to-x': `${(d.x - p.x) * 0.3}px`, '--to-y': `${(d.y - p.y) * 0.3}px` } as CSSProperties;
    } else if (!ev.stays) {
      // Won and comes down, pushed, or was off: back to its owner.
      const seat = SEAT_FELT[bet.owner];
      cls = 'sweep';
      style = { '--to-x': `${seat.x - p.x}px`, '--to-y': `${seat.y - p.y}px`, animationDelay: ev.outcome === 'win' ? '520ms' : '180ms' } as CSSProperties;
    }
  }
  return (
    <span
      className={`absolute ${cls}`}
      style={{ left: 0, top: 0, transform: cls === 'chip-move' ? `translate(${p.x - CHIP / 2}px, ${p.y - CHIP / 2}px)` : undefined, zIndex: flagged ? 300 : Math.round(p.y), pointerEvents: 'none', ...(cls === 'sweep' ? { left: p.x - CHIP / 2, top: p.y - CHIP / 2 } : {}), ...style }}
      data-bet={bet.kind}
      data-owner={bet.owner}
    >
      <span key={bet.amount} className="chip-drop block">
        <ChipStack amount={bet.amount} flagged={flagged} />
      </span>
    </span>
  );
}

function Puck({ on, x, y }: { on: boolean; x: number; y: number }) {
  return (
    <span
      className="puck absolute flex items-center justify-center rounded-full"
      style={{
        left: 0,
        top: 0,
        width: 19,
        height: 19,
        transform: `translate(${x}px, ${y}px)`,
        zIndex: 350,
        background: on ? '#FAF8F2' : '#111111',
        boxShadow: on ? 'inset 0 0 0 2px #111111, 0 2px 4px rgba(0,0,0,0.4)' : 'inset 0 0 0 1.5px #FAF8F2, 0 2px 4px rgba(0,0,0,0.4)',
      }}
      aria-hidden
    >
      <span className="wide text-[6.5px] font-black leading-none" style={{ color: on ? '#111' : '#FAF8F2' }}>
        {on ? 'ON' : 'OFF'}
      </span>
    </span>
  );
}

function Pucks({ point }: { point: number | null }) {
  const s = puckSpot(point);
  return (
    <>
      <Puck on={point !== null} x={s.L.x} y={s.L.y} />
      <Puck on={point !== null} x={s.R.x} y={s.R.y} />
    </>
  );
}

const DIE = 14;

function Dice({ show, last, shooter }: { show: RollShow | null; last: RollRecord | null; shooter: PlayerId }) {
  const faces = show ? [show.roll.d1, show.roll.d2] : last ? [last.d1, last.d2] : [5, 3];
  const half = HALF[show ? show.roll.shooter : shooter];
  const land = diceLanding(half);
  const from = SEAT_FELT[show ? show.roll.shooter : shooter];
  return (
    <>
      {[0, 1].map((i) => {
        const home = DICE_HOME[i];
        const to = { x: land.x + i * 18, y: land.y + (i ? 6 : -4) };
        const rest = i ? 18 : -14;
        let style: CSSProperties;
        let cls = 'dice-home';
        if (show?.phase === 'throw') {
          cls = 'dice-throw';
          style = {
            '--from-x': `${from.x + i * 10}px`,
            '--from-y': `${from.y - 10}px`,
            '--to-x': `${to.x}px`,
            '--to-y': `${to.y}px`,
            '--over-x': `${half === 'L' ? 26 : -26}px`,
            '--spin': `${(half === 'L' ? 1 : -1) * (540 + i * 140)}deg`,
            '--rest': `${rest}deg`,
            animationDelay: `${i * 40}ms`,
          } as CSSProperties;
        } else if (show?.phase === 'settle') {
          cls = '';
          style = { transform: `translate(${to.x}px, ${to.y}px) rotate(${rest}deg)` };
        } else {
          style = { transform: `translate(${home.x}px, ${home.y}px) rotate(${rest}deg)` };
        }
        return (
          <span key={i} className={`absolute ${cls}`} style={{ left: 0, top: 0, width: DIE, height: DIE, zIndex: 450, filter: 'drop-shadow(0 2px 2px rgba(0,0,0,0.4))', ...style }} aria-hidden>
            <DieFace n={faces[i]} size={show?.phase === 'throw' ? DIE + 2 : DIE} />
          </span>
        );
      })}
    </>
  );
}

function Tag({ children, style, kind = 'friend', glow = false }: { children: React.ReactNode; style: CSSProperties; kind?: 'friend' | 'you' | 'shooter' | 'crew'; glow?: boolean }) {
  const base: Record<typeof kind, string> = {
    friend: 'h-5 bg-white px-2 text-[11px] text-ink shadow-[0_1px_4px_rgba(0,0,0,0.3)]',
    you: 'h-[22px] bg-white px-2.5 text-[12px] text-ink shadow-[0_0_0_2px_#E8C15A,0_2px_5px_rgba(0,0,0,0.3)]',
    shooter: 'h-[22px] bg-casino-red pl-[5px] pr-[9px] text-[12px] text-white shadow-[0_2px_5px_rgba(0,0,0,0.3)]',
    crew: 'h-4 bg-ink px-2 text-[9px] text-white',
  };
  return (
    <span className={`absolute flex items-center gap-1 whitespace-nowrap rounded-full font-bold ${base[kind]} ${glow ? 'seat-glow' : ''}`} style={style}>
      {children}
    </span>
  );
}

const ShooterDice = () => (
  <span className="flex items-center justify-center rounded-[4px] bg-white p-[2px]">
    <DieFace n={5} size={10} />
  </span>
);

function RailTags({ shooter, youName = 'You', glow }: { shooter: PlayerId; youName?: string; glow?: PlayerId }) {
  const seat = (id: PlayerId) => {
    const s = SEATS[id];
    const pos: CSSProperties = id === 'luna' ? { right: 756 - s.x - 44, top: s.y } : { left: s.x, top: s.y };
    const name = id === 'you' ? youName : PLAYER_NAME[id];
    if (id === shooter)
      return (
        <Tag key={id} kind="shooter" glow={glow === id} style={{ ...pos, ...(id === 'you' ? { boxShadow: '0 0 0 2px #E8C15A, 0 2px 5px rgba(0,0,0,0.3)' } : {}) }}>
          <ShooterDice />
          {name} · shooter
        </Tag>
      );
    if (id === 'you')
      return (
        <Tag key={id} kind="you" glow={glow === id} style={pos}>
          {youName}
        </Tag>
      );
    return (
      <Tag key={id} glow={glow === id} style={pos}>
        <span className="h-[7px] w-[7px] rounded-full" style={{ background: PLAYER_DOT[id] }} />
        {name}
      </Tag>
    );
  };
  return (
    <div className="pointer-events-none absolute inset-0" style={{ zIndex: 600 }}>
      <Tag kind="crew" style={{ left: 150, top: -7 }}>
        Dealer
      </Tag>
      <Tag kind="crew" style={{ left: 356, top: -7 }}>
        Boxman
      </Tag>
      <Tag kind="crew" style={{ left: 570, top: -7 }}>
        Dealer
      </Tag>
      <Tag kind="crew" style={{ left: 354, top: 234, height: 20, fontSize: 10, paddingInline: 9 }}>
        Stickman
      </Tag>
      {(['justin', 'luna', 'jesse', 'ludwig', 'you'] as PlayerId[]).map(seat)}
    </div>
  );
}
