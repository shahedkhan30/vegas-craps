import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sound } from './audio/soundEngine';
import { Controls, TopBar, type SheetName } from './components/Hud';
import { IconRotate } from './components/Icons';
import { LearnSheet } from './components/LearnSheet';
import { CheatSheet, SettingsSheet, StatsSheet } from './components/Sheets';
import { Table, type RollShow, type TapLabel } from './components/Table';
import { betName, CHIPS, fmt$ } from './engine/rules';
import type { GameState, Zone } from './engine/types';
import { loadState } from './storage/persistence';
import { browserStorage, createGameStore, useGameState } from './ui/store';
import { useStageFit } from './ui/useStageFit';
import { WatchMode } from './watch/WatchMode';


/** Design canvas: header, table and controls at 1:1 (756 wide plus 12px each side). */
const STAGE_W = 780;
const STAGE_H = 380;
const THROW_MS = 760;
const SETTLE_MS = 1500;
const RESULT_MS = 2600;

const entropy = () => {
  try {
    return crypto.getRandomValues(new Uint32Array(1))[0];
  } catch {
    return Date.now();
  }
};
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const yours = (s: GameState) => s.bets.filter((b) => b.owner === 'you');

export default function App() {
  const boot = useMemo(() => {
    const storage = browserStorage();
    const { state, status } = loadState(storage, entropy());
    return { store: createGameStore(state, storage), status, persistent: storage !== null };
  }, []);
  const store = boot.store;
  const state = useGameState(store);
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [chip, setChip] = useState(() => (state.bankroll >= 25 ? 25 : 5));
  const [tool, setTool] = useState<'chip' | 'takeDown'>('chip');
  const [show, setShow] = useState<RollShow | null>(null);
  const [tapLabel, setTapLabel] = useState<TapLabel | null>(null);
  /** Roll id whose result card is still up after the dice settled. */
  const [recentId, setRecent] = useState<number | null>(null);
  const [bootToast] = useState(() =>
    boot.status === 'recovered' ? 'Your saved table could not be read, so a fresh one started.' : !boot.persistent ? 'Private mode: progress will not survive a reload.' : null,
  );
  const timers = useRef<number[]>([]);

  /* ---- audio ---- */
  useEffect(() => {
    sound.muted = !state.settings.sound;
  }, [state.settings.sound]);
  useEffect(() => {
    const unlock = () => sound.unlock();
    window.addEventListener('pointerdown', unlock, true);
    return () => window.removeEventListener('pointerdown', unlock, true);
  }, []);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  /* ---- stage scale ---- */
  const { ref: frame, fit } = useStageFit(STAGE_W, STAGE_H);

  /* ---- watch a game: its own screen at #watch, your table untouched underneath ---- */
  const [watching, setWatching] = useState(() => window.location.hash === '#watch');
  useEffect(() => {
    const sync = () => setWatching(window.location.hash === '#watch');
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  const watch = (on: boolean) => {
    setSheet(null);
    setWatching(on);
    const url = on ? '#watch' : window.location.pathname + window.location.search;
    window.history.replaceState(null, '', url);
  };

  /* ---- actions ---- */
  const later = (ms: number, f: () => void) => {
    timers.current.push(window.setTimeout(f, ms));
  };

  const onZone = useCallback(
    (zone: Zone, x: number, y: number) => {
      const before = store.getState();
      if (tool === 'takeDown') {
        store.dispatch({ type: 'TAKE_DOWN_ZONE', zone });
        if (yours(store.getState()).length < yours(before).length) sound.play('chip');
        return;
      }
      store.dispatch({ type: 'TAP_ZONE', zone, chip });
      const after = store.getState();
      const added = yours(after)
        .map((b) => ({ b, d: b.amount - (before.bets.find((x) => x.id === b.id)?.amount ?? 0) }))
        .filter((x) => x.d > 0);
      if (added.length === 0) return;
      sound.play('chip');
      const total = added.reduce((a, x) => a + x.d, 0);
      const text = added.length > 1 ? `+${fmt$(total)} ${zone === 'ce' ? 'C & E' : 'Horn'}` : `+${fmt$(total)} ${betName(added[0].b)}`;
      setTapLabel({ id: after.seq, x, y, text });
    },
    [store, tool, chip],
  );

  const roll = () => {
    if (show) return;
    const before = store.getState();
    // Dev only: window.__nextDice = [[4, 5], [3, 4]] pins the next rolls for flow captures.
    const forced = import.meta.env.DEV ? (window as unknown as { __nextDice?: [number, number][] }).__nextDice?.[0] : undefined;
    store.dispatch({ type: 'ROLL', seq: before.seq, confirm: !!before.coach?.blocking, dice: forced });
    const after = store.getState();
    setTapLabel(null);
    if (after.lastRoll && after.lastRoll.id !== before.lastRoll?.id) {
      if (forced) (window as unknown as { __nextDice: [number, number][] }).__nextDice.shift();
      const r = after.lastRoll;
      const rm = reducedMotion();
      setShow({ before, roll: r, phase: 'throw' });
      sound.play('flip');
      later(rm ? 150 : THROW_MS, () => {
        setShow((s) => (s && s.roll.id === r.id ? { ...s, phase: 'settle' } : s));
        if (r.youNet > 0) sound.play('win');
        else if (r.events.length) sound.play('card');
      });
      later((rm ? 150 : THROW_MS) + SETTLE_MS, () => {
        setShow((s) => (s && s.roll.id === r.id ? null : s));
        setRecent(r.id);
        later(RESULT_MS, () => setRecent((id) => (id === r.id ? null : id)));
        if (store.getState().coach) sound.play('warn');
      });
    } else if (after.coach?.blocking) sound.play('warn');
  };

  /* ---- dealer notices: shown in the talk card for a few seconds ---- */
  const [notice, setNotice] = useState<{ id: string; text: string } | null>(() => (bootToast ? { id: 'boot', text: bootToast } : null));
  const noticeId = state.notice?.id;
  useEffect(() => {
    if (noticeId === undefined || !state.notice) return;
    setNotice({ id: `n${noticeId}`, text: state.notice.text });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noticeId]);
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice((n) => (n?.id === notice.id ? null : n)), 3200);
    return () => clearTimeout(t);
  }, [notice]);

  // A new chip ends the result card early: the table has moved on.
  const recent = recentId !== null && recentId === state.lastRoll?.id && state.undo.length === 0;

  const flagged = useMemo(() => new Set(state.coach?.mistakes.map((m) => m.betId) ?? []), [state.coach]);
  const bankroll = show ? (show.phase === 'throw' ? show.before.bankroll : state.bankroll) : state.bankroll;

  return (
    <div className="app-shell">
      {watching && <WatchMode onExit={() => watch(false)} />}
      <div ref={frame} className="stage-frame" style={watching ? { display: 'none' } : undefined}>
        <div
          className="stage flex flex-col gap-2"
          style={{ left: 0, top: 0, width: STAGE_W, height: STAGE_H, padding: '10px 12px 14px', transform: `translate(${fit.x}px, ${fit.y}px) scale(${fit.scale})` }}
        >
          <TopBar state={show ? show.before : state} bankroll={bankroll} onSheet={setSheet} />
          <div className="relative">
            <Table state={state} show={show} flagged={flagged} tapLabel={tapLabel} onZone={onZone} disabled={!!show} />
          </div>
          <Controls
            state={state}
            show={show}
            notice={notice}
            recent={recent}
            chip={chip}
            tool={tool}
            onChip={(c) => {
              setChip(c);
              if (tool !== 'chip') setNotice(null);
              setTool('chip');
            }}
            onTool={() => {
              setNotice(null);
              setTool((t) => (t === 'takeDown' ? 'chip' : 'takeDown'));
            }}
            onUndo={() => store.dispatch({ type: 'UNDO' }) && sound.play('chip')}
            onRoll={roll}
            onFix={() => store.dispatch({ type: 'FIX_COACH' }) && sound.play('chip')}
            onDismiss={() => store.dispatch({ type: 'DISMISS_COACH' })}
            onBetLine={() => store.dispatch({ type: 'BET_LINE_MIN' }) && sound.play('chip')}
            onPass={() => store.dispatch({ type: 'PASS_DICE' })}
          />
        </div>
      </div>

      <div className="rotate-prompt absolute inset-0 z-50 flex-col items-center justify-center gap-4 bg-white px-10 text-center">
        <span className="text-felt">
          <IconRotate size={56} />
        </span>
        <div className="wide text-[22px] font-black text-ink">Turn your phone</div>
        <p className="max-w-[260px] text-[14px] text-ink/60">A craps table is long. Hold your phone sideways to see the whole layout.</p>
      </div>

      {sheet === 'learn' && <LearnSheet tableId={state.tableId} onClose={() => setSheet(null)} onWatch={() => watch(true)} />}
      {sheet === 'cheat' && <CheatSheet state={state} onClose={() => setSheet(null)} />}
      {sheet === 'stats' && <StatsSheet state={state} onClose={() => setSheet(null)} />}
      {sheet === 'settings' && (
        <SettingsSheet
          state={state}
          onClose={() => setSheet(null)}
          onSettings={(patch) => store.dispatch({ type: 'SETTINGS', patch })}
          onWatch={() => watch(true)}
          onTable={(id) => store.dispatch({ type: 'SET_TABLE', tableId: id })}
          onReset={() => {
            if (store.dispatch({ type: 'RESET_BANKROLL' }) && !CHIPS.includes(chip)) setChip(25);
          }}
        />
      )}
    </div>
  );
}
