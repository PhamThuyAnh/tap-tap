/* From an analysis to a tap&tap sheet: the beat grid (tracked, ×2, ÷2 or a typed BPM), bar 1, the 1/16 steps, and
   accents / ghost notes / open hi-hats. Cheap, so the review screen re-runs it on every change. */
import { clampBpm, meterGrid } from '../data/lanes';
import { type DrumMarks, type DrumPattern, type Meter, type SheetData } from '../data/types';
import { type Analysis } from './analyze';
import { DRUM_CLASSES, type DrumClass, type DrumHit } from './detect';

/** The most bars a transcription writes (the editor stays responsive; longer songs: pick a section). */
export const MAX_BARS = 64;
/** Time signatures the import offers (6/8 needs a different beat unit; not supported yet). */
export const IMPORT_METERS: readonly Meter[] = ['4/4', '3/4', '2/4'];

export interface ReviewOptions {
  meter: Meter;
  /** applied to the tracked beat: 2 doubles it, 0.5 halves it */
  factor: 1 | 2 | 0.5;
  /** a typed tempo: a straight grid at this BPM from the first beat (instead of the tracked beats) */
  bpm?: number;
  /** move bar 1 by this many beats from the guessed downbeat */
  shift: number;
  /** hits weaker than this are left out (0…1) */
  sensitivity: number;
  /** lanes to write */
  lanes: Record<DrumClass, boolean>;
}

export const DEFAULT_LANES: Record<DrumClass, boolean> = {
  kick: true,
  snare: true,
  hihat: true,
  crash: true,
  ride: true,
  tom1: true,
  tom2: true,
  floor: true,
};

/** Toms and cymbals pick up the most stray energy (a bass note looks a lot like a floor tom, a noisy mix a lot like a
    ride): they must stand this many times higher than the sensitivity. */
export const CLASS_FACTOR: Partial<Record<DrumClass, number>> = { tom1: 3, tom2: 3, floor: 3, crash: 2.5, ride: 2.5 };

export function defaultReview(): ReviewOptions {
  return { meter: '4/4', factor: 1, shift: 0, sensitivity: 0.2, lanes: { ...DEFAULT_LANES } };
}

const median = (x: number[]): number => {
  if (!x.length) return 0;
  const a = x.slice().sort((p, q) => p - q);
  const m = a.length >> 1;
  return a.length & 1 ? a[m]! : 0.5 * (a[m - 1]! + a[m]!);
};

/** Beat times after the review's tempo choice, covering 0…duration. */
export function beatGrid(a: Analysis, o: Pick<ReviewOptions, 'factor' | 'bpm'>): number[] {
  let beats = a.beats.slice();
  if (beats.length < 2) {
    const p = 60 / (a.bpm || 120);
    beats = [];
    for (let t = 0; t < a.duration; t += p) beats.push(t);
  }
  if (o.factor === 2) {
    const out: number[] = [];
    for (let i = 0; i < beats.length; i++) {
      out.push(beats[i]!);
      if (i + 1 < beats.length) out.push(0.5 * (beats[i]! + beats[i + 1]!));
    }
    beats = out;
  } else if (o.factor === 0.5) beats = beats.filter((_, i) => i % 2 === 0);
  if (o.bpm && o.bpm > 0) {
    const p = 60 / o.bpm;
    const t0 = beats[0]!;
    beats = [];
    for (let t = t0; t < a.duration + p; t += p) beats.push(t);
  }
  /* extend past the last tracked beat with the last spacing */
  const last = beats.length > 1 ? beats[beats.length - 1]! - beats[beats.length - 2]! : 0.5;
  while (beats[beats.length - 1]! < a.duration + last) beats.push(beats[beats.length - 1]! + last);
  return beats;
}

/** Tempo of a grid: the median beat spacing. */
export function gridBpm(beats: number[]): number {
  const d: number[] = [];
  for (let i = 1; i < beats.length; i++) d.push(beats[i]! - beats[i - 1]!);
  const m = median(d);
  return m > 0 ? 60 / m : 120;
}

const near = (hits: DrumHit[], cls: DrumClass, t: number): number => {
  let s = 0;
  for (const h of hits) if (h.cls === cls && Math.abs(h.t - t) < 0.07) s += h.strength;
  return s;
};
/** Which beat (0 … beatsPerBar−1) starts the bars: the phase with the most kick and crash and the least snare, with a
    nudge towards the beat of the first clear hit (songs tend to start on bar 1). */
export function guessDownbeat(hits: DrumHit[], beats: number[], beatsPerBar: number): number {
  let best = 0;
  let bestScore = -Infinity;
  const first = hits.find((h) => h.strength >= 0.5 && (h.cls === 'kick' || h.cls === 'crash' || h.cls === 'snare'));
  let firstBeat = -1;
  if (first) {
    let d = Infinity;
    beats.forEach((t, i) => {
      if (Math.abs(t - first.t) < d) {
        d = Math.abs(t - first.t);
        firstBeat = i;
      }
    });
  }
  const kicks = hits.filter((h) => h.cls === 'kick').map((h) => h.strength);
  const bonus = 1.5 * (median(kicks) || 1);
  for (let ph = 0; ph < beatsPerBar; ph++) {
    let s = firstBeat >= 0 && firstBeat % beatsPerBar === ph ? bonus : 0;
    for (let i = ph; i < beats.length; i += beatsPerBar) {
      const t = beats[i]!;
      s += near(hits, 'kick', t) + 0.5 * near(hits, 'crash', t) - 0.5 * near(hits, 'snare', t);
    }
    if (s > bestScore + 1e-9) {
      bestScore = s;
      best = ph;
    }
  }
  return best;
}

export interface Transcription {
  doc: SheetData;
  /** hits written per lane */
  counts: Partial<Record<DrumClass, number>>;
  /** hits found per lane before the lane switches (for the review's labels) */
  found: Partial<Record<DrumClass, number>>;
  /** time of bar 1 in the audio, seconds */
  start: number;
  /** beat (0-based in the bar) the guess picked, before the user's shift */
  downbeat: number;
}

const GHOST_LANES = new Set<string>(['snare', 'tom1', 'tom2', 'floor']);

/** Writes the hits into a sheet with the review's choices. */
export function toSheet(a: Analysis, o: ReviewOptions, title: string): Transcription {
  const g = meterGrid(o.meter);
  const B = g.beats;
  const spb = g.spb;
  const perBar = B * spb;
  const grid = beatGrid(a, o);
  const kept = a.hits.filter((h) => h.strength >= o.sensitivity * (CLASS_FACTOR[h.cls] ?? 1));
  const found: Partial<Record<DrumClass, number>> = {};
  for (const h of kept) found[h.cls] = (found[h.cls] || 0) + 1;
  const use = kept.filter((h) => o.lanes[h.cls]);

  /* B extrapolated beats before the first one, so a pickup before bar 1 has somewhere to go */
  const p0 = grid.length > 1 ? grid[1]! - grid[0]! : 0.5;
  const ext = Array.from({ length: B }, (_, i) => grid[0]! - (B - i) * p0).concat(grid);
  const downbeat = guessDownbeat(kept, grid, B);
  const phase = (((downbeat + o.shift) % B) + B) % B;
  /* bar 1: the last downbeat at or before the first clear drum hit (weak noise before the music is ignored) */
  const half = p0 / spb / 2;
  const clear = use.find((h) => h.strength >= Math.max(0.5, o.sensitivity));
  const first = clear ? clear.t : (use[0]?.t ?? grid[0]!);
  let start = B + phase;
  while (start - B >= 0 && ext[start]! - half > first) start -= B;
  while (start + B < ext.length && ext[start + B]! - half <= first) start += B;
  const t0 = ext[start]!;

  /* nearest 1/16 step of each hit (within its beat, so tempo drift is followed) */
  type Note = { level: number; open: boolean };
  const notes = new Map<string, Note>();
  let maxStep = -1;
  let j = 0;
  for (const h of use) {
    while (j + 1 < ext.length && ext[j + 1]! - (ext[j + 1]! - ext[j]!) / spb / 2 <= h.t) j++;
    const len = (ext[j + 1] ?? ext[j]! + p0) - ext[j]!;
    let beat = j;
    let k = Math.round(((h.t - ext[j]!) / len) * spb);
    if (k >= spb) {
      beat++;
      k -= spb;
    }
    if (k < 0) continue;
    const step = (beat - start) * spb + k;
    if (step < 0 || step >= MAX_BARS * perBar) continue;
    const key = h.cls + ':' + step;
    const prev = notes.get(key);
    if (!prev || prev.level < h.level) notes.set(key, { level: h.level, open: !!h.open || !!prev?.open });
    else if (h.open) prev.open = true;
    maxStep = Math.max(maxStep, step);
  }

  const pattern: DrumPattern = {};
  const marks: DrumMarks = {};
  const counts: Partial<Record<DrumClass, number>> = {};
  const byLane = new Map<string, Array<[number, Note]>>();
  for (const [key, n] of notes) {
    const at = key.lastIndexOf(':');
    const lane = key.slice(0, at);
    const step = Number(key.slice(at + 1));
    (byLane.get(lane) || byLane.set(lane, []).get(lane)!).push([step, n]);
  }
  for (const cls of DRUM_CLASSES) {
    const list = byLane.get(cls);
    if (!list || !list.length) continue;
    list.sort((x, y) => x[0] - y[0]);
    pattern[cls] = list.map((x) => x[0]);
    counts[cls] = list.length;
    const med = median(list.map((x) => x[1].level));
    for (const [step, n] of list) {
      const key = cls + ':' + step;
      if (cls === 'hihat' && n.open) marks[key] = 'open';
      else if (list.length >= 6 && n.level >= 1.6 * med) marks[key] = 'accent';
      else if (list.length >= 6 && GHOST_LANES.has(cls) && n.level <= 0.4 * med) marks[key] = 'ghost';
    }
  }

  const bars = Math.max(1, Math.min(MAX_BARS, Math.ceil((maxStep + 1) / perBar)));
  const inRange = grid.filter((t) => t >= t0 - 1e-6 && t <= t0 + bars * B * (p0 + 1e-6) + p0);
  const bpm = clampBpm(o.bpm && o.bpm > 0 ? o.bpm : gridBpm(inRange.length > 2 ? inRange : grid));
  const now = new Date().toISOString();
  return {
    doc: { title, bpm, meter: o.meter, bars, pattern, marks, repeats: [], created: now, updated: now },
    counts,
    found,
    start: t0,
    downbeat,
  };
}
