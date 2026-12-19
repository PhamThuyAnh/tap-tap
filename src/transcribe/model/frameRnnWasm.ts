/* The same network as frameRnn.ts, run by the WebAssembly SIMD kernels (kernels.c): about 7× faster than the plain
   TypeScript version, identical output to ~1e-6. All buffers live in the module's memory; only the model input goes
   in and the activations come out. */
import { type ModelInput } from './features';
import { CLASSES, type Activations, type Projection, type Weights } from './frameRnn';
import { KERNELS_WASM } from './kernelsWasm';

interface Kernels {
  memory: WebAssembly.Memory;
  heapBase: number;
  gemm(a: number, m: number, k: number, b: number, n: number, c: number): void;
  fill_rows(dst: number, n: number, row: number, len: number): void;
  conv3x3(
    x: number,
    rows: number,
    f: number,
    ci: number,
    k: number,
    bias: number,
    scale: number,
    shift: number,
    co: number,
    y: number,
    lo: number,
    hi: number,
    patch: number,
    acc: number,
  ): void;
  pool3(x: number, rows: number, f: number, c: number, y: number): void;
  sigmoid(x: number, n: number): void;
  gru(xp: number, n: number, reverse: number, rk: number, rb: number, out: number, stride: number, col: number): void;
}

function load(): Kernels | null {
  try {
    if (typeof WebAssembly !== 'object' || typeof atob !== 'function') return null;
    const bin = atob(KERNELS_WASM);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    /* false where WebAssembly SIMD is missing (Safari before 16.4, very old Chrome/Firefox) */
    if (!WebAssembly.validate(bytes)) return null;
    const e = new WebAssembly.Instance(new WebAssembly.Module(bytes), {}).exports as unknown as Kernels & {
      __heap_base: WebAssembly.Global;
    };
    /* the exports object is frozen: copy what is needed */
    return {
      memory: e.memory,
      heapBase: e.__heap_base.value as number,
      gemm: e.gemm,
      fill_rows: e.fill_rows,
      conv3x3: e.conv3x3,
      pool3: e.pool3,
      sigmoid: e.sigmoid,
      gru: e.gru,
    };
  } catch {
    return null;
  }
}

const H = 60;
const G = 3 * H;
const BINS = 84;
const CHUNK = 128;

export interface WasmRunner {
  /** the convolutional part for frames [t0, t1) of T (see Projection) */
  project(
    w: Weights,
    input: ModelInput,
    t0: number,
    t1: number,
    T: number,
    onProgress?: (p: number) => void,
  ): Projection;
  /** the recurrent part and the output layer over a projection */
  recur(w: Weights, p: Projection, onProgress?: (p: number) => void): Activations;
  run(w: Weights, input: ModelInput, t0: number, t1: number, T: number, onProgress?: (p: number) => void): Activations;
}

/** The WebAssembly runner, or null where this browser cannot run it (then use runModelJs). */
export function wasmRunner(): WasmRunner | null {
  const k = load();
  if (!k) return null;
  let top = 0;
  const alloc = (floats: number): number => {
    const at = top;
    top = (top + floats * 4 + 15) & ~15;
    if (top > k.memory.buffer.byteLength) k.memory.grow(Math.ceil((top - k.memory.buffer.byteLength) / 65536));
    return at;
  };
  const heap = (): Float32Array => new Float32Array(k.memory.buffer);
  /* weights stay in memory between runs (one model at a time) */
  let loaded: Weights | null = null;
  let afterWeights = 0;
  let wp: {
    conv: Array<{ ci: number; co: number; k: number; bias: number; scale: number; shift: number }>;
    gru: Array<Record<'fw' | 'bw', { k: number; rk: number; bias: number; rbias: number }>>;
    out: { k: number; bias: number };
  } | null = null;
  const put = (a: Float32Array): number => {
    const at = alloc(a.length);
    heap().set(a, at >> 2);
    return at;
  };
  const loadWeights = (w: Weights): void => {
    if (loaded === w) return;
    top = (k.heapBase + 15) & ~15;
    wp = {
      conv: w.conv.map((c) => ({
        ci: c.ci,
        co: c.co,
        k: put(c.k),
        bias: put(c.bias),
        scale: put(c.scale),
        shift: put(c.shift),
      })),
      gru: w.gru.map((g) => ({
        fw: { k: put(g.fw.k), rk: put(g.fw.rk), bias: put(g.fw.bias), rbias: put(g.fw.rbias) },
        bw: { k: put(g.bw.k), rk: put(g.bw.rk), bias: put(g.bw.bias), rbias: put(g.bw.rbias) },
      })),
      out: { k: put(w.out.k), bias: put(w.out.bias) },
    };
    loaded = w;
    afterWeights = top;
  };

  const project: WasmRunner['project'] = (w, input, t0, t1, T, onProgress) => {
    loadWeights(w);
    const p = wp!;
    top = afterWeights;
    const n = t1 - t0;
    const rows = CHUNK + 8;
    const F2 = 28;
    const x = alloc(rows * BINS);
    const y1 = alloc((rows - 2) * BINS * 32);
    const y2 = alloc((rows - 4) * BINS * 32);
    const p1 = alloc((rows - 4) * F2 * 32);
    const y3 = alloc((rows - 6) * F2 * 64);
    const y4 = alloc((rows - 8) * F2 * 64);
    const p2 = alloc(CHUNK * 640);
    const patch = alloc(BINS * 9 * 32);
    const acc = alloc(BINS * 64);
    const fw = alloc(n * G);
    const bw = alloc(n * G);
    const conv = (i: number, src: number, r: number, f: number, dst: number, t: number): void => {
      /* output row j is track frame t + j; frames outside [0, T) are this layer's zero padding */
      const c = p.conv[i]!;
      const lo = Math.max(0, -t);
      const hi = Math.min(r - 2, T - t);
      k.conv3x3(src, r, f, c.ci, c.k, c.bias, c.scale, c.shift, c.co, dst, lo, hi, patch, acc);
    };
    const g0 = p.gru[0]!;
    for (let c0 = t0; c0 < t1; c0 += CHUNK) {
      const c1 = Math.min(t1, c0 + CHUNK);
      const r = c1 - c0 + 8;
      const mem = heap();
      mem.fill(0, x >> 2, (x >> 2) + r * BINS);
      for (let j = 0; j < r; j++) {
        const t = c0 - 4 + j;
        const row = t - input.offset;
        if (t >= 0 && t < T && row >= 0 && row < input.frames)
          mem.set(input.data.subarray(row * BINS, (row + 1) * BINS), (x >> 2) + j * BINS);
      }
      conv(0, x, r, BINS, y1, c0 - 3);
      conv(1, y1, r - 2, BINS, y2, c0 - 2);
      k.pool3(y2, r - 4, BINS, 32, p1);
      conv(2, p1, r - 4, F2, y3, c0 - 1);
      conv(3, y3, r - 6, F2, y4, c0);
      k.pool3(y4, r - 8, F2, 64, p2);
      const m = c1 - c0;
      const at = (c0 - t0) * G * 4;
      k.fill_rows(fw + at, m, g0.fw.bias, G);
      k.fill_rows(bw + at, m, g0.bw.bias, G);
      k.gemm(p2, m, 640, g0.fw.k, G, fw + at);
      k.gemm(p2, m, 640, g0.bw.k, G, bw + at);
      onProgress?.((c1 - t0) / n);
    }
    const mem = heap();
    return { frames: n, fw: mem.slice(fw >> 2, (fw >> 2) + n * G), bw: mem.slice(bw >> 2, (bw >> 2) + n * G) };
  };
  const recur: WasmRunner['recur'] = (w, proj, onProgress) => {
    loadWeights(w);
    const p = wp!;
    top = afterWeights;
    const n = proj.frames;
    const fw = alloc(n * G);
    const bw = alloc(n * G);
    const seqA = alloc(n * 2 * H);
    const seqB = alloc(n * 2 * H);
    const out = alloc(n * CLASSES.length);
    heap().set(proj.fw.subarray(0, n * G), fw >> 2);
    heap().set(proj.bw.subarray(0, n * G), bw >> 2);
    const g0 = p.gru[0]!;
    k.gru(fw, n, 0, g0.fw.rk, g0.fw.rbias, seqA, 2 * H, 0);
    k.gru(bw, n, 1, g0.bw.rk, g0.bw.rbias, seqA, 2 * H, H);
    let src = seqA;
    let dst = seqB;
    for (let l = 1; l < p.gru.length; l++) {
      const g = p.gru[l]!;
      k.fill_rows(fw, n, g.fw.bias, G);
      k.fill_rows(bw, n, g.bw.bias, G);
      k.gemm(src, n, 2 * H, g.fw.k, G, fw);
      k.gemm(src, n, 2 * H, g.bw.k, G, bw);
      k.gru(fw, n, 0, g.fw.rk, g.fw.rbias, dst, 2 * H, 0);
      k.gru(bw, n, 1, g.bw.rk, g.bw.rbias, dst, 2 * H, H);
      [src, dst] = [dst, src];
      onProgress?.(l / p.gru.length);
    }
    const C = CLASSES.length;
    k.fill_rows(out, n, p.out.bias, C);
    k.gemm(src, n, 2 * H, p.out.k, C, out);
    k.sigmoid(out, n * C);
    const data = heap().slice(out >> 2, (out >> 2) + n * C);
    onProgress?.(1);
    return { frames: n, data };
  };
  return {
    project,
    recur,
    run: (w, input, t0, t1, T, onProgress) =>
      recur(
        w,
        project(w, input, t0, t1, T, (q) => onProgress?.(0.85 * q)),
        (q) => onProgress?.(0.85 + 0.15 * q),
      ),
  };
}
