import { audioCtx } from './context';

export type StepHandler = (i: number, when: number) => void;

/* Beat clock. Sounds are scheduled on the audio clock a little ahead of time, so tempo stays exact even when the tab is
   in the background (where the browser slows timers to about once a second): while hidden we schedule ~1.6 s ahead.
   startClock(getStepSec, onStep) calls onStep(i, when) for every step i at audio time `when` (re-reading stepSec each
   step); the returned stop() ends it. */
export function startClock(getStepSec: () => number, onStep: StepHandler): () => void {
  const ctx = audioCtx();
  let stopped = false;
  let i = 0;
  let next = ctx ? ctx.currentTime + 0.14 : 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const doc = typeof document !== 'undefined' ? document : null;
  const ahead = (): number => (doc && doc.hidden ? 1.6 : 0.12);
  function pump(): void {
    if (stopped) return;
    if (!ctx) {
      onStep(i++, 0);
      timer = setTimeout(pump, getStepSec() * 1000);
      return;
    }
    while (next < ctx.currentTime + ahead()) {
      onStep(i, next);
      i++;
      next += getStepSec();
    }
    timer = setTimeout(pump, 25);
  }
  function vis(): void {
    if (!stopped) {
      clearTimeout(timer);
      pump();
    }
  }
  if (doc) doc.addEventListener('visibilitychange', vis);
  pump();
  return () => {
    stopped = true;
    clearTimeout(timer);
    if (doc) doc.removeEventListener('visibilitychange', vis);
  };
}
