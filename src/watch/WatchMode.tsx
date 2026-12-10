import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sound } from '../audio/soundEngine';
import { CoachNotice, TopBar } from '../components/Hud';
import { IconPause, IconPlay } from '../components/Icons';
import { Table, type RollShow, type TapLabel } from '../components/Table';
import { PLAYER_NAME } from '../engine/gameReducer';
import { betName, fmt$ } from '../engine/rules';
import type { Bet, PlayerId } from '../engine/types';
import { puckSpot, spotFor } from '../ui/layout';
import { useStageFit } from '../ui/useStageFit';
import { buildDemo, CHAPTERS, dwellMs, WATCH_NAME, type Area, type DemoFrame } from './demo';

/** Same table and header as playing, with a dark subtitle card under it for the why and the Back / Next buttons. */
const STAGE_W = 780;
const STAGE_H = 432;
const THROW_MS = 760;
const SETTLE_MS = 1500;

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const nameOf = (id: PlayerId) => (id === 'you' ? WATCH_NAME : PLAYER_NAME[id]);

/** Printed areas at Sam's end of the felt, in felt coordinates (center and size). */
const AREAS: Record<Exclude<Area, 'puck'>, { x: number; y: number; w: number; h: number }> = {
  pass: { x: 186, y: 212, w: 206, h: 26 },
  points: { x: 188, y: 37, w: 206, h: 70 },
  dice: { x: 367, y: 219, w: 46, h: 26 },
  come: { x: 175, y: 98, w: 244, h: 52 },
  field: { x: 199, y: 150, w: 200, h: 52 },
};

type Ring = { id: string; x: number; y: number; w?: number; h?: number; steady?: boolean };

/** The steady rings for a lesson: printed areas and the chips it talks about. */
function lessonRings(f: DemoFrame): Ring[] {
  return (f.step.spots ?? []).flatMap((s, k): Ring[] => {
    const id = `${f.index}-s${k}`;
    if ('area' in s) {
      if (s.area === 'puck') {
        const p = puckSpot(f.state.point).L;
        return [{ id, x: p.x + 9.5, y: p.y + 9.5, steady: true }];
      }
      return [{ id, ...AREAS[s.area], steady: true }];
    }
    const b = f.state.bets.find((x) => x.owner === s.bet.owner && x.kind === s.bet.kind && (s.bet.num === undefined || x.num === s.bet.num));
    return b ? [{ id, ...spotFor(b, f.state.bets), steady: true }] : [];
  });
}

/** Sam's bets that got chips on this step, with how much. */
function added(f: DemoFrame): { bet: Bet; delta: number }[] {
  return f.state.bets
    .filter((b) => b.owner === 'you')
    .map((bet) => ({ bet, delta: bet.amount - (f.before.bets.find((x) => x.id === bet.id)?.amount ?? 0) }))
    .filter((x) => x.delta > 0);
}

interface Fx {
  label: TapLabel | null;
  rings: Ring[];
}
const NO_FX: Fx = { label: null, rings: [] };

export function WatchMode({ onExit }: { onExit: () => void }) {
  const frames = useMemo(() => buildDemo(), []);
  const firstOf = useMemo(() => CHAPTERS.map((_, c) => frames.findIndex((f) => f.step.chapter === c)), [frames]);
  const { ref, fit } = useStageFit(STAGE_W, STAGE_H);
  const [i, setI] = useState(0);
  /** Off by default: you tap Next. Auto-play turns the pages for you. */
  const [playing, setPlaying] = useState(false);
  const [show, setShow] = useState<RollShow | null>(null);
  const [fx, setFx] = useState<Fx>(NO_FX);
  /** Bumped on every step and every resume: restarts the reading timer and its bar. */
  const [run, setRun] = useState(0);
  /** This step's roll is being animated, so its reading time starts after the dice land. */
  const [animated, setAnimated] = useState(false);
  const timers = useRef<number[]>([]);

  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => clear, []);

  const go = useCallback(
    (j: number, animate: boolean) => {
      clear();
      const f = frames[j];
      setI(j);
      setShow(null);
      setAnimated(animate && !!f.roll);
      setRun((r) => r + 1);
      const chips = animate ? added(f) : [];
      if (chips.length) {
        const lead = chips[chips.length - 1];
        const at = spotFor(lead.bet, f.state.bets);
        const total = chips.reduce((a, c) => a + c.delta, 0);
        setFx({
          label: { id: j, x: at.x, y: at.y, text: `+${fmt$(total)} ${chips.map((c) => betName(c.bet)).join(' + ')}` },
          rings: chips.map((c) => ({ id: `${j}-${c.bet.id}`, ...spotFor(c.bet, f.state.bets) })),
        });
        sound.play('chip');
      } else setFx(NO_FX);
      if (!animate) return;
      if (f.state.coach?.blocking && !f.before.coach) sound.play('warn');
      if (f.roll) {
        const r = f.roll;
        const t = reducedMotion() ? 150 : THROW_MS;
        setShow({ before: f.before, roll: r, phase: 'throw' });
        sound.play('flip');
        timers.current.push(
          window.setTimeout(() => {
            setShow((s) => (s && s.roll.id === r.id ? { ...s, phase: 'settle' } : s));
            if (r.youNet > 0) sound.play('win');
            else if (r.events.length) sound.play('card');
          }, t),
          window.setTimeout(() => setShow((s) => (s && s.roll.id === r.id ? null : s)), t + SETTLE_MS),
        );
      }
    },
    [frames],
  );

  const f = frames[i];
  const first = i === 0;
  const last = i === frames.length - 1;
  const wait = (animated ? (reducedMotion() ? 150 : THROW_MS) + SETTLE_MS : 0) + dwellMs(f.step);

  // Auto-play turns the page when the reading time is up. Any step or resume restarts the clock.
  useEffect(() => {
    if (!playing || last) return;
    const t = window.setTimeout(() => go(i + 1, true), wait);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, run]);
  useEffect(() => {
    if (last) setPlaying(false);
  }, [last]);

  const toggle = useCallback(() => {
    if (last) return;
    if (!playing) {
      // A fresh reading clock for this step, without waiting on dice that already landed.
      setAnimated(false);
      setRun((r) => r + 1);
    }
    setPlaying(!playing);
  }, [last, playing]);
  /** Back always pauses: if you went back, you want time to read. */
  const back = useCallback(() => {
    if (first) return;
    setPlaying(false);
    go(i - 1, false);
  }, [first, i, go]);
  const next = useCallback(() => (last ? onExit() : go(i + 1, true)), [i, last, go, onExit]);
  const again = useCallback(() => go(0, true), [go]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        next();
      } else if (e.key === 'ArrowLeft') back();
      else if (e.key === ' ') {
        e.preventDefault();
        toggle();
      } else if (e.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle, next, back, onExit]);

  const state = f.state;
  const flagged = useMemo(() => new Set(show ? [] : (state.coach?.mistakes.map((m) => m.betId) ?? [])), [state.coach, show]);
  const bankroll = show?.phase === 'throw' ? show.before.bankroll : state.bankroll;
  const rings = show ? [] : [...lessonRings(f), ...fx.rings];
  // The coach's card, as a player would see it, while it holds the roll (Fix it moves on to the fix).
  const coach = !show && state.coach?.blocking ? state.coach : null;

  const right = (
    <div className="flex items-center gap-2">
      <button
        onClick={toggle}
        disabled={last}
        aria-pressed={playing}
        className={`press flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full pl-3 pr-3.5 text-[13px] font-bold disabled:opacity-40 ${
          playing ? 'bg-ink text-white' : 'bg-white text-ink shadow-[inset_0_0_0_1px_#E2E2E2]'
        }`}
      >
        {playing ? <IconPause size={14} /> : <IconPlay size={14} />}
        Auto-play
      </button>
      <button onClick={onExit} className="press flex h-9 items-center rounded-full bg-sheet px-3.5 text-[13px] font-bold text-ink">
        Exit
      </button>
    </div>
  );

  return (
    <div ref={ref} className="stage-frame">
      <div
        className="stage flex flex-col"
        style={{ left: 0, top: 0, width: STAGE_W, height: STAGE_H, padding: '8px 12px 12px', transform: `translate(${fit.x}px, ${fit.y}px) scale(${fit.scale})` }}
      >
        <TopBar
          state={show ? show.before : state}
          bankroll={bankroll}
          youName={WATCH_NAME}
          sub={null}
          right={right}
        />
        <div className="relative mt-[14px]">
          <Table
            state={state}
            show={show}
            flagged={flagged}
            tapLabel={fx.label}
            onZone={() => {}}
            disabled
            youName={WATCH_NAME}
            focus={rings}
            glowSeat={show ? undefined : f.step.seat}
          />
          {coach && (
            <div className="absolute inset-x-0 top-[58px] z-[650] flex justify-center">
              <div className="flex w-[420px]">
                <CoachNotice card={coach} onFix={next} />
              </div>
            </div>
          )}
          {last && !show && <EndCard frame={f} onAgain={again} />}
        </div>
        <Narration
          frame={f}
          show={show}
          count={frames.length}
          chapterStarts={firstOf}
          bar={playing && !last ? { key: `${i}-${run}`, ms: wait } : null}
          first={first}
          last={last}
          onBack={back}
          onNext={next}
        />
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- narration */

interface NarrationProps {
  frame: DemoFrame;
  show: RollShow | null;
  count: number;
  chapterStarts: number[];
  bar: { key: string; ms: number } | null;
  first: boolean;
  last: boolean;
  onBack: () => void;
  onNext: () => void;
}

/** What the shooter is rooting for, shown while the dice are in the air. */
function rooting(show: RollShow): string {
  const p = show.before.point;
  if (p === null) return 'Come-out: 7 or 11 wins the pass line, and 2, 3 or 12 loses it.';
  return `The point is ${p}: a ${p} wins the pass line, and a 7 loses it.`;
}

const Chevron = ({ left = false, size = 12 }: { left?: boolean; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={left ? 'M7.5 2.5 4 6l3.5 3.5' : 'M4.5 2.5 8 6l-3.5 3.5'} />
  </svg>
);

/** The subtitle card: Back on the left, the words in the middle, where you are and Next on the right. */
function Narration({ frame, show, count, chapterStarts, bar, first, last, onBack, onNext }: NarrationProps) {
  const { step, index } = frame;
  const throwing = show?.phase === 'throw';
  const title = throwing ? `${nameOf(show.roll.shooter)} rolls…` : step.title;
  const why = throwing ? rooting(show) : step.why;
  const chapter = step.chapter;

  return (
    <div
      className="relative mt-auto flex h-[88px] shrink-0 items-center gap-4 overflow-hidden rounded-[22px] bg-ink pl-3 pr-3.5 shadow-[0_10px_24px_rgba(0,0,0,0.18)]"
      role="status"
      aria-live="polite"
    >
      <button
        onClick={onBack}
        disabled={first}
        aria-label="Back"
        className="press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.12] text-white active:bg-white/20 disabled:opacity-30"
      >
        <Chevron left size={14} />
      </button>
      <div key={`t-${index}-${throwing ? 'r' : 'w'}`} className="fade-in min-w-0 flex-1">
        <div className="wide truncate text-[15px] font-black leading-[19px] text-white">{title}</div>
        <div className="why mt-[3px] line-clamp-2 text-[12.5px] leading-[17px] text-white/75">{why}</div>
      </div>
      <div className="flex w-[132px] shrink-0 flex-col items-end gap-2.5">
        <span className="flex items-center gap-1.5">
          <span className="flex items-center gap-[3px]" aria-hidden>
            {CHAPTERS.map((name, c) => {
              const start = chapterStarts[c];
              const end = c + 1 < chapterStarts.length ? chapterStarts[c + 1] : count;
              const fill = c < chapter ? 1 : c > chapter ? 0 : (index - start + 1) / (end - start);
              return (
                <span key={name} className="relative block h-[4px] w-[11px] overflow-hidden rounded-full bg-white/[0.18]">
                  <span className="absolute inset-y-0 left-0 rounded-full bg-gold-soft transition-[width] duration-300" style={{ width: `${fill * 100}%` }} />
                </span>
              );
            })}
          </span>
          <span className="tabular w-[34px] text-right text-[10.5px] font-bold leading-[14px] text-white/55" aria-label={`Step ${index + 1} of ${count}, ${CHAPTERS[chapter]}`}>
            {index + 1}/{count}
          </span>
        </span>
        <button
          onClick={onNext}
          className="press flex h-10 w-[108px] items-center justify-center gap-1 rounded-full bg-casino-red text-[14px] font-bold text-white shadow-[0_4px_14px_rgba(200,16,46,0.45)]"
        >
          {last ? 'Play now' : 'Next'}
          <Chevron />
        </button>
      </div>
      {bar && (
        <span className="absolute inset-x-0 bottom-0 h-[3px] bg-white/[0.08]" aria-hidden>
          <span key={bar.key} className="read-fill block h-full bg-gold-soft" style={{ animationDuration: `${bar.ms}ms` }} />
        </span>
      )}
    </div>
  );
}

/* ----------------------------------------------------------------- end card */

const ALWAYS = ['Pass line', 'Full odds', 'Place 6 and 8', 'Come with odds'];
const NEVER = ['Big 6 or 8', 'Hardways', 'The middle props', 'Place 4 or 10'];

/** The night in one card, over the felt: the result, then the bets to always and never make. */
function EndCard({ frame, onAgain }: { frame: DemoFrame; onAgain: () => void }) {
  const s = frame.state;
  const start = s.stats.bankIn;
  const net = s.bankroll - start;
  return (
    <div className="fade-in absolute inset-0 z-[700] flex items-center justify-center rounded-[90px] bg-black/40">
      <div className="pop-in flex w-[440px] flex-col gap-2.5 rounded-2xl bg-white px-4 pb-3.5 pt-3 shadow-[0_18px_40px_rgba(0,0,0,0.35)]">
        <div className="flex items-end justify-between">
          <div>
            <div className="text-[10.5px] font-bold uppercase leading-[14px] tracking-[0.08em] text-ink/45">{WATCH_NAME}’s night</div>
            <div className="wide tabular mt-0.5 text-[20px] font-black leading-6 text-ink">
              {fmt$(start)} <span className="text-ink/35">→</span> {fmt$(s.bankroll)}
            </div>
          </div>
          <div className="text-right text-[11.5px] font-semibold leading-[15px] text-ink/55">
            <div className={`wide tabular text-[15px] font-black ${net >= 0 ? 'text-felt' : 'text-casino-red'}`}>
              {net >= 0 ? '+' : '−'}
              {fmt$(Math.abs(net))}
            </div>
            {s.stats.rolls} rolls · {s.stats.mistakeCost === 0 ? 'no mistakes' : `${fmt$(s.stats.mistakeCost)} in mistakes`}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <List tone="always" items={ALWAYS} />
          <List tone="never" items={NEVER} />
        </div>
        <div className="flex gap-2">
          <button onClick={onAgain} className="press flex h-9 flex-1 items-center justify-center rounded-full bg-sheet text-[13px] font-bold text-ink">
            Watch again
          </button>
        </div>
      </div>
    </div>
  );
}

function List({ tone, items }: { tone: 'always' | 'never'; items: string[] }) {
  const always = tone === 'always';
  return (
    <div className="rounded-xl bg-sheet px-3 py-2">
      <span className={`wide inline-flex h-5 items-center rounded-full px-2 text-[9.5px] font-black tracking-[0.08em] text-white ${always ? 'bg-felt' : 'bg-casino-red'}`}>
        {always ? 'ALWAYS' : 'NEVER'}
      </span>
      <ul className="mt-1 flex flex-col gap-[1px]">
        {items.map((t) => (
          <li key={t} className="flex items-center gap-1.5 text-[12.5px] font-semibold leading-[17px] text-ink">
            <span className={`h-[5px] w-[5px] shrink-0 rounded-full ${always ? 'bg-felt' : 'bg-casino-red'}`} aria-hidden />
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}
