import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startClock } from './clock';
import { AUDIO } from './context';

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
    expect(visibleAhead).toBeLessThan(0.3);
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    const hiddenAhead = whens[whens.length - 1]! - ctx.currentTime;
    expect(hiddenAhead).toBeGreaterThan(1.4);
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    stop();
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
