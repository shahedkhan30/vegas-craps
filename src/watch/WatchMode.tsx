import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { sound } from '../audio/soundEngine';
import { TopBar } from '../components/Hud';
import { DieFace, IconPause, IconPlay } from '../components/Icons';
import { Table, type RollShow, type TapLabel } from '../components/Table';
import { PLAYER_NAME } from '../engine/gameReducer';
import { betName, fmt$ } from '../engine/rules';
import type { Bet, PlayerId } from '../engine/types';
import { puckSpot, spotFor } from '../ui/layout';
import { useStageFit } from '../ui/useStageFit';
import { buildDemo, CHAPTERS, dwellMs, WATCH_NAME, type Area, type DemoFrame } from './demo';

/** Same table and header as playing, with a taller talk card for the why and the Back / Next buttons. */
const STAGE_W = 780;
const STAGE_H = 412;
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
        className="stage flex flex-col gap-2"
        style={{ left: 0, top: 0, width: STAGE_W, height: STAGE_H, padding: '10px 12px 14px', transform: `translate(${fit.x}px, ${fit.y}px) scale(${fit.scale})` }}
      >
        <TopBar
          state={show ? show.before : state}
          bankroll={bankroll}
          youName={WATCH_NAME}
          sub={
            <span className="flex items-center gap-[5px] whitespace-nowrap text-[12px] font-bold leading-4 text-ink/50">
              <span className="h-[7px] w-[7px] rounded-full bg-casino-red" aria-hidden />
              Tutorial
            </span>
          }
          right={right}
        />
        <div className="relative">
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
          {last && !show && <EndCard frame={f} onAgain={again} onPlay={onExit} />}
        </div>
        <Narration
          frame={f}
          show={show}
          count={frames.length}
          chapterStarts={firstOf}
          onChapter={(c) => go(firstOf[c], true)}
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
  onChapter: (c: number) => void;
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

const Chevron = ({ left = false }: { left?: boolean }) => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={left ? 'M7.5 2.5 4 6l3.5 3.5' : 'M4.5 2.5 8 6l-3.5 3.5'} />
  </svg>
);

function Narration({ frame, show, count, chapterStarts, onChapter, bar, first, last, onBack, onNext }: NarrationProps) {
  const { step, index } = frame;
  const throwing = show?.phase === 'throw';
  const title = throwing ? `${nameOf(show.roll.shooter)} rolls…` : step.title;
  const why = throwing ? rooting(show) : step.why;
  const chapter = step.chapter;

  return (
    <div className="relative flex h-[84px] shrink-0 overflow-hidden rounded-2xl bg-white shadow-[0_0_0_1px_#E2E2E2,0_6px_16px_rgba(0,0,0,0.1)]" role="status" aria-live="polite">
      <Stub frame={frame} throwing={!!throwing} />
      {/* Top-aligned, so the chapter line and title hold still whether the why takes one line or two. */}
      <div className="flex min-w-0 flex-1 flex-col pl-4 pr-3 pt-[11px]">
        <div className="flex items-center justify-between gap-3">
          <span className="truncate text-[10.5px] font-bold uppercase leading-[14px] tracking-[0.08em] text-ink/45">
            {chapter + 1} · {CHAPTERS[chapter]}
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <span className="flex items-center gap-[3px]" role="group" aria-label="Chapters">
              {CHAPTERS.map((name, c) => {
                const start = chapterStarts[c];
                const end = c + 1 < chapterStarts.length ? chapterStarts[c + 1] : count;
                const fill = c < chapter ? 1 : c > chapter ? 0 : (index - start + 1) / (end - start);
                return (
                  <button key={name} onClick={() => onChapter(c)} aria-label={`Chapter ${c + 1}: ${name}`} className="flex h-4 w-[22px] items-center">
                    <span className="relative block h-[4px] w-full overflow-hidden rounded-full bg-ink/10">
                      <span className="absolute inset-y-0 left-0 rounded-full bg-felt transition-[width] duration-300" style={{ width: `${fill * 100}%` }} />
                    </span>
                  </button>
                );
              })}
            </span>
            <span className="tabular w-[36px] text-right text-[10.5px] font-bold leading-[14px] text-ink/45">
              {index + 1}/{count}
            </span>
          </span>
        </div>
        <div key={`t-${index}-${throwing ? 'r' : 'w'}`} className="fade-in">
          <div className="wide mt-[3px] truncate text-[15px] font-black leading-[19px] text-ink">{title}</div>
          <div className="why mt-[2px] line-clamp-2 text-[12.5px] leading-[16px] text-ink/65">{why}</div>
        </div>
      </div>
      <div className="flex w-[112px] shrink-0 flex-col items-stretch justify-center gap-1 pr-3">
        <button
          onClick={onNext}
          className="press flex h-10 items-center justify-center gap-1 rounded-full bg-casino-red text-[14px] font-bold text-white shadow-[0_4px_12px_rgba(200,16,46,0.25)]"
        >
          {last ? 'Play now' : 'Next'}
          <Chevron />
        </button>
        <button onClick={onBack} disabled={first} className="press flex h-7 items-center justify-center gap-1 rounded-full text-[12.5px] font-bold text-ink/60 active:bg-ink/[0.05] disabled:text-dim">
          <Chevron left />
          Back
        </button>
      </div>
      {bar && (
        <span className="absolute inset-x-0 bottom-0 h-[3px] bg-ink/[0.04]" aria-hidden>
          <span key={bar.key} className="read-fill block h-full bg-gold-soft" style={{ animationDuration: `${bar.ms}ms` }} />
        </span>
      )}
    </div>
  );
}

function Stub({ frame, throwing }: { frame: DemoFrame; throwing: boolean }) {
  const { step, roll, state, before } = frame;
  let cls = 'bg-felt';
  let body: ReactNode;
  if (throwing && roll) {
    body = (
      <span className="flex gap-[3px]">
        <DieFace n={5} size={17} />
        <DieFace n={2} size={17} />
      </span>
    );
  } else if (step.kind === 'roll' && roll) {
    const bad = roll.sevenOut || (roll.pointBefore === null && (roll.total === 2 || roll.total === 3 || roll.total === 12));
    cls = bad ? 'bg-ink' : 'bg-felt';
    body = <span className="wide tabular text-[28px] font-black leading-none text-white">{roll.total}</span>;
  } else if (step.kind === 'bet') {
    const total = added(frame).reduce((a, c) => a + c.delta, 0);
    body = <Word big>+{fmt$(total)}</Word>;
  } else if (step.kind === 'trap') {
    cls = 'bg-casino-red';
    body = <Word>TRAP</Word>;
  } else if (step.kind === 'fix') {
    body = <Word>FIXED</Word>;
  } else if (step.kind === 'recap') {
    const net = state.bankroll - before.stats.bankIn;
    body = (
      <Word big>
        {net >= 0 ? '+' : '−'}
        {fmt$(Math.abs(net))}
      </Word>
    );
  } else {
    cls = 'bg-ink';
    body = <Word>{step.kind === 'intro' ? 'START' : step.chapter === 0 ? 'BASICS' : 'WHY'}</Word>;
  }
  return <div className={`flex w-[76px] shrink-0 items-center justify-center ${cls}`}>{body}</div>;
}

const Word = ({ children, big = false }: { children: ReactNode; big?: boolean }) => (
  <span className={`wide tabular whitespace-nowrap font-black text-gold-soft ${big ? 'text-[14px] tracking-[-0.01em]' : 'text-[11px] tracking-[0.1em]'}`}>{children}</span>
);

/* ----------------------------------------------------------------- end card */

const ALWAYS = ['Pass line', 'Full odds', 'Place 6 and 8', 'Come with odds'];
const NEVER = ['Big 6 or 8', 'Hardways', 'The middle props', 'Place 4 or 10'];

/** The night in one card, over the felt: the result, then the bets to always and never make. */
function EndCard({ frame, onAgain, onPlay }: { frame: DemoFrame; onAgain: () => void; onPlay: () => void }) {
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
          <button onClick={onPlay} className="press flex h-9 flex-1 items-center justify-center rounded-full bg-casino-red text-[13px] font-bold text-white shadow-[0_6px_16px_rgba(200,16,46,0.28)]">
            Play yourself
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
