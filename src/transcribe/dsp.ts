/* Signal basics for the transcription: FFT, a magnitude spectrogram on a log-frequency axis, median filters.
   Plain TypeScript on Float32Arrays; nothing here touches the DOM or Web Audio. */

/** Sample rate the analysis runs at: enough for hi-hats (content to ~11 kHz), half the work of 44.1 kHz. */
export const SR = 22050;
/** FFT size (46 ms at 22.05 kHz) and hop (11.6 ms): ~86 frames a second. */
export const N_FFT = 1024;
export const HOP = 256;

interface FftTables {
  /** bit-reversed index of each position */
  rev: Uint32Array;
  /** e^(-2πik/n) for k < n/2 */
  cos: Float64Array;
  sin: Float64Array;
}
const FFT_TABLES = new Map<number, FftTables>();
function fftTables(n: number): FftTables {
  let t = FFT_TABLES.get(n);
  if (t) return t;
  const rev = new Uint32Array(n);
  const bits = Math.round(Math.log2(n));
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let k = 0; k < n / 2; k++) {
    cos[k] = Math.cos((-2 * Math.PI * k) / n);
    sin[k] = Math.sin((-2 * Math.PI * k) / n);
  }
  t = { rev, cos, sin };
  FFT_TABLES.set(n, t);
  return t;
}

/** In-place iterative radix-2 FFT. re.length must be a power of two (at least 4). */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  const { rev, cos, sin } = fftTables(n);
  for (let i = 0; i < n; i++) {
    const j = rev[i]!;
    if (i < j) {
      let t = re[i]!;
      re[i] = re[j]!;
      re[j] = t;
      t = im[i]!;
      im[i] = im[j]!;
      im[j] = t;
    }
  }
  /* the first two stages have the twiddles 1 and −i: no multiplies */
  for (let i = 0; i < n; i += 2) {
    const ar = re[i]!;
    const ai = im[i]!;
    const br = re[i + 1]!;
    const bi = im[i + 1]!;
    re[i] = ar + br;
    im[i] = ai + bi;
    re[i + 1] = ar - br;
    im[i + 1] = ai - bi;
  }
  for (let i = 0; i < n; i += 4) {
    const ar = re[i]!;
    const ai = im[i]!;
    const br = re[i + 2]!;
    const bi = im[i + 2]!;
    re[i] = ar + br;
    im[i] = ai + bi;
    re[i + 2] = ar - br;
    im[i + 2] = ai - bi;
    const cr = re[i + 1]!;
    const ci = im[i + 1]!;
    const dr = re[i + 3]!;
    const di = im[i + 3]!;
    re[i + 1] = cr + di;
    im[i + 1] = ci - dr;
    re[i + 3] = cr - di;
    im[i + 3] = ci + dr;
  }
  for (let len = 8; len <= n; len <<= 1) {
    const half = len >> 1;
    const step = n / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0, w = 0; k < half; k++, w += step) {
        const a = i + k;
        const b = a + half;
        const wr = cos[w]!;
        const wi = sin[w]!;
        const xr = re[b]! * wr - im[b]! * wi;
        const xi = re[b]! * wi + im[b]! * wr;
        re[b] = re[a]! - xr;
        im[b] = im[a]! - xi;
        re[a]! += xr;
        im[a]! += xi;
      }
    }
  }
}

/** Triangular filters spaced `perOctave` to the octave between fmin and fmax; bands narrower than an FFT bin are
    merged, so every band sees at least one bin. Returns, for each band, its bins and weights. */
export interface Band {
  lo: number;
  w: Float32Array;
  centre: number;
}
export function logBands(sr = SR, n = N_FFT, fmin = 30, fmax = 11000, perOctave = 12): Band[] {
  const binHz = sr / n;
  const nBins = n / 2 + 1;
  const centres: number[] = [];
  for (let f = fmin; f <= Math.min(fmax, sr / 2); f *= Math.pow(2, 1 / perOctave)) {
    const bin = Math.round(f / binHz);
    if (!centres.length || bin > centres[centres.length - 1]!) centres.push(bin);
  }
  const bands: Band[] = [];
  for (let k = 1; k < centres.length - 1; k++) {
    const a = centres[k - 1]!;
    const c = centres[k]!;
    const b = Math.min(nBins - 1, centres[k + 1]!);
    const w = new Float32Array(b - a + 1);
    for (let i = a; i <= b; i++) {
      const v = i <= c ? (c === a ? 1 : (i - a) / (c - a)) : b === c ? 1 : (b - i) / (b - c);
      w[i - a] = Math.max(0, v);
    }
    let s = 0;
    for (let i = 0; i < w.length; i++) s += w[i]!;
    if (s > 0) for (let i = 0; i < w.length; i++) w[i]! /= s;
    bands.push({ lo: a, w, centre: c * binHz });
  }
  return bands;
}

/** A spectrogram: frames × bands, frame-major (data[t * bands + b]). Frame t is centred on sample t * hop. */
export interface Spec {
  data: Float32Array;
  frames: number;
  bands: number;
  /** frames per second */
  fps: number;
  centres: Float32Array;
}

let BANDS: Band[] | null = null;
let WINDOW: Float64Array | null = null;

/** Log-frequency magnitude spectrogram of a mono signal at SR. */
export function spectrogram(x: Float32Array, onProgress?: (p: number) => void): Spec {
  const bands = (BANDS ||= logBands());
  const win = (WINDOW ||= Float64Array.from(
    { length: N_FFT },
    (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N_FFT),
  ));
  const frames = Math.max(1, Math.floor(x.length / HOP) + 1);
  const nb = bands.length;
  const data = new Float32Array(frames * nb);
  const re = new Float64Array(N_FFT);
  const im = new Float64Array(N_FFT);
  const mag = new Float64Array(N_FFT / 2 + 1);
  const half = N_FFT / 2;
  for (let t = 0; t < frames; t++) {
    const start = t * HOP - half;
    for (let i = 0; i < N_FFT; i++) {
      const j = start + i;
      re[i] = j >= 0 && j < x.length ? x[j]! * win[i]! : 0;
      im[i] = 0;
    }
    fft(re, im);
    for (let k = 0; k <= half; k++) mag[k] = Math.hypot(re[k]!, im[k]!);
    const row = t * nb;
    for (let b = 0; b < nb; b++) {
      const band = bands[b]!;
      let s = 0;
      for (let i = 0; i < band.w.length; i++) s += band.w[i]! * mag[band.lo + i]!;
      data[row + b] = s;
    }
    if (onProgress && (t & 255) === 0) onProgress(t / frames);
  }
  return { data, frames, bands: nb, fps: SR / HOP, centres: Float32Array.from(bands, (b) => b.centre) };
}

/** Inserts v into the sorted first n entries of a (room for one more). */
function insertSorted(a: Float64Array, n: number, v: number): void {
  let j = n - 1;
  while (j >= 0 && a[j]! > v) {
    a[j + 1] = a[j]!;
    j--;
  }
  a[j + 1] = v;
}
/** Removes one entry equal to v from the sorted first n entries of a. */
function removeSorted(a: Float64Array, n: number, v: number): void {
  let j = 0;
  while (j < n - 1 && a[j] !== v) j++;
  for (; j < n - 1; j++) a[j] = a[j + 1]!;
}
const midOf = (a: Float64Array, n: number): number => (n & 1 ? a[n >> 1]! : 0.5 * (a[(n >> 1) - 1]! + a[n >> 1]!));

/**
 * Harmonic/percussive separation by median filtering (Fitzgerald 2010): sustained sounds are horizontal lines on a
 * spectrogram, hits are vertical ones. A median along time keeps the first, a median along frequency the second;
 * a soft mask gives the percussive part. Returns a new spectrogram. (The windows are small, so sorted windows kept
 * by insertion beat a sort per cell: the time median slides along each band, the frequency one is sorted afresh.)
 */
export function percussive(s: Spec, onProgress?: (p: number) => void, timeLen = 17, freqLen = 9): Spec {
  const { frames, bands, data } = s;
  const out = new Float32Array(data.length);
  const ht = timeLen >> 1;
  const hf = freqLen >> 1;
  /* harmonic estimate: the median over [t − ht, t + ht] of each band, as a sliding sorted window */
  const harm = new Float32Array(data.length);
  const win = new Float64Array(timeLen + 1);
  for (let b = 0; b < bands; b++) {
    let n = 0;
    for (let k = 0; k <= Math.min(frames - 1, ht); k++) insertSorted(win, n++, data[k * bands + b]!);
    for (let t = 0; t < frames; t++) {
      harm[t * bands + b] = midOf(win, n);
      const drop = t - ht;
      if (drop >= 0) removeSorted(win, n--, data[drop * bands + b]!);
      const add = t + ht + 1;
      if (add < frames) insertSorted(win, n++, data[add * bands + b]!);
    }
  }
  const buf = new Float64Array(freqLen);
  for (let t = 0; t < frames; t++) {
    if (onProgress && (t & 127) === 0) onProgress(t / frames);
    const row = t * bands;
    for (let b = 0; b < bands; b++) {
      let n = 0;
      for (let k = Math.max(0, b - hf); k <= Math.min(bands - 1, b + hf); k++) insertSorted(buf, n++, data[row + k]!);
      const p = midOf(buf, n);
      const h = harm[row + b]!;
      const v = data[row + b]!;
      const p2 = p * p;
      out[row + b] = v * (p2 / (p2 + h * h + 1e-12));
    }
  }
  return { ...s, data: out };
}

/** Moving average with a centred window of `len` samples. */
export function movingAverage(x: Float32Array, len: number): Float32Array {
  const out = new Float32Array(x.length);
  const h = len >> 1;
  let s = 0;
  let lo = 0;
  let hi = -1;
  for (let i = 0; i < x.length; i++) {
    const a = Math.max(0, i - h);
    const b = Math.min(x.length - 1, i + h);
    while (hi < b) s += x[++hi]!;
    while (lo < a) s -= x[lo++]!;
    out[i] = s / (b - a + 1);
  }
  return out;
}
