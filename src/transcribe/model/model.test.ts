import fs from 'node:fs';
import path from 'node:path';
import { SAMPLE_SHEETS } from '@/data/presets';
import { score } from '../evaluate';
import { renderFixture } from '../fixtures';
import { defaultReview, toSheet } from '../quantize';
import { analyzeModel } from './analyzeModel';
import { filterbank, frameCount, MODEL_SR, modelFeatures, sampleRange } from './features';
import { CLASSES, joinProjections, parseWeights, sliceProjection, type Projection, type Weights } from './frameRnn';
import { pickPeaks } from './peaks';
import { modelEngine, projectModel, recurModel, runModel } from './run';

/* The drum model ("high accuracy" mode). Its accuracy on real recordings is measured by scripts/eval (MDB Drums);
   here: the arithmetic (both engines agree, slices join seamlessly), the peak picking, and an end-to-end run on the
   app's synth kit, which the model (trained on real drums) hears less well than real ones, hi-hats especially. */
const T = 60_000;
let W: Weights;
beforeAll(() => {
  const b = fs.readFileSync(path.join(process.cwd(), 'public/models/adtof/frame_rnn.bin'));
  W = parseWeights(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
});

function noise(frames: number, seed = 1): ReturnType<typeof modelFeatures> {
  let s = seed;
  const data = new Float32Array(frames * 84);
  for (let i = 0; i < data.length; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    data[i] = ((s >>> 8) / 16777216) * (i % 84 < 20 ? 1.5 : 0.6);
  }
  return { offset: 0, frames, bins: 84, data };
}

it('builds madmom’s 84-band filterbank, each filter normalised', () => {
  const fb = filterbank();
  expect(fb.weights).toHaveLength(84);
  for (const w of fb.weights) expect(w.reduce((a, v) => a + v, 0)).toBeCloseTo(1, 5);
  expect(fb.centres[0]).toBeCloseTo(43.07, 1);
  expect(fb.centres[83]).toBeGreaterThan(18000);
});

it('reads the weight file and refuses anything else', () => {
  expect(W.conv.map((c) => c.co)).toEqual([32, 32, 64, 64]);
  expect(W.gru).toHaveLength(3);
  expect(() => parseWeights(new ArrayBuffer(64))).toThrow('model-file');
});

it('the WebAssembly and TypeScript engines give the same activations', () => {
  expect(modelEngine()).toBe('wasm');
  const input = noise(300);
  const a = runModel(W, input);
  const b = runModel(W, input, undefined, undefined, undefined, undefined, 'js');
  expect(a.frames).toBe(300);
  let d = 0;
  for (let i = 0; i < a.data.length; i++) d = Math.max(d, Math.abs(a.data[i]! - b.data[i]!));
  expect(d).toBeLessThan(1e-4);
});

it('a slice computed from part of the signal matches the same frames of the whole', () => {
  const x = renderFixture(SAMPLE_SHEETS[3]!, MODEL_SR);
  const n = frameCount(x.length);
  const whole = modelFeatures(x);
  const [s0, s1] = sampleRange(100, n - 50);
  const part = modelFeatures(x.slice(s0, s1), 100, n - 50, s0);
  expect(part.offset).toBe(100);
  expect(Array.from(part.data.subarray(0, 84 * 20))).toEqual(Array.from(whole.data.subarray(100 * 84, 120 * 84)));
  /* the model on frames [104, n-54) of the slice equals the whole-track run there, but for the recurrent layers'
     missing context at the slice edges: compare away from them */
  const full = runModel(W, whole);
  const sub = runModel(W, part, 104, n - 54, n);
  const C = CLASSES.length;
  let d = 0;
  for (let t = 200; t < n - 200; t++)
    for (let c = 0; c < C; c++) d = Math.max(d, Math.abs(sub.data[(t - 104) * C + c]! - full.data[t * C + c]!));
  expect(d).toBeLessThan(0.05);
});

it('slices projected apart, then recurred between their neighbours’ rows, give the single run', () => {
  const T = 900;
  const input = noise(T, 2);
  const full = runModel(W, input);
  const cuts = [0, 300, 600, T];
  const parts = cuts.slice(1).map((t1, k) => projectModel(W, input, cuts[k]!, t1, T));
  const C = CLASSES.length;
  const diff = (warm: (k: number) => [Projection | null, Projection | null]): number => {
    let d = 0;
    parts.forEach((p, k) => {
      const [before, after] = warm(k);
      const all = recurModel(W, joinProjections([before, p, after].filter((q): q is Projection => !!q)));
      const b0 = before?.frames ?? 0;
      for (let t = 0; t < p.frames; t++)
        for (let c = 0; c < C; c++)
          d = Math.max(d, Math.abs(all.data[(b0 + t) * C + c]! - full.data[(cuts[k]! + t) * C + c]!));
    });
    return d;
  };
  /* with every other row as warm-up the split is exact; with 100 rows (1 s) of each neighbour it is close */
  expect(
    diff((k) => [k ? joinProjections(parts.slice(0, k)) : null, joinProjections(parts.slice(k + 1)) || null]),
  ).toBeLessThan(1e-4);
  const W100 = 100;
  expect(
    diff((k) => [
      k ? sliceProjection(parts[k - 1]!, parts[k - 1]!.frames - W100, parts[k - 1]!.frames) : null,
      k + 1 < parts.length ? sliceProjection(parts[k + 1]!, 0, W100) : null,
    ]),
  ).toBeLessThan(0.05);
});

it('picks one onset per bump, above the threshold, at its peak', () => {
  const n = 200;
  const act = new Float32Array(n * 5);
  const bump = (t: number, c: number, v: number): void => {
    act[t * 5 + c] = v;
    act[(t + 1) * 5 + c] = v * 0.6;
    act[(t - 1) * 5 + c] = v * 0.3;
  };
  bump(50, 0, 0.9); // kick, clear
  bump(52, 0, 0.5); // within 20 ms of the last: merged
  bump(100, 1, 0.1); // snare, under its threshold (0.24)
  bump(150, 3, 0.4); // hi-hat
  const p = pickPeaks(act, n);
  expect(p.map((x) => [x.frame, x.cls])).toEqual([
    [50, 'kick'],
    [150, 'hihat'],
  ]);
  expect(p[0]!.rel).toBeGreaterThan(3);
  /* a lower floor keeps the weak snare as a candidate for the sensitivity slider */
  expect(pickPeaks(act, n, 0.2).some((x) => x.cls === 'snare' && x.rel < 1)).toBe(true);
});

describe.each(SAMPLE_SHEETS.map((s) => [s.title, s] as const))('model on "%s"', (_title, sheet) => {
  it(
    'tempo, bars, kick and snare',
    () => {
      const a = analyzeModel(renderFixture(sheet, MODEL_SR, { humanise: true, band: 0.25 }), W);
      expect(a.source).toBe('model');
      const r = toSheet(a, defaultReview(), 'x');
      expect(Math.abs(r.doc.bpm - sheet.bpm)).toBeLessThanOrEqual(1);
      expect(r.doc.bars).toBe(sheet.bars);
      const sc = score(sheet, r.doc);
      expect(sc.f).toBeGreaterThan(0.6);
      expect(sc.lanes.kick!.f).toBeGreaterThan(0.95);
      expect(sc.lanes.snare!.f).toBeGreaterThan(0.9);
    },
    T,
  );
});

it('finds nothing in silence', () => {
  const a = analyzeModel(new Float32Array(MODEL_SR * 3), W);
  expect(a.hits.filter((h) => h.strength >= 0.2)).toEqual([]);
});
