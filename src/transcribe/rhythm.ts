/* Where the hits are and where the beat is: an onset-strength curve (spectral flux), peak picking, tempo by
   autocorrelation with a tempo prior, and a one-tempo beat grid fitted to the onsets. */
import { movingAverage, type Spec } from './dsp';

/**
 * Onset strength: how much louder each band got since the previous frame (log-compressed, rises only), summed over
 * bands, minus its local average, normalised to a peak of 1.
 */
export function novelty(s: Spec, fmin = 0, fmax = Infinity): Float32Array {
  const { frames, bands, data, centres } = s;
  const out = new Float32Array(frames);
  const g = 100 / (maxOf(data) || 1);
  let b0 = 0;
  while (b0 < bands && centres[b0]! < fmin) b0++;
  let b1 = bands;
  while (b1 > b0 && centres[b1 - 1]! >= fmax) b1--;
  for (let t = 1; t < frames; t++) {
    let sum = 0;
    for (let b = b0; b < b1; b++) {
      const d = Math.log1p(g * data[t * bands + b]!) - Math.log1p(g * data[(t - 1) * bands + b]!);
      if (d > 0) sum += d;
    }
    out[t] = sum;
  }
  const avg = movingAverage(out, Math.round(s.fps * 0.4) | 1);
  for (let t = 0; t < frames; t++) out[t] = Math.max(0, out[t]! - avg[t]!);
  const m = maxOf(out) || 1;
  for (let t = 0; t < frames; t++) out[t]! /= m;
  return out;
}

export function maxOf(x: ArrayLike<number>): number {
  let m = 0;
  for (let i = 0; i < x.length; i++) if (x[i]! > m) m = x[i]!;
  return m;
}

export interface PeakOpts {
  /** frames each side a peak must be the maximum of */
  around?: number;
  /** frames each side of the local mean */
  meanLen?: number;
  /** a peak must rise this much above the local mean */
  delta: number;
  /** frames to wait after a peak before the next */
  wait?: number;
}
/** Peaks of x: local maxima that stand `delta` above their surroundings, at least `wait` frames apart. */
export function peakPick(x: Float32Array, o: PeakOpts): number[] {
  const around = o.around ?? 2;
  const wait = o.wait ?? 3;
  const mean = movingAverage(x, ((o.meanLen ?? 8) << 1) | 1);
  const out: number[] = [];
  let last = -Infinity;
  for (let t = 0; t < x.length; t++) {
    const v = x[t]!;
    if (v < mean[t]! + o.delta) continue;
    let isMax = true;
    for (let k = Math.max(0, t - around); k <= Math.min(x.length - 1, t + around); k++) {
      if (x[k]! > v || (x[k] === v && k < t)) {
        isMax = false;
        break;
      }
    }
    if (!isMax) continue;
    if (t - last < wait) continue;
    out.push(t);
    last = t;
  }
  return out;
}

export interface TempoEstimate {
  bpm: number;
  /** other strong candidates, best first (for ×2 / ÷2 hints) */
  candidates: number[];
}

/**
 * Tempo by autocorrelation of the onset curve. Each candidate BPM is scored by the autocorrelation at its beat period,
 * at 2× and 4× that period (a groove repeats every beat and every bar) and, more lightly, at ½ and ¼ (the 8ths and
 * 16ths that a real beat has and a 4:3 look-alike lacks), weighted by a log-normal prior around 120 BPM (one octave
 * wide) — the usual way to choose between 60, 120 and 240 when all three fit.
 */
export function estimateTempo(nov: Float32Array, fps: number, min = 50, max = 250): TempoEstimate {
  const n = nov.length;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += nov[i]!;
  mean /= n || 1;
  const maxLag = Math.min(n - 1, Math.ceil((60 * fps * 4) / min));
  const acf = new Float64Array(maxLag + 2);
  for (let lag = 0; lag <= maxLag + 1 && lag < n; lag++) {
    let s = 0;
    for (let i = 0; i + lag < n; i++) s += (nov[i]! - mean) * (nov[i + lag]! - mean);
    acf[lag] = s / (n - lag);
  }
  const at = (lag: number): number => {
    if (lag < 0 || lag > maxLag) return 0;
    const i = Math.floor(lag);
    const f = lag - i;
    return acf[i]! * (1 - f) + (acf[i + 1] ?? 0) * f;
  };
  const scored: Array<{ bpm: number; s: number }> = [];
  for (let bpm = min; bpm <= max; bpm += 0.25) {
    const lag = (60 * fps) / bpm;
    const raw = at(lag) + 0.5 * at(2 * lag) + 0.25 * at(4 * lag) + 0.25 * at(lag / 2) + 0.1 * at(lag / 4);
    const prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120), 2));
    scored.push({ bpm, s: Math.max(0, raw) * prior });
  }
  const local: Array<{ bpm: number; s: number }> = [];
  for (let i = 1; i < scored.length - 1; i++) {
    const c = scored[i]!;
    if (c.s > 0 && c.s >= scored[i - 1]!.s && c.s >= scored[i + 1]!.s) local.push(c);
  }
  local.sort((a, b) => b.s - a.s);
  const best = local[0]?.bpm ?? 120;
  return { bpm: best, candidates: local.slice(0, 5).map((c) => c.bpm) };
}

/** Onset strength at a fractional frame (linear interpolation). */
function at(nov: Float32Array, f: number): number {
  if (f < 0 || f >= nov.length - 1) return 0;
  const i = Math.floor(f);
  const k = f - i;
  return nov[i]! * (1 - k) + nov[i + 1]! * k;
}

/** How well a 1/16 grid (beat period p frames, first beat at t0, `n` beats) sits on the onsets. Beats weigh most,
    then the "&", then the "e" and "a": the grid locks onto the beat, not onto a busy off-beat line. */
const W16 = [1, 0.35, 0.6, 0.35];
function comb(nov: Float32Array, t0: number, p: number, from: number, to: number): number {
  let s = 0;
  for (let i = from * 4; i < to * 4; i++) {
    const f = t0 + (i * p) / 4;
    if (f >= nov.length) break;
    if (f >= 0) s += W16[i & 3]! * at(nov, f);
  }
  return s;
}

/**
 * Beat times, in frames. A sheet has one tempo, so the grid is first fitted as a whole: the period (within 3 % of
 * the estimate) and the phase that put the most onset strength on the 1/16 grid. Then each stretch of 8 beats may
 * slide by less than half a 1/16 to follow a drummer who drifts; it can never slip onto the off-beats.
 */
export function fitGrid(nov: Float32Array, fps: number, bpm: number): number[] {
  const n = nov.length;
  const p0 = (60 * fps) / bpm;
  if (n < p0 * 2) return [];
  /* every period (steps of 0.05 %), the phase at whole frames first; then the best three (period, phase) pairs
     refined: the period in steps of 0.005 % and the phase at quarter frames around them (the score changes smoothly
     with both, so the fine search only sharpens the coarse one). The fine period matters on long sections: at 0.05 %
     the last beats of ten minutes at 240 BPM would sit a whole 1/16 off. */
  type Fit = { s: number; p: number; t0: number };
  const top: Fit[] = [];
  const note = (f: Fit): void => {
    if (top.length === 3 && f.s <= top[2]!.s) return;
    top.push(f);
    top.sort((a, b) => b.s - a.s);
    if (top.length > 3) top.pop();
  };
  for (let r = 0.97; r <= 1.03 + 1e-9; r += 0.0005) {
    const p = p0 * r;
    const beats = Math.floor(n / p);
    for (let t0 = 0; t0 < p; t0 += 1) note({ s: comb(nov, t0, p, 0, beats + 1), p, t0 });
  }
  let best = -Infinity;
  let P = p0;
  let T0 = 0;
  for (const c of top) {
    for (let dr = -0.0005; dr <= 0.0005 + 1e-9; dr += 0.00005) {
      const p = c.p * (1 + dr);
      const beats = Math.floor(n / p);
      for (let t0 = Math.max(0, c.t0 - 1); t0 <= c.t0 + 1 && t0 < p; t0 += 0.25) {
        const sc = comb(nov, t0, p, 0, beats + 1);
        if (sc > best) {
          best = sc;
          P = p;
          T0 = t0;
        }
      }
    }
  }
  const count = Math.floor((n - 1 - T0) / P) + 1;
  /* drift: best offset of each 8-beat window (hop 4), within ±1/8 beat, smoothed */
  const lim = P / 8;
  const centres: number[] = [];
  const offs: number[] = [];
  for (let w = 0; w < count; w += 4) {
    let bo = 0;
    let bs = -Infinity;
    for (let d = -lim; d <= lim; d += 0.25) {
      const sc = comb(nov, T0 + d, P, w, Math.min(count, w + 8)) - 1e-3 * Math.abs(d);
      if (sc > bs) {
        bs = sc;
        bo = d;
      }
    }
    centres.push(w + 4);
    offs.push(bo);
  }
  const smooth = offs.map((_, i) => {
    const a = offs.slice(Math.max(0, i - 1), i + 2).sort((x, y) => x - y);
    return a[a.length >> 1]!;
  });
  const offAt = (i: number): number => {
    if (!centres.length) return 0;
    if (i <= centres[0]!) return smooth[0]!;
    for (let k = 1; k < centres.length; k++) {
      if (i <= centres[k]!) {
        const f = (i - centres[k - 1]!) / (centres[k]! - centres[k - 1]!);
        return smooth[k - 1]! * (1 - f) + smooth[k]! * f;
      }
    }
    return smooth[smooth.length - 1]!;
  };
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(T0 + i * P + offAt(i));
  /* drop the beats before the music starts and after it ends */
  const active = (f: number): boolean => {
    let m = 0;
    for (let k = Math.floor(f - P / 2); k < f + P / 2; k++) m = Math.max(m, nov[k] ?? 0);
    return m > 0.05;
  };
  let a = 0;
  let z = out.length - 1;
  while (a <= z && !active(out[a]!)) a++;
  while (z >= a && !active(out[z]!)) z--;
  return out.slice(a, z + 1);
}

/**
 * How much the harmony changes around each moment: the sustained (non-drum) part of the spectrum, 60–2500 Hz,
 * averaged over the 0.35 s before and after, and the difference between the two. Chords tend to change on the first
 * beat of a bar, which helps tell beat 1 from beat 3 when kick and snare look the same on both. Downsampled by 4.
 */
export function harmonicChange(raw: Spec, perc: Spec): { fps: number; values: Float32Array } {
  const { frames, bands, data, centres, fps } = raw;
  const sel: number[] = [];
  for (let b = 0; b < bands; b++) if (centres[b]! >= 60 && centres[b]! < 2500) sel.push(b);
  const nb = sel.length;
  const g = 100 / (maxOf(data) || 1);
  /* cumulative sums per band of log-compressed harmonic energy */
  const cum = new Float64Array((frames + 1) * nb);
  for (let t = 0; t < frames; t++) {
    for (let j = 0; j < nb; j++) {
      const b = sel[j]!;
      const h = Math.max(0, data[t * bands + b]! - perc.data[t * bands + b]!);
      cum[(t + 1) * nb + j] = cum[t * nb + j]! + Math.log1p(g * h);
    }
  }
  const w = Math.max(2, Math.round(0.35 * fps));
  const step = 4;
  const n = Math.floor(frames / step);
  const values = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const t = k * step;
    const a0 = Math.max(0, t - w);
    const a1 = Math.min(frames, t + w);
    if (t - a0 < 2 || a1 - t < 2) continue;
    let diff = 0;
    let tot = 0;
    for (let j = 0; j < nb; j++) {
      const before = (cum[t * nb + j]! - cum[a0 * nb + j]!) / (t - a0);
      const after = (cum[a1 * nb + j]! - cum[t * nb + j]!) / (a1 - t);
      diff += Math.abs(after - before);
      tot += after + before;
    }
    values[k] = tot > 0 ? diff / tot : 0;
  }
  return { fps: fps / step, values };
}
