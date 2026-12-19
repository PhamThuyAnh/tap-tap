/* "High accuracy" analysis: the ADTOF model finds the drum hits; the beat grid and bar 1 come from the same
   rhythm code as the DSP mode, fed with the model's own spectrogram (and, for the tempo, its onset curve).
   Pure: no DOM, no Web Audio, so it runs in the Worker and in the evaluation scripts alike. */
import { type Analysis } from '../analyze';
import { type DrumClass, type DrumHit } from '../detect';
import { percussive, type Spec } from '../dsp';
import { estimateTempo, fitGrid, harmonicChange } from '../rhythm';
import { MODEL_CLASS_FACTOR } from '../quantize';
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
  return fromActivations(samples.length / MODEL_SR, linearSpec(input), act, undefined, (p) =>
    onProgress?.('rhythm', p),
  );
}

/* Half or double? Autocorrelation cannot tell 83 from 166 BPM: a groove repeats every beat and every two beats alike,
   and the prior around 120 BPM sits between them. The snare can: in nearly every groove it plays the backbeat, two
   beats apart (2 and 4), and (almost) never on every beat. So when, at the double of the chosen tempo, most snares
   have another two beats later and next to none one beat later, the double is the tempo. Only the double is ever
   taken: at half the tempo a half-time groove (snare on 3) would look like a backbeat, and it must stay as it is. */
const OCTAVE_TOL = 0.04;
/** The tempo, or its double among the candidates when the snare's backbeat says so. */
export function resolveOctave(
  tempo: ReturnType<typeof estimateTempo>,
  peaks: Peak[],
  fps = MODEL_FPS,
): ReturnType<typeof estimateTempo> {
  const snare = peaks.filter((p) => p.cls === 'snare' && p.rel >= 1);
  if (snare.length < 4) return tempo;
  const double = tempo.candidates.find((c) => Math.abs(c / tempo.bpm - 2) < 2 * OCTAVE_TOL);
  if (double == null) return tempo;
  const beat = (60 * fps) / double;
  const tol = Math.max(3, beat / 8);
  /* how much snare (pairs of onsets, weighted) sits `lag` frames apart */
  const pairs = (lag: number): number => {
    let s = 0;
    for (let i = 0; i < snare.length; i++)
      for (let j = i + 1; j < snare.length; j++) {
        const d = snare[j]!.frame - snare[i]!.frame;
        if (d > lag + tol) break;
        if (d >= lag - tol) s += snare[i]!.value * snare[j]!.value;
      }
    return s;
  };
  let mass = 0;
  for (const s of snare) mass += s.value * s.value;
  const one = pairs(beat);
  const two = pairs(2 * beat);
  if (two < 0.4 * mass || one > 0.25 * two) return tempo;
  return { bpm: double, candidates: [double, ...tempo.candidates.filter((c) => c !== double)] };
}

/**
 * Beats and hits from the linear spectrogram the model read (see linearSpec) and its activations. `percData` (the
 * percussive part of that spectrogram, dsp.ts) may come precomputed from the Workers that ran the model.
 */
export function fromActivations(
  duration: number,
  spec: Spec,
  act: Activations,
  percData?: Float32Array,
  onProgress?: (p: number) => void,
): Analysis {
  const perc = percData ? { ...spec, data: percData } : percussive(spec, (p) => onProgress?.(0.4 * p));
  onProgress?.(0.4);
  /* tempo: the model's onset curve (kick, snare, hi-hat weigh most) is far cleaner than spectral flux on a full mix */
  const nov = onsetCurve(act);
  const peaks = pickPeaks(act.data, act.frames, MODEL_FLOOR);
  const tempo = resolveOctave(estimateTempo(nov, MODEL_FPS), peaks);
  onProgress?.(0.5);
  const beats = fitGrid(nov, MODEL_FPS, tempo.bpm).map((f) => f / MODEL_FPS);
  onProgress?.(0.85);
  const harm = harmonicChange(spec, perc);
  const hits = toHits(peaks, spec, tempo.bpm);
  onProgress?.(1);
  return { duration, bpm: tempo.bpm, candidates: tempo.candidates, beats, hits, harm, source: 'model' };
}

/** The model's log spectrogram back to linear magnitudes, as a Spec for the rhythm code. */
export function linearSpec(input: ModelInput): Spec {
  const data = new Float32Array(input.data.length);
  for (let i = 0; i < data.length; i++) data[i] = Math.pow(10, input.data[i]!) - 1;
  return { data, frames: input.frames, bands: input.bins, fps: MODEL_FPS, centres: filterbank().centres };
}

/** A Spec over the model's filterbank from raw rows (frames × bins, linear magnitudes). */
export function specOf(data: Float32Array, frames: number, bins: number): Spec {
  return { data, frames, bands: bins, fps: MODEL_FPS, centres: filterbank().centres };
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

/* How much of a hit's top-band (6 kHz up) peak is still there 100–160 ms later: a closed hi-hat or a ride's "ping"
   is gone, an open hi-hat or a crash rings on. The thresholds were chosen on half of MDB Drums' pop and rock tracks
   and checked on the other half (DECISIONS.md). */
const OPEN_RING = 0.5;
const CRASH_RING = 0.65;
/** A cymbal with fewer strong cymbals than this within two beats around it is a crash whatever its ring. */
const RIDE_RUN = 4;

/** Model peaks → the app's drum hits: lanes, strength (for the slider), level (accents), open hi-hats, tom pitch. */
function toHits(peaks: Peak[], s: Spec, bpm: number): DrumHit[] {
  const hits: DrumHit[] = [];
  const toms: Array<{ hit: DrumHit; pitch: number }> = [];
  const cymbals: Array<{ hit: DrumHit; ring: number }> = [];
  const hiAt = (k: number): number => {
    if (k < 0 || k >= s.frames) return 0;
    let v = 0;
    for (let b = 0; b < s.bands; b++) if (s.centres[b]! >= 6000) v += s.data[k * s.bands + b]!;
    return v;
  };
  const ringOf = (frame: number): number => {
    let peak = 0;
    for (let k = frame; k <= frame + 2; k++) peak = Math.max(peak, hiAt(k));
    let tail = Infinity;
    for (let k = frame + 10; k <= frame + 16; k++) tail = Math.min(tail, hiAt(k));
    return peak > 0 ? tail / peak : 0;
  };
  for (const p of peaks) {
    const [lo, hi] = LEVEL_BANDS[p.cls]!;
    const r = rise(s, p.frame, lo, hi);
    const cls: DrumClass = p.cls === 'toms' ? 'tom1' : p.cls === 'cymbals' ? 'crash' : p.cls;
    const hit: DrumHit = { t: p.frame / MODEL_FPS, cls, strength: MODEL_STRENGTH_UNIT * p.rel, level: r.amount };
    if (p.cls === 'hihat') hit.open = ringOf(p.frame) > OPEN_RING;
    if (p.cls === 'toms') toms.push({ hit, pitch: r.centroid });
    if (p.cls === 'cymbals') cymbals.push({ hit, ring: ringOf(p.frame) });
    hits.push(hit);
  }
  assignToms(toms);
  assignCymbals(cymbals, 60 / bpm);
  /* an open hi-hat needs no cymbal at the same moment (a crash rings on in the same bands) */
  for (const h of hits)
    if (h.open && cymbals.some((c) => Math.abs(c.hit.t - h.t) < 0.05 && c.hit.strength >= MODEL_STRENGTH_UNIT))
      h.open = false;
  return hits;
}

/**
 * The model says "a tom", not which: split the song's tom hits by pitch (gaps of at least a third of an octave
 * between sorted pitches) into up to three groups: highest = tom 1, lowest = floor tom, middle = tom 2. One group
 * is the floor tom unless it sits high (the floor tom carries most grooves; high toms come in fills, with others).
 */
const LONE_TOM_HIGH = 240;
function assignToms(toms: Array<{ hit: DrumHit; pitch: number }>): void {
  /* the groups come from the toms the review would write by default (quantize.ts asks more of a tom than of the
     other drums, since a bass note or a low snare passes for one) */
  const bar = MODEL_STRENGTH_UNIT * (MODEL_CLASS_FACTOR.floor ?? 1);
  const strong = toms.filter((x) => x.hit.strength >= bar && x.pitch > 0);
  if (!strong.length) return;
  const pitches = strong.map((x) => Math.log2(x.pitch)).sort((a, b) => a - b);
  /* a gap only splits off a group with enough hits in it: a few strays (a kick or snare the model took for a tom)
     must not turn the one tom of a song into two */
  const minGroup = Math.max(2, Math.ceil(0.25 * pitches.length));
  const cuts: number[] = [];
  const candidates = pitches
    .slice(1)
    .map((p, i) => ({ index: i + 1, size: p - pitches[i]! }))
    .filter((g) => g.size >= 1 / 3)
    .sort((a, b) => b.size - a.size);
  for (const g of candidates) {
    if (cuts.length === 2) break;
    const edges = [0, ...cuts, g.index, pitches.length].sort((a, b) => a - b);
    if (edges.every((e, i) => i === 0 || e - edges[i - 1]! >= minGroup)) cuts.push(g.index);
  }
  const gaps = cuts.sort((a, b) => a - b).map((i) => (pitches[i]! + pitches[i - 1]!) / 2);
  for (const x of toms) {
    const p = x.pitch > 0 ? Math.log2(x.pitch) : pitches[0]!;
    const group = gaps.filter((g) => p > g).length;
    if (gaps.length === 0) x.hit.cls = Math.pow(2, p) < LONE_TOM_HIGH ? 'floor' : 'tom1';
    else if (gaps.length === 1) x.hit.cls = group === 0 ? 'floor' : 'tom1';
    else x.hit.cls = group === 0 ? 'floor' : group === 1 ? 'tom2' : 'tom1';
  }
}

/**
 * The model says "a cymbal", not which: a crash rings on (see CRASH_RING); a ride's ping fades fast and comes in a
 * run that keeps time (RIDE_RUN strong cymbals within two beats around it). A lone cymbal marks a moment: a crash.
 */
function assignCymbals(cymbals: Array<{ hit: DrumHit; ring: number }>, beat: number): void {
  const strong = cymbals.filter((c) => c.hit.strength >= MODEL_STRENGTH_UNIT);
  for (const c of cymbals) {
    const around = strong.filter((o) => o !== c && Math.abs(o.hit.t - c.hit.t) <= 2 * beat).length;
    c.hit.cls = c.ring > CRASH_RING || around < RIDE_RUN ? 'crash' : 'ride';
  }
}
