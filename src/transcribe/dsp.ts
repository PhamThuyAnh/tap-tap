/* Signal basics for the transcription: FFT, a magnitude spectrogram on a log-frequency axis, median filters.
   Plain TypeScript on Float32Arrays; nothing here touches the DOM or Web Audio. */

/** Sample rate the analysis runs at: enough for hi-hats (content to ~11 kHz), half the work of 44.1 kHz. */
export const SR = 22050;
/** FFT size (46 ms at 22.05 kHz) and hop (11.6 ms): ~86 frames a second. */
export const N_FFT = 1024;
export const HOP = 256;

/** In-place iterative radix-2 FFT. re.length must be a power of two. */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]!;
      re[i] = re[j]!;
      re[j] = t;
      t = im[i]!;
      im[i] = im[j]!;
      im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k;
        const b = a + half;
        const xr = re[b]! * cr - im[b]! * ci;
        const xi = re[b]! * ci + im[b]! * cr;
        re[b] = re[a]! - xr;
        im[b] = im[a]! - xi;
        re[a]! += xr;
        im[a]! += xi;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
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

/** Median of a small scratch array (sorts it). */
function median(buf: Float64Array, n: number): number {
  const a = buf.subarray(0, n).sort();
  return n & 1 ? a[n >> 1]! : 0.5 * (a[(n >> 1) - 1]! + a[n >> 1]!);
}

/**
 * Harmonic/percussive separation by median filtering (Fitzgerald 2010): sustained sounds are horizontal lines on a
 * spectrogram, hits are vertical ones. A median along time keeps the first, a median along frequency the second;
 * a soft mask gives the percussive part. Returns a new spectrogram.
 */
export function percussive(s: Spec, onProgress?: (p: number) => void, timeLen = 17, freqLen = 9): Spec {
  const { frames, bands, data } = s;
  const out = new Float32Array(data.length);
  const buf = new Float64Array(Math.max(timeLen, freqLen));
  const ht = timeLen >> 1;
  const hf = freqLen >> 1;
  for (let t = 0; t < frames; t++) {
    if (onProgress && (t & 127) === 0) onProgress(t / frames);
    for (let b = 0; b < bands; b++) {
      let n = 0;
      for (let k = Math.max(0, t - ht); k <= Math.min(frames - 1, t + ht); k++) buf[n++] = data[k * bands + b]!;
      const h = median(buf, n);
      n = 0;
      for (let k = Math.max(0, b - hf); k <= Math.min(bands - 1, b + hf); k++) buf[n++] = data[t * bands + k]!;
      const p = median(buf, n);
      const v = data[t * bands + b]!;
      const p2 = p * p;
      const m = p2 / (p2 + h * h + 1e-12);
      out[t * bands + b] = v * m;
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
