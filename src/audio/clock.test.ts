import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startClock } from './clock';
import { AUDIO, track } from './context';

/* a deterministic audio clock driven by fake timers */
class Ctx {
  state = 'running';
  private t = 0;
  get currentTime(): number {
    return this.t;
  }
  advance(ms: number): void {
    this.t += ms / 1000;
  }
  resume(): Promise<void> {
    return Promise.resolve();
  }
}

/* `when` lies on the step grid that started at 0.14 s */
function onGrid(when: number, step: number): void {
  const f = (when - 0.14) / step;
  expect(Math.abs(f - Math.round(f))).toBeLessThan(1e-6);
}

describe('startClock', () => {
  let ctx: Ctx;
  beforeEach(() => {
    vi.useFakeTimers();
    ctx = new Ctx();
    AUDIO.ctx = ctx as unknown as AudioContext;
  });
  afterEach(() => {
    vi.useRealTimers();
    AUDIO.ctx = null;
  });

  function tick(ms: number): void {
    for (let i = 0; i < ms; i += 25) {
      ctx.advance(25);
      vi.advanceTimersByTime(25);
    }
  }

  it('schedules steps at exact audio times, a little ahead of now', () => {
    const steps: Array<[number, number]> = [];
    const stop = startClock(
      () => 0.5,
      (i, when) => steps.push([i, when]),
    );
    tick(1500);
    stop();
    expect(steps.length).toBeGreaterThanOrEqual(3);
    expect(steps[0]).toEqual([0, 0.14]);
    expect(steps[1]![1]).toBeCloseTo(0.64, 6);
    expect(steps[2]![1]).toBeCloseTo(1.14, 6);
  });

  it('re-reads the step length each step (tempo changes apply on the next step)', () => {
    let step = 0.5;
    const whens: number[] = [];
    const stop = startClock(
      () => step,
      (_i, when) => {
        whens.push(when);
        if (whens.length === 2) step = 0.25;
      },
    );
    tick(1500);
    stop();
    expect(whens[1]! - whens[0]!).toBeCloseTo(0.5, 6);
    expect(whens[2]! - whens[1]!).toBeCloseTo(0.25, 6); // the new length applies to the very next step
    expect(whens[3]! - whens[2]!).toBeCloseTo(0.25, 6);
  });

  it('schedules further ahead while the tab is hidden, so timing survives throttled timers', () => {
    const whens: number[] = [];
    const stop = startClock(
      () => 0.1,
      (_i, when) => whens.push(when),
    );
    tick(100);
    const visibleAhead = whens[whens.length - 1]! - ctx.currentTime;
    expect(visibleAhead).toBeLessThan(0.7);
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    const hiddenAhead = whens[whens.length - 1]! - ctx.currentTime;
    expect(hiddenAhead).toBeGreaterThan(1.4);
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    stop();
  });

  it('drops the steps missed during a main-thread stall instead of playing them all at once', () => {
    const steps: Array<[number, number, number, number]> = [];
    const stop = startClock(
      () => 0.1,
      (i, when, skipped) => steps.push([i, when, skipped, when - ctx.currentTime]),
    );
    tick(300);
    /* the thread stalls for 700 ms: the audio clock runs on, no timer fires */
    ctx.advance(1500);
    vi.advanceTimersByTime(1500);
    tick(100);
    stop();
    /* nothing was scheduled in the past (that would sound immediately, on top of its neighbours) */
    expect(steps.filter(([, , , lead]) => lead < -0.02).length).toBe(0);
    const jump = steps.find(([, , skipped]) => skipped > 0)!;
    expect(jump).toBeDefined();
    expect(jump[2]).toBeGreaterThanOrEqual(5);
    /* the step index keeps counting through the gap, and the grid stays aligned to the original steps */
    const at = steps.indexOf(jump);
    expect(jump[0]).toBe(steps[at - 1]![0] + jump[2] + 1);
    onGrid(jump[1], 0.1);
    for (let k = at; k < steps.length - 1; k++) expect(steps[k + 1]![1] - steps[k]![1]).toBeCloseTo(0.1, 6);
  });

  it('plays a slightly late step at once and keeps the following steps on the grid', () => {
    const steps: Array<[number, number]> = [];
    const stop = startClock(
      () => 0.2,
      (_i, when, skipped) => steps.push([when, skipped]),
    );
    tick(300);
    const n = steps.length;
    /* the next step is due at 0.94 s; the thread stalls until 0.99 s, so it is 50 ms (a quarter step) late */
    ctx.advance(690);
    vi.advanceTimersByTime(690);
    tick(50);
    stop();
    const first = steps[n]!;
    expect(first[1]).toBe(0);
    expect(first[0]).toBeCloseTo(ctx.currentTime - 0.05 + 0.005, 2);
    onGrid(steps[n + 1]![0], 0.2);
  });

  it('stop silences the sounds scheduled ahead but not what is already sounding', () => {
    const stop = startClock(
      () => 0.1,
      () => {},
    );
    tick(100);
    const mk = (): { stop: ReturnType<typeof vi.fn> } => ({ stop: vi.fn() });
    const ringing = mk();
    const ahead = mk();
    track(ringing as unknown as AudioScheduledSourceNode, ctx.currentTime - 0.05);
    track(ahead as unknown as AudioScheduledSourceNode, ctx.currentTime + 0.3);
    stop();
    expect(ahead.stop).toHaveBeenCalled();
    expect(ringing.stop).not.toHaveBeenCalled();
  });

  it('stops cleanly', () => {
    const steps: number[] = [];
    const stop = startClock(
      () => 0.1,
      (i) => steps.push(i),
    );
    tick(200);
    stop();
    const n = steps.length;
    tick(500);
    expect(steps.length).toBe(n);
  });
});
