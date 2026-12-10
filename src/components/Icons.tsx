const base = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export const IconClose = ({ size = 22 }: { size?: number }) => (
  <svg {...base} width={size} height={size} aria-hidden>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const IconLock = () => (
  <svg {...base} width={16} height={16} aria-hidden>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 018 0v4" />
  </svg>
);

/* Header set from the Paper design: 20px on a 22 grid. */
const hdr = { viewBox: '0 0 22 22', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

/** Learn the game: an open book. */
export const IconLearn = ({ size = 20 }: { size?: number }) => (
  <svg {...hdr} width={size} height={size} aria-hidden>
    <path d="M3 5.5c2.6-1 5.4-1 8 .8 2.6-1.8 5.4-1.8 8-.8v12c-2.6-1-5.4-1-8 .8-2.6-1.8-5.4-1.8-8-.8z" />
    <path d="M11 6.3v12" />
  </svg>
);

/** Scorecard: three bars. */
export const IconStats = ({ size = 20 }: { size?: number }) => (
  <svg {...hdr} width={size} height={size} strokeWidth={2} aria-hidden>
    <path d="M5 18v-6M11 18V4M17 18v-9" />
  </svg>
);

/** Cheat sheet: the payout chart. */
export const IconChart = ({ size = 20 }: { size?: number }) => (
  <svg {...hdr} width={size} height={size} aria-hidden>
    <rect x="3.5" y="3.5" width="15" height="15" rx="3" />
    <path d="M3.5 9h15M9 9v9.5" />
  </svg>
);

/** Settings: two sliders. */
export const IconSliders = ({ size = 20 }: { size?: number }) => (
  <svg {...hdr} width={size} height={size} aria-hidden>
    <path d="M3 7h16M3 15h16" />
    <circle cx="14" cy="7" r="2.3" fill="#fff" />
    <circle cx="8" cy="15" r="2.3" fill="#fff" />
  </svg>
);

export const IconUndo = ({ size = 18 }: { size?: number }) => (
  <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M5.5 3.5 2.5 6.5l3 3" />
    <path d="M2.5 6.5h7a4 4 0 0 1 0 8H7" />
  </svg>
);

/** Take down: an arrow lifting a chip off the felt. */
export const IconTakeDown = ({ size = 18 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </svg>
);

export const IconRotate = ({ size = 44 }: { size?: number }) => (
  <svg viewBox="0 0 48 48" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="14" y="6" width="20" height="36" rx="4" />
    <path d="M38 30a14 14 0 0 1-8 10M30 40l1 -5M30 40l5 1" />
  </svg>
);

/** One die face, for labels and tags. */
export function DieFace({ n, size = 12, fill = '#C8102E', pip = '#FFFFFF' }: { n: number; size?: number; fill?: string; pip?: string }) {
  const P: Record<number, [number, number][]> = {
    1: [[19, 19]],
    2: [[10.5, 10.5], [27.5, 27.5]],
    3: [[10.5, 10.5], [19, 19], [27.5, 27.5]],
    4: [[10.5, 10.5], [27.5, 10.5], [10.5, 27.5], [27.5, 27.5]],
    5: [[10.5, 10.5], [27.5, 10.5], [19, 19], [10.5, 27.5], [27.5, 27.5]],
    6: [[10.5, 9], [27.5, 9], [10.5, 19], [27.5, 19], [10.5, 29], [27.5, 29]],
  };
  return (
    <svg viewBox="0 0 38 38" width={size} height={size} aria-hidden className="block">
      <rect x="1" y="1" width="36" height="36" rx="8" fill={fill} />
      {(P[n] ?? P[1]).map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r="3.6" fill={pip} />
      ))}
    </svg>
  );
}

export const IconPlay = ({ size = 18 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden>
    <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.6-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor" />
  </svg>
);

export const IconPause = ({ size = 18 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden>
    <rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
    <rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
  </svg>
);

