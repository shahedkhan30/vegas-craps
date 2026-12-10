import { DieFace, IconPlay } from './Icons';

/** The way in to the tutorial: a felt picture, what it is, and a Watch button. Used in Settings and Learn the game. */
export function TutorialBanner({ onWatch, className = '' }: { onWatch: () => void; className?: string }) {
  return (
    <button onClick={onWatch} className={`press flex w-full items-center gap-3 rounded-2xl bg-white p-1.5 pr-3 text-left ${className}`}>
      <span
        className="flex h-[56px] w-[108px] shrink-0 items-center justify-center gap-2 rounded-[10px]"
        style={{ background: 'radial-gradient(ellipse 80% 120% at 50% 40%, #178553 0%, #0F6640 60%, #0A4D30 100%)', boxShadow: 'inset 0 0 0 1px rgba(232,193,90,0.55)' }}
        aria-hidden
      >
        <DieFace n={6} size={20} />
        <DieFace n={1} size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-bold leading-4 text-ink">Watch the tutorial</span>
        <span className="mt-0.5 block text-[11.5px] leading-[15px] text-ink/60">How craps works, then Shah plays a full game and explains every move. Tap Next and Back at your own pace.</span>
      </span>
      <span className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-ink pl-3 pr-3.5 text-[13px] font-bold text-white">
        <IconPlay size={14} />
        Watch
      </span>
    </button>
  );
}
