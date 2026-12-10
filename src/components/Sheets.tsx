import type { ReactNode } from 'react';
import { canResetBankroll, PLAYER_NAME, yourOnTable } from '../engine/gameReducer';
import { buyVig, fmt$, fmtCost, houseEdge, START_BANKROLL, TABLE_IDS, TABLES } from '../engine/rules';
import { FRIENDS, type BetKind, type GameState, type LeakId, type Settings, type TableId } from '../engine/types';
import { PLAYER_DOT } from '../ui/layout';
import { IconLock } from './Icons';
import { Segmented, Sheet, Toggle } from './Sheet';
import { TutorialBanner } from './TutorialBanner';

/* ------------------------------------------------------------- shared bits */

function Section({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`mb-4 ${className}`}>
      <h3 className="mb-1.5 px-1 text-[13px] font-bold text-ink/50">{title}</h3>
      {children}
    </section>
  );
}
/** iOS-style grouped list: one white card, rows split by hairlines. */
const Group = ({ children }: { children: ReactNode }) => <div className="overflow-hidden rounded-2xl bg-white">{children}</div>;
const Note = ({ children }: { children: ReactNode }) => <p className="mt-1.5 px-1 text-[12px] text-ink/55">{children}</p>;

/* -------------------------------------------------------------- cheat sheet */

type Verdict = 'Best' | 'Good' | 'OK' | 'Skip';
const VERDICT_STYLE: Record<Verdict, string> = {
  Best: 'bg-felt text-white',
  Good: 'bg-felt/15 text-felt',
  OK: 'bg-ink/[0.07] text-ink/70',
  Skip: 'bg-casino-red text-white',
};
function verdict(edge: number): Verdict {
  if (edge === 0) return 'Best';
  if (edge < 0.02) return 'Good';
  if (edge < 0.05) return 'OK';
  return 'Skip';
}

export function CheatSheet({ state, onClose }: { state: GameState; onClose: () => void }) {
  const t = TABLES[state.tableId];
  const e = (k: BetKind, n?: number, amt?: number) => houseEdge(k, n, t, amt);
  const left: [string, string, number][] = [
    ['Pass line / come', '1 to 1', e('pass')],
    ["Don't pass / come", '1 to 1', e('dontPass')],
    ['Odds on 4 or 10', '2 to 1', 0],
    ['Odds on 5 or 9', '3 to 2', 0],
    ['Odds on 6 or 8', '6 to 5', 0],
    ['Lay odds (don’t side)', '1:2 · 2:3 · 5:6', 0],
    ['Place 6 or 8', '7 to 6', e('place', 6)],
    ['Place 5 or 9', '7 to 5', e('place', 5)],
  ];
  const right: [string, string, number][] = [
    [`Buy 4 or 10 ($25)`, `2 to 1 less $${buyVig(25)} fee`, e('buy', 4, 25)],
    ['Place 4 or 10', '9 to 5', e('place', 4)],
    [`Field (12 pays ${t.field12}×)`, '1 to 1 · 2× on 2', e('field')],
    ['Big 6 or Big 8', '1 to 1', e('big', 6)],
    ['Hard 6 or 8', '9 to 1', e('hard', 6)],
    ['Hard 4 or 10', '7 to 1', e('hard', 4)],
    ['Any craps · 3 · 11', '7:1 · 15:1 · 15:1', e('anyCraps')],
    ['2 or 12', '30 to 1', e('two')],
    ['Any 7', '4 to 1', e('any7')],
  ];
  const Rows = ({ rows }: { rows: [string, string, number][] }) => (
    <Group>
      <div className="flex border-b border-ink/[0.06] px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.06em] text-ink/40">
        <span className="flex-1">Bet</span>
        <span className="w-[104px]">Pays</span>
        <span className="w-[74px] text-right">Keeps /$100</span>
        <span className="w-[52px]" />
      </div>
      {rows.map(([name, pays, edge]) => {
        const v = verdict(edge);
        return (
          <div key={name} className="flex min-h-[38px] items-center border-b border-ink/[0.06] px-3 last:border-b-0">
            <span className="flex-1 text-[13px] font-semibold text-ink">{name}</span>
            <span className="w-[104px] text-[12px] text-ink/65">{pays}</span>
            <span className="tabular w-[74px] text-right text-[13px] font-bold text-ink">{edge === 0 ? '$0' : `$${(edge * 100).toFixed(2)}`}</span>
            <span className="flex w-[52px] justify-end">
              <span className={`rounded-full px-1.5 py-[2px] text-[10px] font-bold ${VERDICT_STYLE[v]}`}>{v}</span>
            </span>
          </div>
        );
      })}
    </Group>
  );
  return (
    <Sheet title="Payouts" onClose={onClose} tall>
      <div className="flex gap-3">
        <div className="min-w-0 flex-1">
          <Rows rows={left} />
        </div>
        <div className="min-w-0 flex-1">
          <Rows rows={right} />
        </div>
      </div>
      <Note>
        Keeps /$100 is what the casino keeps, on average, from every $100 bet. Odds keep nothing. Casinos round payouts down, so bet clean amounts: place the 6 and 8 in $6s,
        odds on the 5 and 9 in $2s. The buy fee is taken only when you win. Some tables pay 30 for 1 on the 2 or 12, which keeps $16.67. {t.name}: {t.short}.
      </Note>
    </Sheet>
  );
}

/* ---------------------------------------------------------------- scorecard */

const LEAK_TEXT: Record<LeakId, { name: string; fix: string }> = {
  big68: { name: 'Big 6 or Big 8', fix: 'Place them for $7 per $6 instead.' },
  place410: { name: 'Placing the 4 or 10', fix: 'Buy them: 2 to 1 less a 5% fee beats 9 to 5.' },
  placePoint: { name: 'Placing your own point', fix: 'Take odds on it: the casino keeps $0.' },
  field: { name: 'Field when 12 pays 2×', fix: 'Skip it at this table.' },
  hardway: { name: 'Hardways', fix: 'Fun, but 9% to 11% goes to the house.' },
  prop: { name: 'Middle bets', fix: 'The casino keeps $11 to $17 per $100.' },
};
const STYLE: Record<string, string> = { justin: 'Pass + full odds', ludwig: 'Pass + Place 6 and 8', jesse: "Don't pass", luna: 'Pass, field, hard 8' };

export function StatsSheet({ state, onClose }: { state: GameState; onClose: () => void }) {
  const s = state.stats;
  const acc = s.decisions ? Math.round((s.good / s.decisions) * 100) : null;
  const worth = state.bankroll + yourOnTable(state);
  const net = worth - s.bankIn;
  const leaks = (Object.keys(s.leaks) as LeakId[]).filter((k) => s.leaks[k].count > 0).sort((a, b) => s.leaks[b].cost - s.leaks[a].cost);
  const Stat = ({ label, value, tone = 'ink' }: { label: string; value: string; tone?: 'ink' | 'red' | 'green' }) => (
    <div className="flex flex-1 flex-col rounded-2xl bg-white px-3 py-2.5">
      <span className="text-[11.5px] font-semibold text-ink/50">{label}</span>
      <span className={`wide tabular text-[20px] font-black leading-7 ${tone === 'red' ? 'text-casino-red' : tone === 'green' ? 'text-felt' : 'text-ink'}`}>{value}</span>
    </div>
  );
  return (
    <Sheet title="Scorecard" onClose={onClose} tall>
      <div className="mb-4 flex gap-2">
        <Stat label="Accuracy" value={acc === null ? '—' : `${acc}%`} />
        <Stat label="Mistakes cost you" value={s.mistakeCost ? `−${fmtCost(s.mistakeCost)}` : '$0'} tone={s.mistakeCost ? 'red' : 'ink'} />
        <Stat label="Up or down" value={`${net > 0 ? '+' : ''}${fmt$(net)}`} tone={net > 0 ? 'green' : net < 0 ? 'red' : 'ink'} />
        <Stat label="Rolls watched" value={`${s.rolls}`} />
      </div>
      <div className="flex gap-3">
        <Section title="Where the money leaks" className="min-w-0 flex-1">
          <Group>
            {leaks.length === 0 && <div className="px-4 py-3 text-[13px] text-ink/55">No leaks yet. {s.decisions ? 'Every bet so far was a smart one.' : 'Bet a few rolls and the coach will keep score.'}</div>}
            {leaks.map((k) => (
              <div key={k} className="flex min-h-[48px] items-center gap-3 border-b border-ink/[0.06] px-4 py-1.5 last:border-b-0">
                <span className="min-w-0 flex-1">
                  <span className="block text-[13.5px] font-semibold text-ink">
                    {LEAK_TEXT[k].name} <span className="font-normal text-ink/45">×{s.leaks[k].count}</span>
                  </span>
                  <span className="block text-[11.5px] text-ink/55">{LEAK_TEXT[k].fix}</span>
                </span>
                <span className="tabular text-[13.5px] font-bold text-casino-red">−{fmtCost(s.leaks[k].cost)}</span>
              </div>
            ))}
          </Group>
          <Note>Cost is what each bet loses on average versus the right bet, not what the dice did.</Note>
        </Section>
        <Section title="Your friends tonight" className="w-[300px] shrink-0">
          <Group>
            {FRIENDS.map((f) => {
              const v = state.friendsNet[f];
              return (
                <div key={f} className="flex min-h-[44px] items-center gap-2.5 border-b border-ink/[0.06] px-4 last:border-b-0">
                  <span className="h-2 w-2 rounded-full" style={{ background: PLAYER_DOT[f] }} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-semibold text-ink">{PLAYER_NAME[f]}</span>
                    <span className="block text-[11px] text-ink/50">{STYLE[f]}</span>
                  </span>
                  <span className={`tabular text-[13.5px] font-bold ${v > 0 ? 'text-felt' : v < 0 ? 'text-casino-red' : 'text-ink/50'}`}>
                    {v > 0 ? '+' : ''}
                    {fmt$(v)}
                  </span>
                </div>
              );
            })}
          </Group>
          <Note>
            Biggest win {fmt$(s.biggestWin)} · Longest roll as shooter {s.longestHand}
          </Note>
        </Section>
      </div>
    </Sheet>
  );
}

/* ----------------------------------------------------------------- settings */

interface SettingsProps {
  state: GameState;
  onClose: () => void;
  onSettings: (p: Partial<Settings>) => void;
  onTable: (id: TableId) => void;
  onReset: () => void;
  onWatch: () => void;
}

export function SettingsSheet({ state, onClose, onSettings, onTable, onReset, onWatch }: SettingsProps) {
  const s = state.settings;
  const busy = state.point !== null || yourOnTable(state) > 0;
  const resettable = canResetBankroll(state);
  return (
    <Sheet title="Settings" onClose={onClose} tall>
      <Section title="Tutorial">
        <TutorialBanner onWatch={onWatch} />
      </Section>
      <div className="flex gap-4">
        <div className="min-w-0 flex-1">
          <Section title="Table">
            <Group>
              {TABLE_IDS.map((id) => {
                const r = TABLES[id];
                const on = state.tableId === id;
                return (
                  <button
                    key={id}
                    disabled={busy && !on}
                    onClick={() => onTable(id)}
                    aria-pressed={on}
                    className="flex min-h-[54px] w-full items-center justify-between gap-3 border-b border-ink/[0.06] px-4 py-2 text-left last:border-b-0 disabled:opacity-40"
                  >
                    <span className="min-w-0">
                      <span className="block text-[15px] font-semibold text-ink">{r.name}</span>
                      <span className="block text-[12px] text-ink/50">{r.short}</span>
                    </span>
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${on ? 'bg-felt text-white' : 'border-2 border-ink/20'}`} aria-hidden>
                      {on && (
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M5 12l5 5 9-10" />
                        </svg>
                      )}
                    </span>
                  </button>
                );
              })}
            </Group>
            <Note>{busy ? 'Change tables between hands, with your chips off the felt.' : 'Rules can change. The felt and the sign at each table have the final word.'}</Note>
          </Section>
          <Section title="Coach">
            <Segmented
              value={s.coachTiming}
              onChange={(v) => onSettings({ coachTiming: v })}
              options={[
                { value: 'stop', label: 'Stop me first' },
                { value: 'after', label: 'Tell me after' },
              ]}
            />
            <Note>{s.coachTiming === 'stop' ? 'A costly bet waits for you before the dice fly: fix it or roll anyway.' : 'The dice fly. The coach shows what a bet cost once they land.'}</Note>
          </Section>
        </div>
        <div className="min-w-0 flex-1">
          <Section title="Table life">
            <Group>
              <Toggle label="Play with friends" sub={state.point !== null ? 'Finish the hand first' : 'Justin, Ludwig, Jesse and Luna bet and shoot'} checked={s.friends} disabled={state.point !== null} onChange={(v) => onSettings({ friends: v })} />
              <Toggle label="Sound" checked={s.sound} onChange={(v) => onSettings({ sound: v })} />
            </Group>
          </Section>
          <Section title="Bankroll">
            <button
              onClick={onReset}
              disabled={!resettable}
              className="press wide flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-felt text-[15px] font-black text-white disabled:bg-ink/[0.07] disabled:text-ink/40"
            >
              {!resettable && <IconLock />}
              Reset to {fmt$(START_BANKROLL)}
            </button>
            <p className={`mt-2 text-center text-[12px] ${resettable ? 'text-emerald-700' : 'text-ink/50'}`}>
              {resettable ? `Under the ${fmt$(TABLES[state.tableId].min)} minimum. Reset is unlocked.` : `Unlocks when you can't cover the ${fmt$(TABLES[state.tableId].min)} minimum.`}
            </p>
          </Section>
        </div>
      </div>
    </Sheet>
  );
}
