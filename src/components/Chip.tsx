/** Vegas chip colors (same as the blackjack trainer): $1 white, $5 red, $25 green, $100 black, $500 purple, $1,000 gold. */
export const CHIP_COLORS: Record<number, { fill: string; edge: string; text: string }> = {
  1000: { fill: '#D9921A', edge: '#FFF4D6', text: '#3B2300' },
  500: { fill: '#6B21A8', edge: '#F3E8FF', text: '#FFFFFF' },
  100: { fill: '#1B1B1B', edge: '#E9E4D6', text: '#FFFFFF' },
  25: { fill: '#15803D', edge: '#FFFFFF', text: '#FFFFFF' },
  5: { fill: '#C8102E', edge: '#FFFFFF', text: '#FFFFFF' },
  1: { fill: '#F4F1E8', edge: '#1D4ED8', text: '#111111' },
};
const DENOMS = [1000, 500, 100, 25, 5, 1];

export function chipLabel(n: number): string {
  if (n >= 1000) return `${Math.round(n / 100) / 10}K`;
  return `${n}`;
}

/** Largest chips first, the way a dealer cuts a stack. */
export function breakdown(amount: number): number[] {
  const out: number[] = [];
  let left = amount;
  for (const d of DENOMS) {
    while (left >= d && out.length < 24) {
      out.push(d);
      left -= d;
    }
  }
  return out;
}

export function ChipFace({ denom, size, label }: { denom: number; size: number; label?: string }) {
  const c = CHIP_COLORS[denom] ?? CHIP_COLORS[5];
  const text = label ?? chipLabel(denom);
  return (
    <span className="relative block" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden className="block">
        <circle cx="15" cy="15" r="14.5" fill={c.fill} />
        <circle cx="15" cy="15" r="11.8" fill="none" stroke={c.edge} strokeWidth="3.2" strokeDasharray="3.7 3.7" />
        <circle cx="15" cy="15" r="8.6" fill={c.fill} stroke={c.edge} strokeOpacity="0.55" />
      </svg>
      <span
        className="absolute inset-0 flex items-center justify-center font-black tabular"
        style={{ color: c.text, fontSize: size * (text.length > 3 ? 0.22 : text.length > 2 ? 0.26 : 0.3), lineHeight: 1 }}
      >
        {text}
      </span>
    </span>
  );
}

/** A bet on the felt: up to three chips stacked, the total printed on the top chip. */
export function ChipStack({ amount, size = 22, flagged = false }: { amount: number; size?: number; flagged?: boolean }) {
  const chips = breakdown(amount);
  const shown = chips.slice(0, 3);
  const lift = 2;
  const top = shown[shown.length - 1];
  return (
    <span className="relative block" style={{ width: size, height: size }}>
      {shown.map((d, i) => {
        const isTop = i === shown.length - 1;
        return (
          <span
            key={i}
            className={`absolute left-0 block rounded-full ${isTop && flagged ? 'flag-ring' : ''}`}
            style={{ top: -(i * lift), boxShadow: isTop && flagged ? undefined : i === 0 ? '0 2px 3px rgba(0,0,0,0.4)' : '0 1px 2px rgba(0,0,0,0.35)' }}
          >
            <ChipFace denom={d} size={size} label={isTop ? chipLabel(amount) : ''} />
          </span>
        );
      })}
      {top === undefined && null}
    </span>
  );
}
