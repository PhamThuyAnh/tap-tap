/* One AudioContext for the whole app, created on the first Play / tap / key (browsers start it suspended). */

interface AudioState {
  ctx: AudioContext | null;
}
export const AUDIO: AudioState = { ctx: null };

type AudioContextCtor = typeof AudioContext;
function ctor(): AudioContextCtor | null {
  const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return w.AudioContext || w.webkitAudioContext || null;
}

export function audioCtx(): AudioContext | null {
  const AC = ctor();
  if (!AC) return null;
  if (!AUDIO.ctx) AUDIO.ctx = new AC();
  if (AUDIO.ctx.state === 'suspended' && AUDIO.ctx.resume) void AUDIO.ctx.resume().catch(() => {});
  return AUDIO.ctx;
}

/** Resolves when the audio clock is running (the first Play creates the context, which starts suspended). */
export function audioReady(): Promise<AudioContext | null> {
  const ctx = audioCtx();
  if (!ctx) return Promise.resolve(null);
  if (ctx.state === 'running') return Promise.resolve(ctx);
  return new Promise((res) => {
    let done = false;
    const fin = (): void => {
      if (!done) {
        done = true;
        res(ctx);
      }
    };
    try {
      const p = ctx.resume && ctx.resume();
      if (p && p.then) p.then(fin, fin);
    } catch {
      fin();
    }
    ctx.onstatechange = () => {
      if (ctx.state === 'running') fin();
    };
    setTimeout(fin, 400); /* never wait forever (e.g. no audio device) */
  });
}

/** Runs fn when the audio clock reaches `when` (for displays that must follow the sound, not the scheduler). */
export function atAudioTime(when: number, fn: () => void): ReturnType<typeof setTimeout> {
  const ctx = AUDIO.ctx;
  const delay = ctx && when ? Math.max(0, (when - ctx.currentTime) * 1000) : 0;
  return setTimeout(fn, delay);
}

/* Sounds are scheduled up to a couple of seconds ahead (see clock.ts); Stop silences the ones that have not sounded yet. */
const pending: Array<{ n: AudioScheduledSourceNode; at: number }> = [];
/** Remembers a source started at audio time `at`, so cancelScheduled() can stop it. */
export function track(n: AudioScheduledSourceNode, at: number): void {
  pending.push({ n, at });
  if (typeof n.addEventListener === 'function')
    n.addEventListener('ended', () => {
      const i = pending.findIndex((p) => p.n === n);
      if (i >= 0) pending.splice(i, 1);
    });
  if (pending.length > 512) pending.splice(0, pending.length - 512);
}
/** Stops every tracked source due at or after audio time `after` (what is already ringing keeps ringing). */
export function cancelScheduled(after: number): void {
  for (let i = pending.length - 1; i >= 0; i--) {
    const p = pending[i]!;
    if (p.at >= after) {
      try {
        p.n.stop(0);
      } catch {
        /* already stopped */
      }
      pending.splice(i, 1);
    }
  }
}

type Warm = (ctx: AudioContext) => void;
const warmers: Warm[] = [];
/** Registers work to do once the clock runs for the first time (decoding samples, voices…). */
export function onAudioWarm(fn: Warm): void {
  warmers.push(fn);
  if (AUDIO.ctx && AUDIO.ctx.state === 'running') fn(AUDIO.ctx);
}

let installed = false;
/** Warm the audio up on the first tap or key anywhere, so Play starts on a running clock. */
export function installAudioWarmup(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const warm = (): void => {
    window.removeEventListener('pointerdown', warm, true);
    window.removeEventListener('keydown', warm, true);
    void audioReady().then((c) => {
      if (c) warmers.forEach((w) => w(c));
    });
  };
  window.addEventListener('pointerdown', warm, true);
  window.addEventListener('keydown', warm, true);
}
