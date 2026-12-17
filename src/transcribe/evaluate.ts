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
