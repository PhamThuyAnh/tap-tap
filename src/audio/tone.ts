import { audioCtx, track } from './context';

export interface ToneSpec {
  type?: OscillatorType;
  f: number;
  d: number;
  drop?: number;
  noise?: boolean;
  filter?: BiquadFilterType;
}

/** A short click/woodblock tone (or filtered noise burst) at audio time `at`. */
export function tone(spec: ToneSpec | ToneSpec[], vol: number, at?: number): void {
  if (Array.isArray(spec)) {
    spec.forEach((s) => tone(s, vol, at));
    return;
  }
  try {
    const ctx = audioCtx();
    if (!ctx) return;
    const t = at || ctx.currentTime + 0.005;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + spec.d);
    g.connect(ctx.destination);
    if (spec.noise) {
      const len = Math.floor(ctx.sampleRate * spec.d);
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
      src.stop(t + spec.d + 0.02);
      track(src, t);
    } else {
      const o = ctx.createOscillator();
      o.type = spec.type || 'sine';
      o.frequency.setValueAtTime(spec.f, t);
      if (spec.drop) o.frequency.exponentialRampToValueAtTime(spec.drop, t + spec.d);
      o.connect(g);
      o.start(t);
      o.stop(t + spec.d + 0.02);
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
