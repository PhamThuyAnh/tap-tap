/* "High accuracy" analysis: the ADTOF model finds the drum hits; the beat grid and bar 1 come from the same
   rhythm code as the DSP mode, fed with the model's own spectrogram (and, for the tempo, its onset curve).
   Pure: no DOM, no Web Audio, so it runs in the Worker and in the evaluation scripts alike. */
import { type Analysis } from '../analyze';
import { type DrumClass, type DrumHit } from '../detect';
import { percussive, type Spec } from '../dsp';
import { estimateTempo, fitGrid, harmonicChange } from '../rhythm';
import { filterbank, MODEL_FPS, MODEL_SR, modelFeatures, type ModelInput } from './features';
import { CLASSES, type Activations, type Weights } from './frameRnn';
import { runModel } from './run';
import { pickPeaks, type Peak } from './peaks';

/** The review's default sensitivity (quantize.ts): a hit ADTOF itself would write gets exactly this strength. */
export const MODEL_STRENGTH_UNIT = 0.2;
/** Weakest candidate kept, in multiples of ADTOF's threshold (what the most sensitive slider position can show). */
export const MODEL_FLOOR = 0.15;

export type ModelProgress = (stage: 'features' | 'model' | 'rhythm', p: number) => void;

/** Whole analysis of a mono signal at MODEL_SR. `act` may be passed in when the model ran elsewhere (in workers). */
export function analyzeModel(
  samples: Float32Array,
  weights: Weights | null,
  onProgress?: ModelProgress,
  precomputed?: { input: ModelInput; act: Activations },
): Analysis {
  onProgress?.('features', 0);
  const input = precomputed?.input ?? modelFeatures(samples);
  const act =
    precomputed?.act ?? runModel(weights!, input, 0, input.frames, input.frames, (p) => onProgress?.('model', p));
  onProgress?.('rhythm', 0);
  return fromActivations(samples.length / MODEL_SR, input, act);
}

/**
 * Beats and hits from the model input (spectrogram) and the activations. `percData` (the percussive part of the
 * linear spectrogram, see percussiveOf) may come precomputed from the Workers that ran the model.
 */
export function fromActivations(
  duration: number,
  input: ModelInput,
  act: Activations,
  percData?: Float32Array,
): Analysis {
  const spec = linearSpec(input);
  const perc = percData ? { ...spec, data: percData } : percussive(spec);
  /* tempo: the model's onset curve (kick, snare, hi-hat weigh most) is far cleaner than spectral flux on a full mix */
  const nov = onsetCurve(act);
  const tempo = estimateTempo(nov, MODEL_FPS);
  const beats = fitGrid(nov, MODEL_FPS, tempo.bpm).map((f) => f / MODEL_FPS);
  const harm = harmonicChange(spec, perc);
  const peaks = pickPeaks(act.data, act.frames, MODEL_FLOOR);
  const hits = toHits(peaks, spec, tempo.bpm);
  return { duration, bpm: tempo.bpm, candidates: tempo.candidates, beats, hits, harm, source: 'model' };
}

/** The percussive part (median-filter separation, dsp.ts) of rows [from, to) of the model input's linear spectrogram. */
export function percussiveOf(input: ModelInput, from: number, to: number): Float32Array {
  const p = percussive(linearSpec(input));
  return p.data.slice((from - input.offset) * input.bins, (to - input.offset) * input.bins);
}

/** The model's log spectrogram back to linear magnitudes, as a Spec for the rhythm code. */
function linearSpec(input: ModelInput): Spec {
  const data = new Float32Array(input.data.length);
  for (let i = 0; i < data.length; i++) data[i] = Math.pow(10, input.data[i]!) - 1;
  return { data, frames: input.frames, bands: input.bins, fps: MODEL_FPS, centres: filterbank().centres };
}

const CURVE_WEIGHT = [1, 1, 0.5, 0.6, 0.4];
/** Sum of the class activations' rises (weighted), minus a local mean, peak 1: an onset curve for the tempo. */
export function onsetCurve(act: Activations): Float32Array {
  const C = CLASSES.length;
  const n = act.frames;
  const out = new Float32Array(n);
  for (let t = 1; t < n; t++) {
    let s = 0;
    for (let c = 0; c < C; c++) {
      const d = act.data[t * C + c]! - act.data[(t - 1) * C + c]!;
      if (d > 0) s += CURVE_WEIGHT[c]! * d;
    }
    out[t] = s;
  }
  let m = 0;
  for (let t = 0; t < n; t++) m = Math.max(m, out[t]!);
  if (m > 0) for (let t = 0; t < n; t++) out[t]! /= m;
  return out;
}

/* bands for each drum's level (for accents and ghost notes) and the tom pitch */
const LEVEL_BANDS: Record<string, [number, number]> = {
  kick: [30, 120],
  snare: [150, 6000],
  toms: [60, 500],
  hihat: [6000, 16000],
  cymbals: [4000, 16000],
};

/** How much the band range rose at frame t (sum over its bands of the rise from the 3 frames before to the 3 after). */
function rise(s: Spec, t: number, lo: number, hi: number): { amount: number; centroid: number } {
  let amount = 0;
  let weighted = 0;
  for (let b = 0; b < s.bands; b++) {
    const f = s.centres[b]!;
    if (f < lo || f >= hi) continue;
    let before = 0;
    let after = 0;
    for (let k = 1; k <= 3; k++) {
      const p = t - k;
      const q = t + k - 1;
      before = Math.max(before, p >= 0 ? s.data[p * s.bands + b]! : 0);
      after = Math.max(after, q < s.frames ? s.data[q * s.bands + b]! : 0);
    }
    const d = Math.max(0, after - before);
    amount += d;
    weighted += d * Math.log2(f);
  }
  return { amount, centroid: amount > 0 ? Math.pow(2, weighted / amount) : 0 };
}

/** Model peaks → the app's drum hits: lanes, strength (for the slider), level (accents), open hi-hats, tom pitch. */
function toHits(peaks: Peak[], s: Spec, bpm: number): DrumHit[] {
  const hits: DrumHit[] = [];
  const toms: Array<{ hit: DrumHit; pitch: number }> = [];
  const cymbals: DrumHit[] = [];
  const hiAt = (k: number): number => {
    if (k < 0 || k >= s.frames) return 0;
    let v = 0;
    for (let b = 0; b < s.bands; b++) if (s.centres[b]! >= 6000) v += s.data[k * s.bands + b]!;
    return v;
  };
  for (const p of peaks) {
    const [lo, hi] = LEVEL_BANDS[p.cls]!;
    const r = rise(s, p.frame, lo, hi);
    const cls: DrumClass = p.cls === 'toms' ? 'tom1' : p.cls === 'cymbals' ? 'crash' : p.cls;
    const hit: DrumHit = { t: p.frame / MODEL_FPS, cls, strength: MODEL_STRENGTH_UNIT * p.rel, level: r.amount };
    if (p.cls === 'hihat') {
      let peak = 0;
      for (let k = p.frame; k <= p.frame + 2; k++) peak = Math.max(peak, hiAt(k));
      let tail = Infinity;
      for (let k = p.frame + 5; k <= p.frame + 9; k++) tail = Math.min(tail, hiAt(k));
      hit.open = peak > 0 && tail / peak > 0.3;
    }
    if (p.cls === 'toms') toms.push({ hit, pitch: r.centroid });
    if (p.cls === 'cymbals') cymbals.push(hit);
    hits.push(hit);
  }
  assignToms(toms);
  assignCymbals(cymbals, 60 / bpm);
  /* an open hi-hat needs no cymbal at the same moment (a crash rings on in the same bands) */
  for (const h of hits)
    if (h.open && cymbals.some((c) => Math.abs(c.t - h.t) < 0.05 && c.strength >= MODEL_STRENGTH_UNIT)) h.open = false;
  return hits;
}

/**
 * The model says "a tom", not which: split the song's tom hits by pitch (gaps of at least a third of an octave
 * between sorted pitches) into up to three groups: highest = tom 1, lowest = floor tom, middle = tom 2.
 */
function assignToms(toms: Array<{ hit: DrumHit; pitch: number }>): void {
  const strong = toms.filter((x) => x.hit.strength >= MODEL_STRENGTH_UNIT && x.pitch > 0);
  if (!strong.length) return;
  const pitches = strong.map((x) => Math.log2(x.pitch)).sort((a, b) => a - b);
  const gaps = pitches
    .slice(1)
    .map((p, i) => ({ at: (p + pitches[i]!) / 2, size: p - pitches[i]! }))
    .filter((g) => g.size >= 1 / 3)
    .sort((a, b) => b.size - a.size)
    .slice(0, 2)
    .map((g) => g.at)
    .sort((a, b) => a - b);
  for (const x of toms) {
    const p = x.pitch > 0 ? Math.log2(x.pitch) : pitches[0]!;
    const group = gaps.filter((g) => p > g).length;
    if (gaps.length === 0) x.hit.cls = Math.pow(2, p) < 110 ? 'floor' : 'tom1';
    else if (gaps.length === 1) x.hit.cls = group === 0 ? 'floor' : 'tom1';
    else x.hit.cls = group === 0 ? 'floor' : group === 1 ? 'tom2' : 'tom1';
  }
}

/**
 * The model says "a cymbal", not which: a cymbal played in a run (two more within two beats around it) keeps time,
 * so it is the ride; a lone one marks a moment, so it is a crash.
 */
function assignCymbals(cymbals: DrumHit[], beat: number): void {
  const strong = cymbals.filter((c) => c.strength >= MODEL_STRENGTH_UNIT);
  for (const c of cymbals) {
    const around = strong.filter((o) => o !== c && Math.abs(o.t - c.t) <= 2 * beat).length;
    c.cls = around >= 2 ? 'ride' : 'crash';
  }
}
