/* The input the ADTOF model was trained on, computed exactly as madmom does it (the library the authors used):
   44.1 kHz mono, 2048-sample Hann frames every 441 samples (100 a second, frame i centred on sample 441·i), the
   magnitude of the first 1024 FFT bins, 84 triangular filters 12 to the octave between 20 Hz and 20 kHz (aligned to
   A4 = 440 Hz, each normalised to sum 1), then log10(1 + x). */
import { fft } from '../dsp';

export const MODEL_SR = 44100;
export const MODEL_FPS = 100;
const HOP = 441;
const FRAME = 2048;
const HALF = FRAME / 2;

export interface Filterbank {
  /** first FFT bin of each filter */
  start: Int32Array;
  weights: Float32Array[];
  /** centre frequency of each filter, Hz */
  centres: Float32Array;
}

let FB: Filterbank | null = null;
let WIN: Float64Array | null = null;

/** madmom's LogarithmicFilterbank(num_bands=12, fmin=20, fmax=20000, norm_filters=True, unique_filters=True). */
export function filterbank(): Filterbank {
  if (FB) return FB;
  const bpo = 12;
  const fref = 440;
  const left = Math.floor(Math.log2(20 / fref) * bpo);
  const right = Math.ceil(Math.log2(20000 / fref) * bpo);
  const freqs: number[] = [];
  for (let k = left; k < right; k++) {
    const f = fref * Math.pow(2, k / bpo);
    if (f >= 20 && f <= 20000) freqs.push(f);
  }
  const binHz = MODEL_SR / FRAME;
  /* each frequency to the nearest FFT bin (ties to the upper one, as numpy's searchsorted + comparison does) */
  const bins: number[] = [];
  for (const f of freqs) {
    let i = Math.min(HALF - 1, Math.max(1, Math.ceil(f / binHz - 1e-12)));
    if (f - (i - 1) * binHz < i * binHz - f) i--;
    if (!bins.length || i > bins[bins.length - 1]!) bins.push(i);
  }
  const start: number[] = [];
  const weights: Float32Array[] = [];
  const centres: number[] = [];
  for (let k = 0; k + 2 < bins.length; k++) {
    const a = bins[k]!;
    let c = bins[k + 1]!;
    let b = bins[k + 2]!;
    if (b - a < 2) {
      c = a;
      b = a + 1;
    }
    const w = new Float32Array(b - a);
    for (let i = a; i < b; i++) w[i - a] = i < c ? (i - a) / (c - a) : 1 - (i - c) / (b - c);
    let s = 0;
    for (const v of w) s += v;
    for (let i = 0; i < w.length; i++) w[i]! /= s;
    start.push(a);
    weights.push(w);
    centres.push(c * binHz);
  }
  FB = { start: Int32Array.from(start), weights, centres: Float32Array.from(centres) };
  return FB;
}

export interface ModelInput {
  /** track frame of the first row (a slice of the track starts later than 0) */
  offset: number;
  frames: number;
  bins: number;
  /** log10(1 + filtered magnitude), frame-major */
  data: Float32Array;
}

/** Track frames for a signal of n samples at MODEL_SR. */
export function frameCount(n: number): number {
  return Math.ceil(n / HOP);
}

/** First and last sample frames [from, to) read (for handing a worker only its slice of the signal). */
export function sampleRange(from: number, to: number): [number, number] {
  return [from * HOP - HALF, (to - 1) * HOP - HALF + FRAME];
}

/**
 * Frames [from, to) of the model input for a mono signal at MODEL_SR (outside the signal: silence). `x` may be a
 * slice of the track starting at sample `sampleOffset`.
 */
export function modelFeatures(
  x: Float32Array,
  from = 0,
  to = frameCount(x.length),
  sampleOffset = 0,
  onProgress?: (p: number) => void,
): ModelInput {
  const fb = filterbank();
  const bins = fb.weights.length;
  if (!WIN) {
    WIN = new Float64Array(FRAME);
    for (let n = 0; n < FRAME; n++) WIN[n] = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / (FRAME - 1));
  }
  const win = WIN;
  const frames = Math.max(0, to - from);
  const data = new Float32Array(frames * bins);
  const re = new Float64Array(FRAME);
  const im = new Float64Array(FRAME);
  const magA = new Float64Array(HALF);
  const magB = new Float64Array(HALF);
  const fill = (buf: Float64Array, frame: number): void => {
    const s0 = frame * HOP - HALF - sampleOffset;
    for (let n = 0; n < FRAME; n++) {
      const i = s0 + n;
      buf[n] = i >= 0 && i < x.length ? x[i]! * win[n]! : 0;
    }
  };
  const write = (mag: Float64Array, row: number): void => {
    const o = row * bins;
    for (let k = 0; k < bins; k++) {
      const w = fb.weights[k]!;
      const s = fb.start[k]!;
      let v = 0;
      for (let i = 0; i < w.length; i++) v += w[i]! * mag[s + i]!;
      data[o + k] = Math.log10(1 + v);
    }
  };
  /* two real frames per complex FFT: z = a + i·b, then A[k] = (Z[k] + conj Z[N-k]) / 2, B[k] = (Z[k] - conj Z[N-k]) / 2i */
  for (let r = 0; r < frames; r += 2) {
    if (onProgress && (r & 255) === 0) onProgress(r / frames);
    fill(re, from + r);
    if (r + 1 < frames) fill(im, from + r + 1);
    else im.fill(0);
    fft(re, im);
    for (let k = 0; k < HALF; k++) {
      const j = (FRAME - k) & (FRAME - 1);
      const zr = re[k]!;
      const zi = im[k]!;
      const wr = re[j]!;
      const wi = im[j]!;
      const ar = (zr + wr) / 2;
      const ai = (zi - wi) / 2;
      const br = (zi + wi) / 2;
      const bi = (wr - zr) / 2;
      magA[k] = Math.sqrt(ar * ar + ai * ai);
      magB[k] = Math.sqrt(br * br + bi * bi);
    }
    write(magA, r);
    if (r + 1 < frames) write(magB, r + 1);
  }
  return { offset: from, frames, bins, data };
}
