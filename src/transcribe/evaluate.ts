/* Scoring a transcription against the sheet it came from (used by the tests and scripts/transcribe-eval). */
import { meterGrid, resolvePattern } from '../data/lanes';
import { type SheetData } from '../data/types';
import { DRUM_CLASSES, type DrumClass } from './detect';

/** What each lane of a sheet should come back as (folded lanes; the hi-hat pedal is not transcribed). */
const TRUTH_LANE: Record<string, DrumClass | null> = {
  kick: 'kick',
  snare: 'snare',
  xstick: 'snare',
  tom1: 'tom1',
  tom2: 'tom2',
  floor: 'floor',
  hihat: 'hihat',
  hhpedal: null,
  crash: 'crash',
  crash2: 'crash',
  ride: 'ride',
  ridebell: 'ride',
};

export interface LaneScore {
  tp: number;
  fp: number;
  fn: number;
  f: number;
}

/** Notes of a sheet as "lane:step" keys, repeats resolved, lanes folded. With `pedal`, the hi-hat pedal's steps
    as "hihat:step" instead (a pedal chick written as a hi-hat is not counted as a mistake). */
export function truthNotes(doc: SheetData, pedal = false): Set<string> {
  const g = meterGrid(doc.meter);
  const perBar = g.beats * g.spb;
  const { pattern } = resolvePattern(doc, perBar);
  const out = new Set<string>();
  for (const [lane, steps] of Object.entries(pattern)) {
    if (pedal) {
      if (lane === 'hhpedal') for (const s of steps) out.add('hihat:' + s);
      continue;
    }
    const cls = TRUTH_LANE[lane];
    if (!cls) continue;
    for (const s of steps) if (s < doc.bars * perBar) out.add(cls + ':' + s);
  }
  return out;
}

/** Per-lane precision/recall F-measure of `got` against `want` (exact step match), plus the overall F. */
export function score(want: SheetData, got: SheetData): { lanes: Partial<Record<DrumClass, LaneScore>>; f: number } {
  const w = truthNotes(want);
  const pedal = truthNotes(want, true);
  const g = new Set([...truthNotes(got)].filter((k) => w.has(k) || !pedal.has(k)));
  const lanes: Partial<Record<DrumClass, LaneScore>> = {};
  let TP = 0;
  let FP = 0;
  let FN = 0;
  for (const cls of DRUM_CLASSES) {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    for (const k of g) {
      if (!k.startsWith(cls + ':')) continue;
      if (w.has(k)) tp++;
      else fp++;
    }
    for (const k of w) if (k.startsWith(cls + ':') && !g.has(k)) fn++;
    if (tp + fp + fn === 0) continue;
    lanes[cls] = { tp, fp, fn, f: (2 * tp) / (2 * tp + fp + fn) };
    TP += tp;
    FP += fp;
    FN += fn;
  }
  return { lanes, f: TP + FP + FN ? (2 * TP) / (2 * TP + FP + FN) : 1 };
}

/** One onset of a reference annotation or of a transcription, in seconds. */
export interface TimedOnset {
  t: number;
  cls: string;
}
export interface OnsetScore {
  tp: number;
  fp: number;
  fn: number;
  f: number;
  precision: number;
  recall: number;
}
const fScore = (tp: number, fp: number, fn: number): OnsetScore => ({
  tp,
  fp,
  fn,
  f: tp + fp + fn ? (2 * tp) / (2 * tp + fp + fn) : 1,
  precision: tp + fp ? tp / (tp + fp) : 1,
  recall: tp + fn ? tp / (tp + fn) : 1,
});

/**
 * Onset-level scoring, the way drum transcription papers report it: per class, each reference onset can be matched
 * by one detected onset of the same class within ±`window` seconds (closest first). `ignore` holds reference onsets
 * that are neither required nor wrong (e.g. hi-hat pedal chicks the app does not write): a detection on one of them
 * is not counted as a false positive.
 */
export function scoreOnsets(
  ref: readonly TimedOnset[],
  est: readonly TimedOnset[],
  window = 0.05,
  ignore: readonly TimedOnset[] = [],
): { classes: Record<string, OnsetScore>; all: OnsetScore } {
  const classes: Record<string, OnsetScore> = {};
  const names = new Set([...ref.map((o) => o.cls), ...est.map((o) => o.cls)]);
  let TP = 0;
  let FP = 0;
  let FN = 0;
  for (const cls of names) {
    const r = ref.filter((o) => o.cls === cls).map((o) => o.t);
    const e = est.filter((o) => o.cls === cls).map((o) => o.t);
    const ig = ignore.filter((o) => o.cls === cls).map((o) => o.t);
    /* all candidate pairs within the window, closest first; each onset used once */
    const pairs: Array<[number, number, number]> = [];
    for (let i = 0; i < r.length; i++)
      for (let j = 0; j < e.length; j++) {
        const d = Math.abs(r[i]! - e[j]!);
        if (d <= window) pairs.push([d, i, j]);
      }
    pairs.sort((a, b) => a[0] - b[0]);
    const usedR = new Set<number>();
    const usedE = new Set<number>();
    for (const [, i, j] of pairs) {
      if (usedR.has(i) || usedE.has(j)) continue;
      usedR.add(i);
      usedE.add(j);
    }
    const tp = usedR.size;
    let fp = 0;
    e.forEach((t, j) => {
      if (usedE.has(j)) return;
      if (ig.some((x) => Math.abs(x - t) <= window)) return;
      fp++;
    });
    const fn = r.length - tp;
    classes[cls] = fScore(tp, fp, fn);
    TP += tp;
    FP += fp;
    FN += fn;
  }
  return { classes, all: fScore(TP, FP, FN) };
}
