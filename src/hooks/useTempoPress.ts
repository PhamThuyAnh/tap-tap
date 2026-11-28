import { useEffect, useRef, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent } from 'react';

interface Hold {
  d: number;
  fired: boolean;
  t: ReturnType<typeof setTimeout> | null;
  t2: ReturnType<typeof setTimeout> | null;
  i: ReturnType<typeof setInterval> | null;
  off: (() => void) | null;
}
const fresh = (): Hold => ({ d: 0, fired: false, t: null, t2: null, i: null, off: null });

export const HOLD_WAIT = 500;
export const REPEAT_WAIT = 500;
export const HOLD_EVERY = 200;

export interface PressProps {
  onPointerDown: (e: RPointerEvent<HTMLElement>) => void;
  onPointerUp: () => void;
  onPointerLeave: () => void;
  onClick: (e: RMouseEvent<HTMLElement>) => void;
}

export interface TempoPress {
  /** Pointer/click handlers for a − (d = -1) or + (d = 1) button. */
  props: (d: number) => PressProps;
  /** Start a hold from the keyboard (↑ ↓). */
  start: (d: number) => void;
  /** Release a keyboard hold: a short press bumps by ±1. */
  release: () => void;
  clear: () => void;
  /** Direction currently held, 0 when idle. */
  current: () => number;
}

/* Press behaviour for − / + tempo buttons: tap (released within 0.5s) → ±1 on release; hold 0.5s → ±10 once;
   keep holding 0.5s more → ±10 every 0.2s until released. Moving off the button cancels. bump(n) applies a change.
   The same hold also drives the ↑ ↓ keys. */
export function useTempoPress(bump: (n: number) => void): TempoPress {
  const H = useRef<Hold>(fresh());
  const bumpRef = useRef(bump);
  bumpRef.current = bump;
  function clear(): void {
    const s = H.current;
    if (s.t) clearTimeout(s.t);
    if (s.t2) clearTimeout(s.t2);
    if (s.i) clearInterval(s.i);
    if (s.off) s.off();
    H.current = fresh();
  }
  function release(): void {
    const s = H.current;
    if (s.d && !s.fired) bumpRef.current(s.d);
    clear();
  }
  function start(d: number): void {
    clear();
    const s = H.current;
    s.d = d;
    s.t = setTimeout(() => {
      s.fired = true;
      bumpRef.current(10 * d);
      s.t2 = setTimeout(() => {
        s.i = setInterval(() => bumpRef.current(10 * d), HOLD_EVERY);
      }, REPEAT_WAIT);
    }, HOLD_WAIT);
    const cancel = (): void => clear();
    window.addEventListener('pointerup', cancel);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('blur', cancel);
    s.off = () => {
      window.removeEventListener('pointerup', cancel);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('blur', cancel);
    };
  }
  useEffect(() => clear, []);
  const props = (d: number): PressProps => ({
    onPointerDown: (e) => {
      if (e.button != null && e.button !== 0) return;
      e.preventDefault();
      start(d);
    },
    onPointerUp: () => {
      if (H.current.d === d) release();
    },
    onPointerLeave: () => {
      if (H.current.d === d) clear();
    },
    onClick: (e) => {
      if (e.detail === 0) bumpRef.current(d);
    },
  });
  return { props, start, release, clear, current: () => H.current.d };
}
