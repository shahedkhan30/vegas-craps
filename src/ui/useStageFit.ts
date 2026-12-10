import { useCallback, useRef, useState } from 'react';

/**
 * Scale a fixed-size stage to fit its frame, centered. A callback ref, so a frame that mounts later
 * (switching between playing and watching) is measured the moment it appears, before paint.
 */
export function useStageFit(w: number, h: number) {
  const [fit, setFit] = useState({ scale: 1, x: 0, y: 0 });
  const ro = useRef<ResizeObserver | null>(null);
  const ref = useCallback(
    (el: HTMLDivElement | null) => {
      ro.current?.disconnect();
      ro.current = null;
      if (!el) return;
      const measure = () => {
        const cw = el.clientWidth;
        const ch = el.clientHeight;
        const scale = Math.max(0.3, Math.min(cw / w, ch / h, 1.7));
        setFit({ scale, x: (cw - w * scale) / 2, y: (ch - h * scale) / 2 });
      };
      measure();
      ro.current = new ResizeObserver(measure);
      ro.current.observe(el);
    },
    [w, h],
  );
  return { ref, fit };
}
