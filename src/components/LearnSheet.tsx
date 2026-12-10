import { useState, type ReactNode } from 'react';
import { TABLES } from '../engine/rules';
import type { TableId } from '../engine/types';
import { ChipFace } from './Chip';
import { DieFace } from './Icons';
import { TutorialBanner } from './TutorialBanner';
import { Sheet } from './Sheet';

type Tab = 'basics' | 'codes' | 'friends';

export function LearnSheet({ tableId, onClose, onWatch }: { tableId: TableId; onClose: () => void; onWatch?: () => void }) {
  const [tab, setTab] = useState<Tab>('codes');
  const tabs = (
    <div className="flex rounded-full bg-ink/[0.07] p-[3px]" role="tablist">
      {(
        [
          ['basics', 'Basics'],
          ['codes', 'Cheat codes'],
          ['friends', 'With friends'],
        ] as const
      ).map(([k, label]) => (
        <button
          key={k}
          role="tab"
          aria-selected={tab === k}
          onClick={() => setTab(k)}
          className={`press h-8 w-[108px] rounded-full text-[13px] font-bold ${tab === k ? 'bg-white text-ink shadow-sm' : 'text-ink/55'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
  return (
    <Sheet title="Learn the game" onClose={onClose} tall tabs={tabs}>
      {onWatch && <TutorialBanner onWatch={onWatch} className="mb-3" />}
      {tab === 'codes' && <CheatCodes field12={TABLES[tableId].field12} min={TABLES[tableId].min} />}
      {tab === 'basics' && <Basics />}
      {tab === 'friends' && <Friends />}
      <p className="mt-4 text-center text-[11.5px] text-ink/45">Rules can change. The felt and the sign at each table have the final word.</p>
    </Sheet>
  );
}

/* ------------------------------------------------------------- shared bits */

function Felt({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`relative flex h-[56px] items-center justify-center gap-2 overflow-hidden rounded-[10px] ${className}`}
      style={{ background: 'radial-gradient(ellipse 80% 120% at 50% 40%, #178553 0%, #0F6640 60%, #0A4D30 100%)', boxShadow: 'inset 0 0 0 1px rgba(232,193,90,0.55)' }}
      aria-hidden
    >
      {children}
    </div>
  );
}

function Tile({ pic, title, body, never = false }: { pic: ReactNode; title: string; body: string; never?: boolean }) {
  return (
    <div className="relative flex min-w-0 flex-1 flex-col gap-1.5 rounded-2xl bg-white p-1.5 pb-2.5">
      {pic}
      {never && (
        <span className="absolute right-2.5 top-2.5 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-casino-red shadow-[0_0_0_1.5px_#fff]" aria-label="Never">
          <svg width="8" height="8" viewBox="0 0 10 10" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
            <path d="M2 2l6 6M8 2L2 8" />
          </svg>
        </span>
      )}
      <div className="px-1.5">
        <div className="text-[13px] font-bold leading-4 text-ink">{title}</div>
        <div className="mt-0.5 text-[11.5px] leading-[15px] text-ink/60">{body}</div>
      </div>
    </div>
  );
}

const Gold = ({ children, size = 11 }: { children: ReactNode; size?: number }) => (
  <span className="wide font-black tracking-[0.16em] text-[#F5E6B8]" style={{ fontSize: size }}>
    {children}
  </span>
);
const Box = ({ children, red = false, w = 26 }: { children: ReactNode; red?: boolean; w?: number }) => (
  <span className={`wide flex h-[30px] items-center justify-center rounded-[4px] text-[13px] font-black shadow-[inset_0_0_0_1.2px_#E8C15A] ${red ? 'text-[#E8344A]' : 'text-[#F5E6B8]'}`} style={{ width: w }}>
    {children}
  </span>
);
const Puck = ({ on }: { on: boolean }) => (
  <span className={`flex h-[18px] w-[18px] items-center justify-center rounded-full ${on ? 'bg-ivory shadow-[inset_0_0_0_2px_#111]' : 'bg-ink shadow-[inset_0_0_0_1.5px_#FAF8F2]'}`}>
    <span className={`wide text-[6px] font-black ${on ? 'text-ink' : 'text-ivory'}`}>{on ? 'ON' : 'OFF'}</span>
  </span>
);

function Heading({ pill, tone, text }: { pill: string; tone: 'green' | 'red' | 'ink'; text: string }) {
  const bg = tone === 'green' ? 'bg-felt' : tone === 'red' ? 'bg-casino-red' : 'bg-ink';
  return (
    <div className="mb-1.5 flex items-center gap-2">
      <span className={`wide rounded-full px-2 py-[3px] text-[10px] font-black tracking-[0.08em] text-white ${bg}`}>{pill}</span>
      <span className="text-[12.5px] font-semibold text-ink/55">{text}</span>
    </div>
  );
}

/* ------------------------------------------------------------- cheat codes */

function CheatCodes({ field12, min }: { field12: 2 | 3; min: number }) {
  const six = Math.ceil(min / 6) * 6;
  return (
    <div className="flex gap-3">
      <div className="flex w-[206px] shrink-0 flex-col gap-2 rounded-2xl bg-white p-2">
        <div className="flex h-[108px] items-center justify-center gap-3 rounded-[12px]" style={{ background: 'radial-gradient(ellipse 80% 120% at 50% 40%, #178553 0%, #0F6640 60%, #0A4D30 100%)', boxShadow: 'inset 0 0 0 1px rgba(232,193,90,0.55)' }} aria-hidden>
          <div className="flex flex-col items-center gap-1">
            <span className="flex gap-1.5">
              <span className="-rotate-12">
                <DieFace n={3} size={26} />
              </span>
              <span className="rotate-12">
                <DieFace n={4} size={26} />
              </span>
            </span>
            <span className="text-[9px] font-bold text-white/70">3 + 4</span>
          </div>
          <span className="text-[22px] font-black text-white/80">=</span>
          <div className="flex flex-col items-start">
            <span className="wide text-[44px] font-black leading-[44px] text-gold-soft">7</span>
            <span className="text-[9.5px] font-bold text-white">6 ways · most</span>
          </div>
        </div>
        <div className="px-1.5 pb-1.5">
          <div className="wide text-[10px] font-black tracking-[0.12em] text-gold-ink">THE BIG SECRET</div>
          <div className="mt-1 text-[17px] font-black leading-[21px] text-ink">7 rolls more than any other number.</div>
          <div className="mt-1.5 text-[12px] leading-4 text-ink/60">6 of the 36 ways two dice land add up to 7. Dice don't remember, so never chase a loss.</div>
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <Heading pill="ALWAYS" tone="green" text="The bets the casino hates" />
        <div className="flex gap-2">
          <Tile
            pic={
              <Felt>
                <ChipFace denom={25} size={20} />
                <Gold size={12}>PASS LINE</Gold>
              </Felt>
            }
            title="Bet the pass line."
            body="Because the casino keeps only $1.41 of every $100."
          />
          <Tile
            pic={
              <Felt className="flex-col !gap-1">
                <span className="flex items-center gap-2">
                  <Gold size={9}>PASS LINE</Gold>
                  <ChipFace denom={25} size={16} />
                </span>
                <span className="flex items-center gap-2 border-t border-[#E8C15A]/60 pt-1">
                  <span className="text-[7px] font-bold tracking-[0.1em] text-[#F5E6B8]">ODDS</span>
                  <span className="wide text-[13px] font-black text-gold-soft">0%</span>
                  <ChipFace denom={100} size={16} />
                </span>
              </Felt>
            }
            title="Always take the odds."
            body="Because the casino keeps $0 on them. Up to 3× on 4/10, 4× on 5/9, 5× on 6/8."
          />
          <Tile
            pic={
              <Felt>
                <Box w={32}>SIX</Box>
                <Box>8</Box>
                <span className="wide text-[12px] font-black text-gold-soft">$6 → $7</span>
              </Felt>
            }
            title="Place the 6 and 8."
            body={`Bet in $6s: $${six} wins $${(six / 6) * 7}. If it's the point, take odds instead.`}
          />
        </div>
        <div className="mt-3">
          <Heading pill="NEVER" tone="red" text="The bets the casino loves" />
        </div>
        <div className="flex gap-2">
          <Tile
            never
            pic={
              <Felt>
                <Box red>6</Box>
                <Box red>8</Box>
              </Felt>
            }
            title="Big 6 or Big 8"
            body="Because Place 6 and 8 pay more on the same roll."
          />
          <Tile
            never
            pic={
              <Felt className="flex-col !gap-1">
                <span className="flex gap-1">
                  <DieFace n={5} size={11} fill="#fff" pip="#111" />
                  <DieFace n={2} size={11} fill="#fff" pip="#111" />
                </span>
                <span className="wide text-[8px] font-black tracking-[0.1em] text-[#E8344A]">ANY 7 · 4 TO 1</span>
              </Felt>
            }
            title="Middle bets"
            body="Because the casino keeps $9 to $17 of every $100."
          />
          <Tile
            never={field12 === 2}
            pic={
              <Felt className="flex-col !gap-0.5">
                <span className="wide text-[14px] font-black tracking-[0.2em] text-gold-soft">FIELD</span>
                <span className="text-[7.5px] font-bold text-[#F5E6B8]">12 pays only 2×</span>
              </Felt>
            }
            title="Field, if 12 pays 2×"
            body={field12 === 3 ? 'Your table pays 3× on 12: $2.78 per $100. OK, but twice the pass line.' : 'Because the casino keeps $5.56 of every $100, about 4× the pass line.'}
          />
          <Tile
            never
            pic={
              <Felt>
                <Box>4</Box>
                <Box w={30}>10</Box>
              </Felt>
            }
            title="Place the 4 or 10"
            body="Buy them instead: 2 to 1, less a 5% fee. Placing keeps $6.67 per $100."
          />
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ basics */

const NumBadge = ({ n, tone }: { n: string; tone: 'win' | 'lose' }) => (
  <span className={`wide flex h-[22px] min-w-[22px] items-center justify-center rounded-full px-1.5 text-[11px] font-black ${tone === 'win' ? 'bg-white text-felt' : 'bg-casino-red text-white'}`}>{n}</span>
);

function Basics() {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <Heading pill="ONE ROUND" tone="ink" text="How a hand of craps works" />
        <div className="flex gap-2">
          <Tile
            pic={
              <Felt>
                <Puck on={false} />
                <NumBadge n="7" tone="win" />
                <NumBadge n="11" tone="win" />
                <NumBadge n="2" tone="lose" />
                <NumBadge n="3" tone="lose" />
                <NumBadge n="12" tone="lose" />
              </Felt>
            }
            title="1. The come-out roll"
            body="The puck says OFF. 7 or 11 wins the pass line. 2, 3 or 12 loses it."
          />
          <Tile
            pic={
              <Felt>
                <span className="relative">
                  <Box w={44}>NINE</Box>
                  <span className="absolute -top-2 left-1/2 -translate-x-1/2">
                    <Puck on />
                  </span>
                </span>
              </Felt>
            }
            title="2. The point"
            body="Roll a 4, 5, 6, 8, 9 or 10 and it becomes the point. The puck flips ON."
          />
          <Tile
            pic={
              <Felt>
                <NumBadge n="9" tone="win" />
                <span className="text-[10px] font-bold text-white/70">before</span>
                <NumBadge n="7" tone="lose" />
              </Felt>
            }
            title="3. Make it or seven out"
            body="Roll the point again first and pass wins. A 7 first loses, and the dice move on."
          />
        </div>
      </div>
      <div>
        <Heading pill="MORE BETS" tone="green" text="Once the puck is ON" />
        <div className="flex gap-2">
          <Tile
            pic={
              <Felt className="flex-col !gap-1">
                <ChipFace denom={25} size={18} />
                <span className="text-[7.5px] font-bold tracking-[0.1em] text-[#F5E6B8]">ODDS BEHIND IT</span>
              </Felt>
            }
            title="Odds"
            body="Tap PASS LINE again, or the number a come bet moved to. They pay true odds."
          />
          <Tile
            pic={
              <Felt>
                <span className="wide text-[16px] font-black tracking-[0.2em] text-[#E8344A]">COME</span>
                <span className="text-[13px] text-white/80">→</span>
                <Box w={32}>SIX</Box>
              </Felt>
            }
            title="Come bets"
            body="A pass line for later. 7 or 11 wins it, 2, 3 or 12 loses it, any other number is its point. It stays up on the next come-out."
          />
          <Tile
            pic={
              <Felt>
                <Box>5</Box>
                <Box w={32}>SIX</Box>
                <Box>8</Box>
              </Felt>
            }
            title="Place bets"
            body="Pick a number. It wins every time it rolls, until a 7. Off on the come-out."
          />
        </div>
      </div>
      <div>
        <Heading pill="THIS TABLE" tone="ink" text="How to play here" />
        <div className="flex gap-2">
          <Tile pic={<Felt><ChipFace denom={25} size={26} /><span className="text-[18px] text-white/80">→</span><Gold size={11}>PASS LINE</Gold></Felt>} title="Tap to bet" body="Pick a chip in the rack, then tap a spot on the felt. Tap again to add." />
          <Tile pic={<Felt><span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-ink"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M6 11l6-6 6 6" /></svg></span></Felt>} title="Take bets down" body="Tap ↑ in the rack, then tap a bet. Undo takes back your last chip." />
          <Tile pic={<Felt><span className="rounded-full bg-casino-red px-3 py-1.5 text-[10px] font-black text-white">−$1.89</span></Felt>} title="The coach" body="Before the dice fly, it flags a bet that costs you money and offers the fix." />
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ with friends */

const Who = ({ name, color, shooter = false }: { name: string; color: string; shooter?: boolean }) => (
  <span className={`flex h-[18px] items-center gap-1 rounded-full px-1.5 text-[9px] font-bold ${shooter ? 'bg-casino-red text-white' : 'bg-white text-ink'}`}>
    {!shooter && <span className="h-[6px] w-[6px] rounded-full" style={{ background: color }} />}
    {name}
  </span>
);

function Friends() {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <Heading pill="THE TABLE" tone="ink" text="Everyone bets on the same roll" />
        <div className="flex gap-2">
          <Tile
            pic={
              <Felt className="flex-col !gap-1">
                <span className="flex items-center gap-1">
                  <Who name="Ludwig" color="#F59E0B" shooter />
                  <span className="text-[9px] text-white/70">→</span>
                  <Who name="You" color="#E8C15A" />
                  <span className="text-[9px] text-white/70">→</span>
                  <Who name="Justin" color="#E2558F" />
                </span>
                <span className="flex items-center gap-1">
                  <span className="text-[9px] text-white/70">→</span>
                  <Who name="Luna" color="#16A34A" />
                  <span className="text-[9px] text-white/70">→</span>
                  <Who name="Jesse" color="#1D4ED8" />
                </span>
              </Felt>
            }
            title="The dice go around"
            body="After a seven out, the dice pass to the next player clockwise."
          />
          <Tile
            pic={
              <Felt>
                <Who name="You · shooter" color="" shooter />
                <Gold size={10}>PASS LINE</Gold>
                <ChipFace denom={25} size={18} />
              </Felt>
            }
            title="Shooters bet the line"
            body="To roll, you need a pass or don't pass bet. Or tap Pass dice to skip your turn."
          />
          <Tile
            pic={
              <Felt>
                <Who name="Jesse" color="#1D4ED8" />
                <span className="wide text-[9px] font-black tracking-[0.12em] text-[#F5E6B8]">DON'T PASS</span>
              </Felt>
            }
            title="Some bet against you"
            body="Jesse bets the don't. On the come-out 2 or 3 wins, 12 ties and 7 or 11 loses. After that a 7 wins. Don't cheer it."
          />
        </div>
      </div>
      <div>
        <Heading pill="STYLES" tone="green" text="Watch how your friends play" />
        <div className="flex gap-2">
          <Tile pic={<Felt><Who name="Justin" color="#E2558F" /><Gold size={9}>PASS + ODDS</Gold></Felt>} title="Justin, the sharp" body="Pass line plus full odds. The casino keeps about 37¢ of every $100." />
          <Tile pic={<Felt><Who name="Ludwig" color="#F59E0B" /><Box w={30}>SIX</Box><Box>8</Box></Felt>} title="Ludwig, the regular" body="Pass line, then places the 6 and 8 in $6s." />
          <Tile pic={<Felt><Who name="Luna" color="#16A34A" /><Gold size={9}>FIELD · HARD 8</Gold></Felt>} title="Luna, the fun one" body="Pass line, then the field and the hard 8 once there's a point. Loud, and it costs a lot." />
        </div>
      </div>
      <div>
        <Heading pill="MANNERS" tone="ink" text="What real tables expect" />
        <div className="flex gap-2">
          <Tile pic={<Felt><span className="flex gap-1"><DieFace n={6} size={18} /><DieFace n={1} size={18} /></span><span className="text-[10px] font-bold text-white/80">one hand · far wall</span></Felt>} title="Throw it right" body="Shooters throw with one hand and hit the far wall of the table." />
          <Tile pic={<Felt><span className="rounded-full bg-ink px-2 py-1 text-[9px] font-bold text-white">Dice are out</span></Felt>} title="Hands off" body="Once the stickman sends the dice, keep your hands off the felt." />
          <Tile pic={<Felt><span className="rounded-full bg-white px-2 py-1 text-[9px] font-bold text-ink">“Six and eight, $30 each.”</span></Felt>} title="Call your bet" body="Line, come and field bets you set down yourself. For place bets, set chips in the come area and tell the dealer." />
        </div>
      </div>
    </div>
  );
}
