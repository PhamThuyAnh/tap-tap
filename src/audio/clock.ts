import { audioCtx, cancelScheduled } from './context';

/** onStep(i, when, skipped): step i sounds at audio time `when`; `skipped` steps were dropped right before it. */
export type StepHandler = (i: number, when: number, skipped: number) => void;

/* how far ahead sounds are scheduled: enough to ride out the main thread stalling (a window resize when a browser pane
   opens, a tab switch, a slow re-render on a slow machine) — Stop stays instant because it silences what is scheduled
   but not yet heard (cancelScheduled); much more while hidden, where browsers slow timers to about once a second */
const AHEAD = 0.5;
const AHEAD_HIDDEN = 1.6;
const TICK = 25;
/* a step this late (the main thread stalled for longer than the look-ahead) sounds at once if it is less than half a
   step late, else it is dropped: late steps played together would smear the beat; dropping them keeps the grid on time */
const LATE = 0.02;

/* Beat clock. Sounds are scheduled on the audio clock a little ahead of time, so tempo stays exact even when the tab is
   in the background. startClock(getStepSec, onStep) calls onStep(i, when, skipped) for every step i at audio time `when`
   (re-reading stepSec each step); the returned stop() ends it. */
export function startClock(getStepSec: () => number, onStep: StepHandler): () => void {
  const ctx = audioCtx();
  let stopped = false;
  let i = 0;
  let next = ctx ? ctx.currentTime + 0.14 : 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const doc = typeof document !== 'undefined' ? document : null;
  const ahead = (): number => (doc && doc.hidden ? AHEAD_HIDDEN : AHEAD);
  function pump(): void {
    if (stopped) return;
    if (!ctx) {
      onStep(i++, 0, 0);
      timer = setTimeout(pump, getStepSec() * 1000);
      return;
    }
    while (next < ctx.currentTime + ahead()) {
      let skipped = 0;
      let when = next;
      const behind = ctx.currentTime - next;
      if (behind > LATE) {
        const stepSec = getStepSec();
        if (behind < stepSec * 0.5) when = ctx.currentTime + 0.005;
        else {
          skipped = Math.ceil(behind / stepSec);
          i += skipped;
          next += skipped * stepSec;
          when = next;
        }
      }
      onStep(i, when, skipped);
      i++;
      next += getStepSec();
    }
    timer = setTimeout(pump, TICK);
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
    if (ctx) cancelScheduled(ctx.currentTime);
    if (doc) doc.removeEventListener('visibilitychange', vis);
  };
}
