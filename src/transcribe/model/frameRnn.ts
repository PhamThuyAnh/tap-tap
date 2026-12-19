/* ADTOF "Frame_RNN" (Zehren, Alunno & Bientinesi, Signals 2023; weights CC BY-NC-SA 4.0, see
   public/models/adtof/README.md): a small convolutional + recurrent network that hears a full mix and gives, for
   every 10 ms frame, how likely an onset of each of 5 drums is: kick, snare, toms, hi-hat, cymbals (crash + ride).
   About 450 000 weights (1.8 MB). Plain TypeScript, no ML library: two conv blocks (conv-ReLU-BN ×2, max-pool over
   frequency), three bidirectional GRU layers, a sigmoid output. Same arithmetic as the original Keras model. */
import { type ModelInput } from './features';
import { jsGemm } from './gemm';

export const CLASSES = ['kick', 'snare', 'toms', 'hihat', 'cymbals'] as const;
export type ModelClass = (typeof CLASSES)[number];

const MAGIC = 'ADTOFv1\0';
const H = 60;
const CONV = [
  [1, 32],
  [32, 32],
  [32, 64],
  [64, 64],
] as const;
const GRU_IN = [640, 120, 120];

interface Conv {
  ci: number;
  co: number;
  /** [time 3][freq 3][in][out] */
  k: Float32Array;
  bias: Float32Array;
  scale: Float32Array;
  shift: Float32Array;
}
interface GruDir {
  /** [in][3H], gates z, r, h */
  k: Float32Array;
  /** [H][3H] */
  rk: Float32Array;
  bias: Float32Array;
  rbias: Float32Array;
}
export interface Weights {
  conv: Conv[];
  gru: Array<{ inputs: number; fw: GruDir; bw: GruDir }>;
  out: { k: Float32Array; bias: Float32Array };
}

/** Parses public/models/adtof/frame_rnn.bin (see scripts/models/adtof_convert.py). */
export function parseWeights(buf: ArrayBuffer): Weights {
  const head = new TextDecoder().decode(new Uint8Array(buf, 0, 8));
  if (head !== MAGIC) throw new Error('model-file');
  const all = new Float32Array(buf, 8, (buf.byteLength - 8) >> 2);
  let p = 0;
  const take = (n: number): Float32Array => {
    if (p + n > all.length) throw new Error('model-file');
    const v = all.subarray(p, p + n);
    p += n;
    return v;
  };
  const conv = CONV.map(([ci, co]) => ({
    ci,
    co,
    k: take(9 * ci * co),
    bias: take(co),
    scale: take(co),
    shift: take(co),
  }));
  const dir = (inputs: number): GruDir => ({
    k: take(inputs * 3 * H),
    rk: take(H * 3 * H),
    bias: take(3 * H),
    rbias: take(3 * H),
  });
  const gru = GRU_IN.map((inputs) => ({ inputs, fw: dir(inputs), bw: dir(inputs) }));
  const out = { k: take(2 * H * CLASSES.length), bias: take(CLASSES.length) };
  if (p !== all.length) throw new Error('model-file');
  return { conv, gru, out };
}

/**
 * One conv-ReLU-BN layer (3 × 3, "same" padding) for output rows [r0, r1) of a [rows][f][ci] input whose row 0 is
 * time t0. Rows outside [0, T) are the zero padding of this layer's input, as in the whole-track model.
 */
function convLayer(
  L: Conv,
  x: Float32Array,
  xRows: number,
  f: number,
  outRows: number,
  rowOffset: number,
  validFrom: number,
  validTo: number,
): Float32Array {
  const { ci, co, k, bias, scale, shift } = L;
  const y = new Float32Array(outRows * f * co);
  const R = 9 * ci;
  const patch = new Float32Array(f * R);
  const acc = new Float32Array(f * co);
  for (let r = 0; r < outRows; r++) {
    const t = r + rowOffset;
    if (t < validFrom || t >= validTo) continue;
    patch.fill(0);
    for (let kt = 0; kt < 3; kt++) {
      const xr = r + kt;
      if (xr < 0 || xr >= xRows) continue;
      const tIn = t + kt - 1;
      if (tIn < validFrom || tIn >= validTo) continue;
      const rowBase = xr * f * ci;
      for (let ff = 0; ff < f; ff++) {
        const pBase = ff * R + kt * 3 * ci;
        for (let kf = 0; kf < 3; kf++) {
          const fin = ff + kf - 1;
          if (fin < 0 || fin >= f) continue;
          const src = rowBase + fin * ci;
          const dst = pBase + kf * ci;
          for (let c = 0; c < ci; c++) patch[dst + c] = x[src + c]!;
        }
      }
    }
    for (let ff = 0; ff < f; ff++) acc.set(bias, ff * co);
    jsGemm(patch, f, R, k, co, acc);
    const o = r * f * co;
    for (let ff = 0; ff < f; ff++) {
      for (let c = 0; c < co; c++) {
        const v = acc[ff * co + c]!;
        y[o + ff * co + c] = (v > 0 ? v : 0) * scale[c]! + shift[c]!;
      }
    }
  }
  return y;
}

/** Max over 3 frequency bins, stride 3, TensorFlow "same" padding (padded cells are ignored). */
function pool(x: Float32Array, rows: number, f: number, c: number): { y: Float32Array; f: number } {
  const fo = Math.ceil(f / 3);
  const pad = Math.max(0, (fo - 1) * 3 + 3 - f) >> 1;
  const y = new Float32Array(rows * fo * c);
  for (let r = 0; r < rows; r++) {
    for (let j = 0; j < fo; j++) {
      const a = Math.max(0, j * 3 - pad);
      const b = Math.min(f, j * 3 - pad + 3);
      const o = (r * fo + j) * c;
      for (let ch = 0; ch < c; ch++) {
        let m = -Infinity;
        for (let i = a; i < b; i++) m = Math.max(m, x[(r * f + i) * c + ch]!);
        y[o + ch] = m;
      }
    }
  }
  return { y, f: fo };
}

const CHUNK = 128;

/**
 * The convolutional part for frames [t0, t1) of a track of T frames, folded straight into the first GRU layer's
 * input projections (so the 640 features per frame are never all held at once). Returns x·K + b for both directions.
 */
function cnnProjected(w: Weights, input: ModelInput, t0: number, t1: number, T: number): [Float32Array, Float32Array] {
  const n = t1 - t0;
  const G = 3 * H;
  const fw = new Float32Array(n * G);
  const bw = new Float32Array(n * G);
  const { fw: dF, bw: dB } = w.gru[0]!;
  for (let i = 0; i < n; i++) {
    fw.set(dF.bias, i * G);
    bw.set(dB.bias, i * G);
  }
  const F0 = input.bins;
  for (let c0 = t0; c0 < t1; c0 += CHUNK) {
    const c1 = Math.min(t1, c0 + CHUNK);
    /* input rows c0-4 … c1+4: each 3 × 3 conv takes one row of context on either side */
    const rows = c1 - c0 + 8;
    const x = new Float32Array(rows * F0);
    for (let r = 0; r < rows; r++) {
      const t = c0 - 4 + r;
      const row = t - input.offset;
      if (t >= 0 && t < T && row >= 0 && row < input.frames)
        x.set(input.data.subarray(row * F0, (row + 1) * F0), r * F0);
    }
    let y = convLayer(w.conv[0]!, x, rows, F0, rows - 2, c0 - 3, 0, T);
    y = convLayer(w.conv[1]!, y, rows - 2, F0, rows - 4, c0 - 2, 0, T);
    const p1 = pool(y, rows - 4, F0, 32);
    y = convLayer(w.conv[2]!, p1.y, rows - 4, p1.f, rows - 6, c0 - 1, 0, T);
    y = convLayer(w.conv[3]!, y, rows - 6, p1.f, rows - 8, c0, 0, T);
    const p2 = pool(y, rows - 8, p1.f, 64);
    /* p2.y is [c1-c0][10][64] = [frames][640] in Keras' flatten order (frequency, then channel) */
    const m = c1 - c0;
    jsGemm(p2.y, m, 640, dF.k, G, fw.subarray((c0 - t0) * G, (c1 - t0) * G));
    jsGemm(p2.y, m, 640, dB.k, G, bw.subarray((c0 - t0) * G, (c1 - t0) * G));
  }
  return [fw, bw];
}

const sigmoid = (v: number): number => 1 / (1 + Math.exp(-v));

/** One GRU direction over n frames of precomputed input projections xp ([n][3H], bias included). */
function gruRun(d: GruDir, xp: Float32Array, n: number, reverse: boolean, out: Float32Array, outCol: number): void {
  const G = 3 * H;
  const h = new Float32Array(H);
  const rec = new Float32Array(G);
  const { rk, rbias } = d;
  for (let s = 0; s < n; s++) {
    const t = reverse ? n - 1 - s : s;
    rec.set(rbias);
    for (let k = 0; k < H; k++) {
      const hv = h[k]!;
      if (hv === 0) continue;
      const base = k * G;
      for (let j = 0; j < G; j++) rec[j]! += hv * rk[base + j]!;
    }
    const xb = t * G;
    const ob = t * 2 * H + outCol;
    for (let j = 0; j < H; j++) {
      const z = sigmoid(xp[xb + j]! + rec[j]!);
      const r = sigmoid(xp[xb + H + j]! + rec[H + j]!);
      const hh = Math.tanh(xp[xb + 2 * H + j]! + r * rec[2 * H + j]!);
      const v = z * h[j]! + (1 - z) * hh;
      h[j] = v;
      out[ob + j] = v;
    }
  }
}

export interface Activations {
  frames: number;
  /** [frame][5] onset probabilities, order of CLASSES */
  data: Float32Array;
}

/**
 * What the convolutional part hands the recurrent part: for each frame, the first GRU layer's input projections
 * (bias included) of both directions, [frames][3H] each. Local to the frame (4 frames of context), so slices of a
 * track can be projected separately and joined; the recurrence then runs over the joined rows.
 */
export interface Projection {
  frames: number;
  fw: Float32Array;
  bw: Float32Array;
}

/** Joins projections of consecutive frames. */
export function joinProjections(parts: readonly Projection[]): Projection {
  const G = 3 * H;
  const frames = parts.reduce((a, p) => a + p.frames, 0);
  const fw = new Float32Array(frames * G);
  const bw = new Float32Array(frames * G);
  let at = 0;
  for (const p of parts) {
    fw.set(p.fw.subarray(0, p.frames * G), at * G);
    bw.set(p.bw.subarray(0, p.frames * G), at * G);
    at += p.frames;
  }
  return { frames, fw, bw };
}

/** Rows [from, to) of a projection (a copy). */
export function sliceProjection(p: Projection, from: number, to: number): Projection {
  const G = 3 * H;
  return { frames: to - from, fw: p.fw.slice(from * G, to * G), bw: p.bw.slice(from * G, to * G) };
}

/**
 * The convolutional part for frames [t0, t1) of a track of T frames. `input` must hold at least those frames plus 4
 * on each side (fewer at the track's ends). onProgress gets 0…1.
 */
export function projectJs(
  w: Weights,
  input: ModelInput,
  t0 = input.offset,
  t1 = input.offset + input.frames,
  T = input.offset + input.frames,
  onProgress?: (p: number) => void,
): Projection {
  const n = t1 - t0;
  const G = 3 * H;
  const CN = 512;
  /* the CNN is ~90 % of the work: run it in slices so progress can be reported */
  const fw = new Float32Array(n * G);
  const bw = new Float32Array(n * G);
  for (let s = 0; s < n; s += CN) {
    const e = Math.min(n, s + CN);
    const [a, b] = cnnProjected(w, input, t0 + s, t0 + e, T);
    fw.set(a, s * G);
    bw.set(b, s * G);
    onProgress?.(e / n);
  }
  return { frames: n, fw, bw };
}

/** The recurrent part and the output layer over a projection: onset probabilities per frame. onProgress gets 0…1. */
export function recurJs(w: Weights, p: Projection, onProgress?: (p: number) => void): Activations {
  const n = p.frames;
  const G = 3 * H;
  const { fw, bw } = p;
  let seq = new Float32Array(n * 2 * H);
  gruRun(w.gru[0]!.fw, fw, n, false, seq, 0);
  gruRun(w.gru[0]!.bw, bw, n, true, seq, H);
  for (let l = 1; l < w.gru.length; l++) {
    const { fw: dF, bw: dB } = w.gru[l]!;
    const xf = new Float32Array(n * G);
    const xb = new Float32Array(n * G);
    for (let i = 0; i < n; i++) {
      xf.set(dF.bias, i * G);
      xb.set(dB.bias, i * G);
    }
    jsGemm(seq, n, 2 * H, dF.k, G, xf);
    jsGemm(seq, n, 2 * H, dB.k, G, xb);
    const next = new Float32Array(n * 2 * H);
    gruRun(dF, xf, n, false, next, 0);
    gruRun(dB, xb, n, true, next, H);
    seq = next;
    onProgress?.(l / w.gru.length);
  }
  const C = CLASSES.length;
  const data = new Float32Array(n * C);
  for (let i = 0; i < n; i++) data.set(w.out.bias, i * C);
  jsGemm(seq, n, 2 * H, w.out.k, C, data);
  for (let i = 0; i < data.length; i++) data[i] = sigmoid(data[i]!);
  onProgress?.(1);
  return { frames: n, data };
}

/**
 * Runs the model on frames [t0, t1) of a track of T frames. `input` must hold at least those frames plus 4 on each
 * side (fewer at the track's ends). onProgress gets 0…1.
 */
export function runModelJs(
  w: Weights,
  input: ModelInput,
  t0 = input.offset,
  t1 = input.offset + input.frames,
  T = input.offset + input.frames,
  onProgress?: (p: number) => void,
): Activations {
  const p = projectJs(w, input, t0, t1, T, (q) => onProgress?.(0.9 * q));
  return recurJs(w, p, (q) => onProgress?.(0.9 + 0.1 * q));
}
