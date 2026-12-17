/* An offline copy of the app's synthesised drum voices (src/audio/drums.ts), in plain TypeScript.
   It renders hits into a Float32Array without Web Audio, so it runs in a Worker, in Node (unit tests) and in
   Playwright. Two uses:
   - templates.ts takes the spectrum of each voice as the starting "fingerprint" of that drum;
   - the tests render the sample sheets to audio and check that the transcription gives the sheet back.
   Every random number comes from a seeded generator, so a render is the same on every run. Relative imports only
   (no "@/" alias) so Playwright can import this file as it is. */
import { meterGrid, resolvePattern } from '../data/lanes';
import { type SheetData } from '../data/types';

export type SynthVoice =
  | 'kick'
  | 'snare'
  | 'xstick'
  | 'tom1'
  | 'tom2'
  | 'floor'
  | 'hihat'
  | 'hihatOpen'
  | 'hhpedal'
  | 'crash'
  | 'crash2'
  | 'ride'
  | 'ridebell';

/** mulberry32: small, fast, seeded */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type FilterType = 'lowpass' | 'highpass' | 'bandpass';
/** RBJ biquad, the same responses Web Audio's BiquadFilterNode uses (band-pass: 0 dB peak). In place. */
export function biquad(x: Float32Array, sr: number, type: FilterType, f: number, q = Math.SQRT1_2): void {
  const w = (2 * Math.PI * Math.min(f, sr * 0.49)) / sr;
  const cs = Math.cos(w);
  const al = Math.sin(w) / (2 * Math.max(q, 1e-4));
  let b0: number, b1: number, b2: number;
  if (type === 'lowpass') {
    b0 = (1 - cs) / 2;
    b1 = 1 - cs;
    b2 = b0;
  } else if (type === 'highpass') {
    b0 = (1 + cs) / 2;
    b1 = -(1 + cs);
    b2 = b0;
  } else {
    b0 = al;
    b1 = 0;
    b2 = -al;
  }
  const a0 = 1 + al;
  const a1 = -2 * cs;
  const a2 = 1 - al;
  const nb0 = b0 / a0,
    nb1 = b1 / a0,
    nb2 = b2 / a0,
    na1 = a1 / a0,
    na2 = a2 / a0;
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const x0 = x[i]!;
    const y0 = nb0 * x0 + nb1 * x1 + nb2 * x2 - na1 * y1 - na2 * y2;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    x[i] = y0;
  }
}

/** Web Audio envelope: linear ramp to `peak` over `a`, then an exponential ramp to 0.0001 over `d`. */
function env(i: number, sr: number, peak: number, a: number, d: number): number {
  const t = i / sr;
  peak = Math.max(0.0002, peak);
  if (t < a) return 0.0001 + ((peak - 0.0001) * t) / a;
  const k = (t - a) / d;
  if (k >= 1) return 0;
  return peak * Math.pow(0.0001 / peak, k);
}

interface Ctx {
  out: Float32Array;
  at: number;
  sr: number;
  rand: () => number;
  /** frequency and decay multipliers, for template variants (another tuning, a deader or livelier drum) */
  tune?: number;
  decay?: number;
}
function add(c: Ctx, sig: Float32Array): void {
  const n = Math.min(sig.length, c.out.length - c.at);
  for (let i = 0; i < n; i++) c.out[c.at + i]! += sig[i]!;
}
function tone(
  c: Ctx,
  o: {
    type?: 'sine' | 'triangle' | 'square';
    f0: number;
    f1?: number;
    peak: number;
    a?: number;
    d: number;
    glide?: number;
  },
): void {
  const a = o.a || 0.002;
  const k = c.tune ?? 1;
  const d = o.d * (c.decay ?? 1);
  const len = Math.ceil((a + d + 0.01) * c.sr);
  const sig = new Float32Array(len);
  const glide = (o.glide || o.d) * (c.decay ?? 1);
  const f0 = o.f0 * k;
  const f1 = o.f1 ? o.f1 * k : 0;
  let ph = 0;
  for (let i = 0; i < len; i++) {
    const t = i / c.sr;
    const f = f1 ? f0 * Math.pow(f1 / f0, Math.min(1, t / glide)) : f0;
    ph += f / c.sr;
    ph -= Math.floor(ph);
    let v: number;
    if (o.type === 'triangle') v = 1 - 4 * Math.abs(ph - 0.5);
    else if (o.type === 'square') v = ph < 0.5 ? 1 : -1;
    else v = Math.sin(2 * Math.PI * ph);
    sig[i] = v * env(i, c.sr, o.peak, a, d);
  }
  add(c, sig);
}
function noise(
  c: Ctx,
  o: { type?: FilterType; f?: number; q?: number; hp?: number; peak: number; a?: number; d: number },
): void {
  const a = o.a || 0.001;
  const k = c.tune ?? 1;
  const d = o.d * (c.decay ?? 1);
  const len = Math.ceil((a + d + 0.01) * c.sr);
  const sig = new Float32Array(len);
  for (let i = 0; i < len; i++) sig[i] = c.rand() * 2 - 1;
  if (o.type) biquad(sig, c.sr, o.type, (o.f ?? 1000) * k, o.q ?? (o.type === 'bandpass' ? 1 : Math.SQRT1_2));
  if (o.hp) biquad(sig, c.sr, 'highpass', o.hp * k);
  for (let i = 0; i < len; i++) sig[i]! *= env(i, c.sr, o.peak, a, d);
  add(c, sig);
}
function metal(
  c: Ctx,
  o: { base: number; bp: number; q?: number; hp: number; peak: number; a?: number; d: number },
): void {
  const a = o.a || 0.001;
  const k = c.tune ?? 1;
  const d = o.d * (c.decay ?? 1);
  const len = Math.ceil((a + d + 0.01) * c.sr);
  const sig = new Float32Array(len);
  for (const r of [2, 3, 4.16, 5.43, 6.79, 8.21]) {
    const f = (o.base * k * r) / c.sr;
    let ph = c.rand();
    for (let i = 0; i < len; i++) {
      ph += f;
      ph -= Math.floor(ph);
      sig[i]! += ph < 0.5 ? 0.16 : -0.16;
    }
  }
  biquad(sig, c.sr, 'bandpass', o.bp * k, o.q || 0.8);
  biquad(sig, c.sr, 'highpass', o.hp * k);
  for (let i = 0; i < len; i++) sig[i]! *= env(i, c.sr, o.peak, a, d);
  add(c, sig);
}

/* the same recipes as DRUM_VOICE in src/audio/drums.ts */
const VOICES: Record<SynthVoice, (c: Ctx, v: number) => void> = {
  kick: (c, v) => {
    tone(c, { f0: 160, f1: 44, glide: 0.12, peak: v * 1.5, d: 0.42 });
    noise(c, { type: 'highpass', f: 2500, peak: v * 0.25, d: 0.012 });
  },
  snare: (c, v) => {
    tone(c, { f0: 220, f1: 175, peak: v * 0.5, d: 0.11 });
    tone(c, { type: 'triangle', f0: 340, f1: 300, peak: v * 0.22, d: 0.07 });
    noise(c, { type: 'bandpass', f: 3200, q: 0.6, hp: 1200, peak: v * 0.85, d: 0.2 });
  },
  tom1: (c, v) => {
    tone(c, { f0: 260, f1: 190, peak: v * 0.95, d: 0.3 });
    noise(c, { type: 'bandpass', f: 2200, q: 1, peak: v * 0.12, d: 0.035 });
  },
  tom2: (c, v) => {
    tone(c, { f0: 185, f1: 135, peak: v * 0.95, d: 0.38 });
    noise(c, { type: 'bandpass', f: 1700, q: 1, peak: v * 0.11, d: 0.04 });
  },
  floor: (c, v) => {
    tone(c, { f0: 120, f1: 82, peak: v * 1.0, d: 0.55 });
    noise(c, { type: 'bandpass', f: 1100, q: 1, peak: v * 0.1, d: 0.05 });
  },
  hihat: (c, v) => {
    metal(c, { base: 40, bp: 10000, q: 0.9, hp: 7000, peak: v * 1.6, d: 0.05 });
    noise(c, { type: 'highpass', f: 9000, peak: v * 0.18, d: 0.04 });
  },
  hihatOpen: (c, v) => {
    metal(c, { base: 40, bp: 9500, q: 0.8, hp: 6500, peak: v * 2.2, d: 0.42 });
    noise(c, { type: 'highpass', f: 8000, peak: v * 0.2, d: 0.35 });
  },
  hhpedal: (c, v) => {
    metal(c, { base: 38, bp: 8000, q: 1.2, hp: 5500, peak: v * 2.4, a: 0.004, d: 0.035 });
    noise(c, { type: 'bandpass', f: 6000, q: 1, peak: v * 0.12, a: 0.003, d: 0.03 });
  },
  crash: (c, v) => {
    noise(c, { type: 'highpass', f: 5200, peak: v * 0.55, d: 1.5 });
    metal(c, { base: 52, bp: 7500, q: 0.6, hp: 4500, peak: v * 0.35, d: 1.1 });
  },
  crash2: (c, v) => {
    noise(c, { type: 'bandpass', f: 3600, q: 0.5, hp: 2400, peak: v * 0.6, a: 0.006, d: 2.1 });
    metal(c, { base: 36, bp: 4800, q: 0.7, hp: 2800, peak: v * 0.3, a: 0.006, d: 1.6 });
  },
  ridebell: (c, v) => {
    tone(c, { f0: 1180, peak: v * 0.3, d: 1.4 });
    tone(c, { f0: 1750, peak: v * 0.18, d: 1.1 });
    tone(c, { f0: 2960, peak: v * 0.1, d: 0.7 });
    metal(c, { base: 70, bp: 4200, q: 3, hp: 2500, peak: v * 0.8, d: 0.6 });
  },
  xstick: (c, v) => {
    tone(c, { type: 'triangle', f0: 1650, f1: 1300, peak: v * 0.5, d: 0.05 });
    noise(c, { type: 'bandpass', f: 2600, q: 2, peak: v * 0.4, d: 0.04 });
  },
  ride: (c, v) => {
    metal(c, { base: 64, bp: 5400, q: 2.2, hp: 3000, peak: v * 1.6, d: 0.9 });
    tone(c, { f0: 2650, peak: v * 0.12, d: 0.7 });
    tone(c, { f0: 3870, peak: v * 0.07, d: 0.45 });
    noise(c, { type: 'highpass', f: 9000, peak: v * 0.12, d: 0.25 });
  },
};

export interface SynthHit {
  /** seconds from the start of the buffer */
  t: number;
  voice: SynthVoice;
  /** 0.2 ghost, 0.6 normal, 0.95 accent (the app's own levels) */
  vel: number;
}

/** Renders hits into a mono buffer `dur` seconds long. */
export function renderHits(hits: readonly SynthHit[], dur: number, sr: number, seed = 1): Float32Array {
  const out = new Float32Array(Math.ceil(dur * sr));
  const rand = rng(seed);
  for (const h of hits) {
    const at = Math.round(h.t * sr);
    if (at < 0 || at >= out.length) continue;
    VOICES[h.voice]({ out, at, sr, rand }, h.vel);
  }
  for (let i = 0; i < out.length; i++) out[i]! *= 0.9;
  return out;
}

/** One hit of a voice, `dur` seconds long (for templates); `tune` and `decay` scale its frequencies and decays. */
export function renderVoice(
  voice: SynthVoice,
  sr: number,
  vel = 0.6,
  dur = 0.5,
  seed = 7,
  tune = 1,
  decay = 1,
): Float32Array {
  const out = new Float32Array(Math.ceil(dur * sr));
  VOICES[voice]({ out, at: 0, sr, rand: rng(seed), tune, decay }, vel);
  for (let i = 0; i < out.length; i++) out[i]! *= 0.9;
  return out;
}

/** The hits a sheet plays (repeats resolved, open hi-hat as its own voice, flams as two hits), from `lead` seconds. */
export function sheetHits(doc: SheetData, lead = 0.5): { hits: SynthHit[]; stepSec: number; dur: number } {
  const g = meterGrid(doc.meter);
  const perBar = g.beats * g.spb;
  const stepSec = 60 / doc.bpm / g.spb;
  const { pattern, marks } = resolvePattern(doc, perBar);
  const hits: SynthHit[] = [];
  for (const [lane, steps] of Object.entries(pattern)) {
    for (const s of steps) {
      if (s >= doc.bars * perBar) continue;
      const m = marks[lane + ':' + s];
      const voice = (lane === 'hihat' && m === 'open' ? 'hihatOpen' : lane) as SynthVoice;
      if (!VOICES[voice]) continue;
      const vel = m === 'accent' ? 0.95 : m === 'ghost' ? 0.2 : 0.6;
      const t = lead + s * stepSec;
      if (m === 'flam') {
        hits.push({ t, voice, vel: vel * 0.4 });
        hits.push({ t: t + 0.028, voice, vel });
      } else hits.push({ t, voice, vel });
    }
  }
  hits.sort((a, b) => a.t - b.t);
  return { hits, stepSec, dur: lead + doc.bars * perBar * stepSec + 1.5 };
}

/** A sheet rendered to audio, as the app would play it with its synth kit. */
export function renderSheet(doc: SheetData, sr: number, lead = 0.5, seed = 1): Float32Array {
  const { hits, dur } = sheetHits(doc, lead);
  return renderHits(hits, dur, sr, seed);
}
