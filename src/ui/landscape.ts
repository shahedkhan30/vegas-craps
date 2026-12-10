/**
 * The table is always horizontal. A phone held upright gets the whole app turned sideways
 * (.app-shell in index.css, same media query), so these helpers read pointers in the app's own directions.
 */
export const UPRIGHT_PHONE = '(orientation: portrait) and (max-width: 600px)';

const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(UPRIGHT_PHONE) : null;

/** True while the app is drawn turned 90° clockwise on an upright phone. */
export const turned = () => !!mq?.matches;

/** Where a screen point lands inside an element, as fractions of the element's own width and height. */
export function pointIn(el: Element, clientX: number, clientY: number): { fx: number; fy: number } {
  const r = el.getBoundingClientRect();
  if (turned()) return { fx: (clientY - r.top) / r.height, fy: (r.right - clientX) / r.width };
  return { fx: (clientX - r.left) / r.width, fy: (clientY - r.top) / r.height };
}

/** A pointer's position along the app's own downward direction, for drags. Only differences between two readings mean anything. */
export const downOf = (e: { clientX: number; clientY: number }) => (turned() ? -e.clientX : e.clientY);
