import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => cleanup());

/* jsdom has no matchMedia, ResizeObserver, Web Audio or animations */
if (!window.matchMedia) {
  window.matchMedia = ((query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList) as typeof window.matchMedia;
}
if (!('ResizeObserver' in window)) {
  class RO {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  (window as unknown as { ResizeObserver: typeof RO }).ResizeObserver = RO;
}
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
if (!HTMLElement.prototype.animate) {
  HTMLElement.prototype.animate = (() => ({
    onfinish: null,
    cancel: () => {},
    finish: () => {},
  })) as unknown as typeof HTMLElement.prototype.animate;
}
if (!window.requestAnimationFrame) {
  window.requestAnimationFrame = ((cb: FrameRequestCallback) =>
    setTimeout(() => cb(performance.now()), 16) as unknown as number) as typeof window.requestAnimationFrame;
  window.cancelAnimationFrame = ((id: number) => clearTimeout(id)) as typeof window.cancelAnimationFrame;
}
if (typeof (globalThis as { AudioContext?: unknown }).AudioContext === 'undefined') {
  /* a tiny stand-in: a clock that advances with the fake/real timers and silent nodes */
  class FakeParam {
    value = 0;
    setValueAtTime(): this {
      return this;
    }
    linearRampToValueAtTime(): this {
      return this;
    }
    exponentialRampToValueAtTime(): this {
      return this;
    }
    setTargetAtTime(): this {
      return this;
    }
  }
  class FakeNode {
    gain = new FakeParam();
    frequency = new FakeParam();
    Q = new FakeParam();
    playbackRate = new FakeParam();
    threshold = new FakeParam();
    knee = new FakeParam();
    ratio = new FakeParam();
    attack = new FakeParam();
    release = new FakeParam();
    type = 'sine';
    buffer: unknown = null;
    loop = false;
    connect(): void {}
    disconnect(): void {}
    start(): void {}
    stop(): void {}
  }
  class FakeAudioContext {
    state = 'running';
    sampleRate = 48000;
    destination = new FakeNode();
    onstatechange: null | (() => void) = null;
    private t0 = performance.now();
    get currentTime(): number {
      return (performance.now() - this.t0) / 1000;
    }
    resume(): Promise<void> {
      return Promise.resolve();
    }
    createGain(): FakeNode {
      return new FakeNode();
    }
    createOscillator(): FakeNode {
      return new FakeNode();
    }
    createBiquadFilter(): FakeNode {
      return new FakeNode();
    }
    createBufferSource(): FakeNode {
      return new FakeNode();
    }
    createDynamicsCompressor(): FakeNode {
      return new FakeNode();
    }
    createBuffer(
      _ch: number,
      len: number,
      sr: number,
    ): { getChannelData: () => Float32Array; duration: number; sampleRate: number } {
      const data = new Float32Array(len);
      return { getChannelData: () => data, duration: len / sr, sampleRate: sr };
    }
    decodeAudioData(): void {}
  }
  (globalThis as unknown as { AudioContext: typeof FakeAudioContext }).AudioContext = FakeAudioContext;
}

vi.stubGlobal('__APP_VERSION__', 'v0.0.0-test');
vi.stubGlobal('__BUILD_DATE__', '2026-01-01');
