import { PLAYER_NAME } from '../engine/gameReducer';
import { betName, CHIPS, fmt$, fmtCost, houseEdge, maxOdds, TABLES } from '../engine/rules';
import type { CoachCard, GameState, RollRecord } from '../engine/types';
import { ChipFace } from './Chip';
import type { ReactNode } from 'react';
import { DieFace, IconChart, IconClose, IconLearn, IconSliders, IconStats, IconTakeDown, IconUndo } from './Icons';
import type { RollShow } from './Table';

export type SheetName = 'learn' | 'stats' | 'cheat' | 'settings';

/* ------------------------------------------------------------------ top bar */

interface TopBarProps {
  state: GameState;
  bankroll: number;
  onSheet?: (s: SheetName) => void;
  /** Watch a game: the player you're watching, in place of "You". */
  youName?: string;
  /** Replaces the accuracy line next to the bankroll; null shows nothing there. */
  sub?: ReactNode;
  /** Replaces the sheet buttons on the right. */
  right?: ReactNode;
}

export function TopBar({ state, bankroll, onSheet, youName, sub, right }: TopBarProps) {
  const st = state.stats;
  const acc = st.decisions ? Math.round((st.good / st.decisions) * 100) : null;
  const dot = acc === null ? '#C4C4BE' : acc >= 80 ? '#16A34A' : acc >= 60 ? '#F59E0B' : '#C8102E';
  const on = state.point !== null;
  const who = state.shooter === 'you' ? (youName ? `${youName}’s roll` : 'Your roll') : `${PLAYER_NAME[state.shooter]}’s roll`;
  return (
    <div className="flex h-10 shrink-0 items-center justify-between pl-2 pr-1.5">
      <div className="flex w-[260px] shrink-0 items-baseline gap-2.5">
        <span className="wide tabular text-[22px] font-black leading-[26px] tracking-[-0.02em] text-ink" aria-label={`Bankroll ${fmt$(bankroll)}`}>
          {fmt$(bankroll)}
        </span>
        {sub}
        {sub === undefined && acc !== null && (
          <span className="flex items-center gap-[5px] text-[12px] font-extrabold leading-4" aria-label={`Accuracy ${acc} percent, mistakes cost ${fmtCost(st.mistakeCost)}`}>
            <span className="h-[7px] w-[7px] rounded-full" style={{ background: dot }} />
            <span className="tabular text-ink">{acc}%</span>
            {st.mistakeCost > 0 && <span className="tabular text-casino-red">−{fmtCost(st.mistakeCost).replace('.00', '')}</span>}
          </span>
        )}
      </div>
      <div className="flex h-[30px] items-center gap-2 rounded-full bg-sheet pl-1.5 pr-3" role="status">
        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${on ? 'bg-ivory shadow-[inset_0_0_0_2px_#111]' : 'bg-ink'}`} aria-hidden>
          <span className={`wide text-[6.5px] font-black leading-none ${on ? 'text-ink' : 'text-ivory'}`}>{on ? 'ON' : 'OFF'}</span>
        </span>
        <span className="whitespace-nowrap text-[13px] font-semibold leading-4 text-[#55554F]">
          <span className="font-bold text-ink">{on ? `Point ${state.point}` : 'Come-out'}</span> · {who}
        </span>
      </div>
      <div className="flex w-[260px] shrink-0 items-center justify-end">
        {right ?? (
          <>
            {(
          [
            ['learn', 'Learn the game', <IconLearn key="l" />],
            ['stats', 'Scorecard', <IconStats key="s" />],
            ['cheat', 'Payouts and house edge', <IconChart key="c" />],
            ['settings', 'Settings', <IconSliders key="g" />],
          ] as const
        ).map(([k, label, icon]) => (
          <button key={k} onClick={() => onSheet?.(k)} aria-label={label} className="press-icon flex h-10 w-11 items-center justify-center rounded-full text-ink active:bg-ink/[0.06]">
            {icon}
          </button>
        ))}
          </>
        )}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- controls */

interface ControlsProps {
  state: GameState;
  /** The dealer's last word (a snapped bet, a refused tap), shown for a few seconds. */
  notice: { id: string; text: string } | null;
  /** The last roll's result stays up for a few seconds after the dice settle, then the next tip shows. */
  recent: boolean;
  show: RollShow | null;
  chip: number;
  tool: 'chip' | 'takeDown';
  onChip: (c: number) => void;
  onTool: () => void;
  onUndo: () => void;
  onRoll: () => void;
  onFix: () => void;
  onDismiss: () => void;
  onBetLine: () => void;
  onPass: () => void;
}

export function Controls(p: ControlsProps) {
  const { state, show } = p;
  const busy = !!show;
  const blocking = !!state.coach?.blocking;
  const label = blocking ? 'ROLL ANYWAY' : state.shooter === 'you' ? 'ROLL DICE' : `${PLAYER_NAME[state.shooter].toUpperCase()} ROLLS`;
  return (
    <div className="flex h-[52px] shrink-0 items-center gap-2 pt-1">
      <div className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-white px-2.5 shadow-[inset_0_0_0_1px_#E2E2E2]" role="radiogroup" aria-label="Chip">
        {CHIPS.map((c) => {
          const sel = p.tool === 'chip' && p.chip === c;
          const short = c > state.bankroll;
          return (
            <button
              key={c}
              role="radio"
              aria-checked={sel}
              aria-label={`$${c} chip`}
              onClick={() => p.onChip(c)}
              className={`press-icon h-[30px] w-[30px] shrink-0 rounded-full ${short ? 'opacity-35' : ''}`}
              style={{ boxShadow: sel ? '0 0 0 2px #fff, 0 0 0 4px #E8C15A' : '0 1px 2px rgba(0,0,0,0.3)' }}
            >
              <ChipFace denom={c} size={30} />
            </button>
          );
        })}
        <span className="h-6 w-px bg-ink/10" aria-hidden />
        <button
          onClick={p.onTool}
          aria-pressed={p.tool === 'takeDown'}
          aria-label="Take a bet down"
          className={`press-icon flex h-[30px] w-[30px] items-center justify-center rounded-full ${p.tool === 'takeDown' ? 'bg-ink text-white shadow-[0_0_0_2px_#fff,0_0_0_4px_#E8C15A]' : 'bg-sheet text-ink'}`}
        >
          <IconTakeDown size={16} />
        </button>
      </div>
      <button
        onClick={p.onUndo}
        disabled={busy || state.undo.length === 0}
        aria-label="Undo last chip"
        className="press-icon flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-ink shadow-[inset_0_0_0_1px_#E2E2E2] disabled:text-dim"
      >
        <IconUndo />
      </button>
      <TalkSlot {...p} />
      <button
        onClick={p.onRoll}
        disabled={busy}
        className={`press wide flex h-12 w-[140px] shrink-0 items-center justify-center rounded-full text-white transition-[opacity,box-shadow] duration-200 bg-casino-red ${busy ? 'opacity-50 shadow-none' : 'shadow-[0_6px_16px_rgba(200,16,46,0.28)]'}`}
      >
        <span className={`whitespace-nowrap font-black leading-6 ${label.length >= 11 ? 'text-[12.5px] tracking-normal' : 'text-[14px] tracking-[0.02em]'}`}>{label}</span>
      </button>
    </div>
  );
}

/* ---------------------------------------------------------------- talk slot */

function Card({ stub, stubClass, children, action, id }: { stub: React.ReactNode; stubClass: string; children: React.ReactNode; action?: React.ReactNode; id: string }) {
  return (
    <div key={id} className="slide-up flex h-12 min-w-0 flex-1 overflow-hidden rounded-xl bg-white shadow-[0_0_0_1px_#E2E2E2,0_6px_16px_rgba(0,0,0,0.12)]" role="status" aria-live="polite">
      <div className={`flex w-16 shrink-0 items-center justify-center ${stubClass}`}>{stub}</div>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-[2px] px-2.5">{children}</div>
      {action && <div className="flex shrink-0 items-center pr-2">{action}</div>}
    </div>
  );
}

const Title = ({ children }: { children: React.ReactNode }) => <div className="wide truncate text-[12.5px] font-black leading-4 text-ink">{children}</div>;
const Line = ({ children }: { children: React.ReactNode }) => <div className="line-clamp-2 text-[11px] leading-[13px] text-ink/60">{children}</div>;

function CoachBody({ card }: { card: CoachCard }) {
  const m = card.mistakes[0];
  const more = card.mistakes.length - 1;
  return (
    <>
      <Title>{m.headline}</Title>
      <Line>{more > 0 ? `${m.reason} +${more} more.` : m.reason}</Line>
    </>
  );
}

/** The coach's stop card: what the bet costs you, why, and Fix it. The tutorial shows the same card. */
export function CoachNotice({ card, onFix }: { card: CoachCard; onFix: () => void }) {
  return (
    <Card
      id={`coach-${card.id}`}
      stubClass="bg-casino-red"
      stub={<span className="wide tabular text-[12px] font-black text-white">−{fmtCost(card.total)}</span>}
      action={
        <button onClick={onFix} className="press flex h-9 items-center rounded-full bg-ink px-3.5 text-[13px] font-bold text-white shadow-[0_0_0_2px_#fff,0_0_0_4px_#E8C15A]">
          Fix it
        </button>
      }
    >
      <CoachBody card={card} />
    </Card>
  );
}

function TalkSlot(p: ControlsProps) {
  const { state, show } = p;
  const c = state.coach;
  if (c?.blocking && !show) return <CoachNotice card={c} onFix={p.onFix} />;
  if (state.prompt === 'needLineBet' && !show) {
    const min = TABLES[state.tableId].min;
    return (
      <Card
        id="prompt"
        stubClass="bg-felt"
        stub={<ShooterStub />}
        action={
          <div className="flex gap-1.5">
            <button onClick={p.onPass} className="press flex h-8 items-center whitespace-nowrap rounded-full bg-sheet px-2.5 text-[12px] font-bold text-ink">
              Pass dice
            </button>
            <button onClick={p.onBetLine} className="press flex h-8 items-center whitespace-nowrap rounded-full bg-felt px-2.5 text-[12px] font-bold text-white">
              Bet ${min}
            </button>
          </div>
        }
      >
        <Title>You shoot</Title>
        <Line>Bet the line first.</Line>
      </Card>
    );
  }
  if (show) {
    if (show.phase === 'throw') return <Card id={`throw-${show.roll.id}`} stubClass="bg-felt" stub={<ShooterStub />}><Title>{show.roll.shooter === 'you' ? 'You roll…' : `${PLAYER_NAME[show.roll.shooter]} rolls…`}</Title><Line>Hands up while the dice are out.</Line></Card>;
    return <RollCard roll={show.roll} />;
  }
  if (p.notice) {
    return (
      <Card id={`notice-${p.notice.id}`} stubClass="bg-ink" stub={<span className="wide text-[9px] font-black tracking-[0.1em] text-gold-soft">DEALER</span>}>
        <Line>{p.notice.text}</Line>
      </Card>
    );
  }
  if (c && !c.blocking) {
    return (
      <Card
        id={`coach-${c.id}`}
        stubClass="bg-casino-red"
        stub={<span className="wide tabular text-[12px] font-black text-white">−{fmtCost(c.total)}</span>}
        action={
          <button onClick={p.onDismiss} aria-label="Dismiss" className="press-icon flex h-9 w-9 items-center justify-center rounded-full bg-sheet text-ink/70">
            <IconClose size={18} />
          </button>
        }
      >
        <CoachBody card={c} />
      </Card>
    );
  }
  if (p.tool === 'takeDown') {
    return (
      <Card id="tool" stubClass="bg-ink text-white" stub={<IconTakeDown size={20} />}>
        <Title>Take down</Title>
        <Line>Tap a bet to take it back. Pass bets stay up once the point is on.</Line>
      </Card>
    );
  }
  if (state.lastRoll && p.recent) return <RollCard roll={state.lastRoll} />;
  const tip = tipFor(state);
  return (
    <Card id={`tip-${tip.title}`} stubClass="bg-felt" stub={<span className="wide text-[10px] font-black tracking-[0.08em] text-gold-soft">TIP</span>}>
      <Title>{tip.title}</Title>
      <Line>{tip.line}</Line>
    </Card>
  );
}

const ShooterStub = () => (
  <span className="flex gap-[3px]">
    <DieFace n={5} size={15} />
    <DieFace n={2} size={15} />
  </span>
);

function RollCard({ roll }: { roll: RollRecord }) {
  const bad = roll.sevenOut || (roll.pointBefore === null && (roll.total === 2 || roll.total === 3 || roll.total === 12));
  return (
    <Card id={`roll-${roll.id}`} stubClass={bad ? 'bg-ink' : 'bg-felt'} stub={<span className="wide tabular text-[22px] font-black text-white">{roll.total}</span>}>
      <Title>{roll.call}</Title>
      <Line>{roll.detail}</Line>
    </Card>
  );
}

/** Table talk: the next good move, in a sentence. */
export function tipFor(s: GameState): { title: string; line: string } {
  const mine = s.bets.filter((b) => b.owner === 'you');
  const pass = mine.find((b) => b.kind === 'pass');
  const dp = mine.find((b) => b.kind === 'dontPass');
  const t = TABLES[s.tableId];
  if (s.point === null) {
    if (!pass && !dp) return { title: 'Bet the pass line', line: 'Tap PASS LINE. The casino keeps just $1.41 of every $100.' };
    if (pass) return { title: 'Come-out roll', line: '7 or 11 wins now. 2, 3 or 12 loses. Any other number is the point.' };
    return { title: 'Betting the don’t', line: '2 or 3 wins now, 12 is a tie, 7 or 11 loses.' };
  }
  const p = s.point;
  if (pass) {
    const odds = mine.find((b) => b.kind === 'passOdds');
    const max = maxOdds('passOdds', p, pass.amount);
    if (!odds) return { title: `Add odds on the ${p}`, line: `Tap PASS LINE again. Up to ${fmt$(max)} of odds, and the casino keeps $0 on them.` };
    if (odds.amount < max) return { title: `More odds on the ${p}`, line: `You have ${fmt$(odds.amount)} of ${fmt$(max)}. Odds are the only free bet in the casino.` };
    // A come bet that moved to the 6 or 8 already covers it.
    const covers = (n: number) => p === n || mine.some((b) => (b.kind === 'place' || b.kind === 'comeOn') && b.num === n);
    const six = covers(6);
    const eight = covers(8);
    if (!six || !eight) return { title: `Place the ${!six ? 6 : 8}`, line: `Bet in $6s. $${Math.ceil(t.min / 6) * 6} wins $${Math.floor((Math.ceil(t.min / 6) * 6 * 7) / 6)}. Off on the come-out.` };
    return { title: 'Your bets are set', line: `Roll. ${p} wins your line bet, 7 loses it.` };
  }
  if (dp) {
    if (!mine.some((b) => b.kind === 'dontPassOdds')) return { title: `Lay odds on the ${p}`, line: `Tap DON’T PASS again. A 7 pays them at true odds, and the casino keeps $0.` };
    return { title: `${p} or 7`, line: `A 7 wins your don’t pass. The ${p} loses it.` };
  }
  return { title: 'Bet come', line: `It works like a new pass line. The casino keeps $${(houseEdge('come', undefined, t) * 100).toFixed(2)} of every $100.` };
}

export const describeBet = betName;
