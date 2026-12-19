import { audioCtx, track } from './context';

export interface ToneSpec {
  type?: OscillatorType;
  f: number;
  d: number;
  drop?: number;
  noise?: boolean;
  filter?: BiquadFilterType;
}

/* The metronome page plays through its own bus (owner: "louder"): METRO_GAIN (+9.5 dB), then a soft clip that
   leaves everything under CLIP_KNEE untouched and bends the rest smoothly towards CLIP_CEIL, so beat 1 cannot hard-clip
   (the ceiling sits under 1 because the 4x oversampling overshoots a clipped square by about 1 dB). Its tones also
   hold their peak for METRO_HOLD before decaying, which is most of the extra loudness (about +9 dB over 50 ms).
   (Chrome's DynamicsCompressor was tried first: on 30 ms clicks it cut about 9 dB even far below its threshold.)
   The sheet editor's click does not use the bus and keeps its balance against the drums. */
export const METRO_GAIN = 3;
/** Seconds each metronome tone holds its peak: beat 1, other beats, subdivisions. */
export const METRO_HOLD: [number, number, number] = [0.015, 0.008, 0.003];
const CLIP_KNEE = 0.65;
const CLIP_CEIL = 0.86;
/** The soft clip: linear up to CLIP_KNEE, then a tanh curve that never reaches CLIP_CEIL. */
export function softClip(x: number): number {
  const a = Math.abs(x);
  if (a <= CLIP_KNEE) return x;
  const r = CLIP_CEIL - CLIP_KNEE;
  return Math.sign(x) * (CLIP_KNEE + r * Math.tanh((a - CLIP_KNEE) / r));
}
/* a WaveShaper's input is -1..1 (beyond is clamped), so the curve covers -CLIP_RANGE..CLIP_RANGE and the gain in
   front of it is scaled down by the same factor */
const CLIP_RANGE = 4;
let metroBus: { ctx: BaseAudioContext; node: AudioNode } | null = null;
/** The metronome page's output (gain + soft clip), created once per audio context. */
export function metroOut(ctx: BaseAudioContext): AudioNode {
  if (!metroBus || metroBus.ctx !== ctx) {
    const g = ctx.createGain();
    g.gain.value = METRO_GAIN / CLIP_RANGE;
    const shaper = ctx.createWaveShaper();
    const n = 4097;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) curve[i] = softClip(((i / (n - 1)) * 2 - 1) * CLIP_RANGE);
    shaper.curve = curve;
    shaper.oversample = '4x';
    g.connect(shaper);
    shaper.connect(ctx.destination);
    metroBus = { ctx, node: g };
  }
  return metroBus.node;
}

/** A short click/woodblock tone (or filtered noise burst) at audio time `at`, into `out` (default: the speakers). */
export function tone(
  spec: ToneSpec | ToneSpec[],
  vol: number,
  at?: number,
  out?: (ctx: AudioContext) => AudioNode,
  hold = 0,
): void {
  if (Array.isArray(spec)) {
    spec.forEach((s) => tone(s, vol, at, out, hold));
    return;
  }
  try {
    const ctx = audioCtx();
    if (!ctx) return;
    const t = at || ctx.currentTime + 0.005;
    const g = ctx.createGain();
    const d = hold + spec.d;
    g.gain.setValueAtTime(vol, t);
    if (hold) g.gain.setValueAtTime(vol, t + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    g.connect(out ? out(ctx) : ctx.destination);
    if (spec.noise) {
      const len = Math.floor(ctx.sampleRate * d);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = spec.filter || 'highpass';
      f.frequency.value = spec.f;
      src.connect(f);
      f.connect(g);
      src.start(t);
      src.stop(t + d + 0.02);
      track(src, t);
    } else {
      const o = ctx.createOscillator();
      o.type = spec.type || 'sine';
      o.frequency.setValueAtTime(spec.f, t);
      if (spec.drop) o.frequency.exponentialRampToValueAtTime(spec.drop, t + d);
      o.connect(g);
      o.start(t);
      o.stop(t + d + 0.02);
      track(o, t);
    }
  } catch {
    /* audio unavailable */
  }
}

export type AccentSound = 'click' | 'wood' | 'voice';
export interface ClickSet {
  acc: ToneSpec;
  beat: ToneSpec;
  sub: ToneSpec;
  /** levels: beat 1, other beats, subdivisions */
  v: [number, number, number];
  /** this set also speaks the count (see voice.ts) */
  voice?: boolean;
}

/* each sound is a whole set: beat 1 (accent, higher and louder), the other beats, and subdivisions */
export const M_SETS: Record<AccentSound, ClickSet> = {
  click: {
    acc: { type: 'square', f: 2300, d: 0.04 },
    beat: { type: 'square', f: 1500, d: 0.03 },
    sub: { type: 'square', f: 1500, d: 0.02 },
    v: [0.55, 0.28, 0.1],
  },
  wood: {
    acc: { type: 'triangle', f: 1250, drop: 950, d: 0.07 },
    beat: { type: 'triangle', f: 880, drop: 690, d: 0.06 },
    sub: { type: 'triangle', f: 880, drop: 690, d: 0.04 },
    v: [0.65, 0.42, 0.16],
  },
  voice: {
    acc: { type: 'square', f: 2300, d: 0.04 },
    beat: { type: 'square', f: 1500, d: 0.03 },
    sub: { type: 'square', f: 1500, d: 0.02 },
    /* the click under the spoken count is as loud as the plain click set */
    v: [0.55, 0.28, 0.1],
    voice: true,
  },
};
export const ACC_SOUNDS: AccentSound[] = ['click', 'wood', 'voice'];

/** The demo once called the voice set "stick"; old prefs map to "voice". */
export function normalizeAccentSound(v: string | undefined, fallback: AccentSound = 'click'): AccentSound {
  if (v === 'stick') return 'voice';
  return v === 'click' || v === 'wood' || v === 'voice' ? v : fallback;
}
