/* Onsets from the model's activations, as ADTOF does it (madmom's NotePeakPickingProcessor with pre_avg 0.1 s,
   post_avg 0.01 s, pre_max 0.02 s, post_max 0.01 s, combine 0.02 s, at 100 frames a second): a frame is an onset when
   it rises `threshold` above the mean of the 10 frames before to the 1 after, is the largest from 2 frames before
   to 1 after, and is more than 2 frames after the previous onset. The thresholds were tuned by the authors. */
import { CLASSES, type ModelClass } from './frameRnn';

export const THRESHOLDS: Record<ModelClass, number> = {
  kick: 0.22,
  snare: 0.24,
  toms: 0.32,
  hihat: 0.22,
  cymbals: 0.3,
};

export interface Peak {
  frame: number;
  cls: ModelClass;
  /** activation at the onset */
  value: number;
  /** rise above the moving average, in multiples of the class threshold (≥ 1: what ADTOF itself would write) */
  rel: number;
}

/**
 * Peaks of each class whose rise is at least `floor` × the class threshold (floor 1 = ADTOF's own output; lower keeps
 * weaker candidates, for the review's sensitivity slider).
 */
export function pickPeaks(act: Float32Array, frames: number, floor = 1): Peak[] {
  const C = CLASSES.length;
  const out: Peak[] = [];
  const avg = new Float32Array(frames);
  const det = new Float32Array(frames);
  for (let c = 0; c < C; c++) {
    const cls = CLASSES[c]!;
    const thr = THRESHOLDS[cls];
    /* moving average over [t-10, t+1] with zeros outside (scipy uniform_filter, mode constant) */
    let s = 0;
    for (let t = -10; t <= 1 && t < frames; t++) if (t >= 0) s += act[t * C + c]!;
    for (let t = 0; t < frames; t++) {
      avg[t] = s / 12;
      const add = t + 2;
      const drop = t - 10;
      if (add < frames) s += act[add * C + c]!;
      if (drop >= 0) s -= act[drop * C + c]!;
    }
    for (let t = 0; t < frames; t++) {
      const v = act[t * C + c]!;
      det[t] = v >= avg[t]! + floor * thr ? v : 0;
    }
    let last = -100;
    for (let t = 0; t < frames; t++) {
      const v = det[t]!;
      if (v <= 0) continue;
      let isMax = true;
      for (let k = Math.max(0, t - 2); k <= Math.min(frames - 1, t + 1); k++) if (det[k]! > v) isMax = false;
      if (!isMax) continue;
      if (t - last <= 2) continue;
      last = t;
      out.push({ frame: t, cls, value: v, rel: (v - avg[t]!) / thr });
    }
  }
  return out.sort((a, b) => a.frame - b.frame);
}
