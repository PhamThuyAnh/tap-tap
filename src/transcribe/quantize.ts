/* From an analysis to a tap&tap sheet: the beat grid (tracked, ×2, ÷2 or a typed BPM), bar 1, the 1/16 steps, and
   accents / ghost notes / open hi-hats. Cheap, so the review screen re-runs it on every change. */
import { clampBpm, meterGrid } from '../data/lanes';
import { type DrumMarks, type DrumPattern, type Meter, type SheetData } from '../data/types';
import { type Analysis } from './analyze';
import { DRUM_CLASSES, MIN_STRENGTH, type DrumClass, type DrumHit } from './detect';

/** The most bars a transcription writes: a whole song (ten minutes at 100 BPM; the editor pages its pads). */
export const MAX_BARS = 256;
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

/** The same for the model's hits ("high accuracy"): its strengths already carry its own per-class thresholds; only
    toms need more (the model's weakest class: other low drums and bass notes pass for toms). Chosen on the MDB
    tuning half, confirmed on the held-out half (toms F 0.46 → 0.63). */
export const MODEL_CLASS_FACTOR: Partial<Record<DrumClass, number>> = { tom1: 1.5, tom2: 1.5, floor: 1.5 };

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
    nudge towards the beat of the first clear hit (songs tend to start on bar 1) and towards the beats where the
    harmony changes (chords tend to change on beat 1). */
const HARM_WEIGHT = 1;
export function guessDownbeat(
  hits: DrumHit[],
  beats: number[],
  beatsPerBar: number,
  harm?: { fps: number; values: Float32Array },
): number {
  const first = hits.find((h) => h.strength >= 0.5 && (h.cls === 'kick' || h.cls === 'crash' || h.cls === 'snare'));
  /* phase of the beat nearest the first clear hit; a hit before the tracked grid counts back along it */
  let firstPhase = -1;
  if (first && beats.length) {
    let d = Infinity;
    let idx = 0;
    beats.forEach((t, i) => {
      if (Math.abs(t - first.t) < d) {
        d = Math.abs(t - first.t);
        idx = i;
      }
    });
    const p0 = beats.length > 1 ? beats[1]! - beats[0]! : 0.5;
    if (first.t < beats[0]! - p0 / 2) idx = -Math.round((beats[0]! - first.t) / p0);
    firstPhase = ((idx % beatsPerBar) + beatsPerBar) % beatsPerBar;
  }
  const kicks = hits.filter((h) => h.cls === 'kick').map((h) => h.strength);
  const bonus = 1.5 * (median(kicks) || 1);
  const drums: number[] = [];
  const chords: number[] = [];
  for (let ph = 0; ph < beatsPerBar; ph++) {
    let s = firstPhase === ph ? bonus : 0;
    let h = 0;
    for (let i = ph; i < beats.length; i += beatsPerBar) {
      const t = beats[i]!;
      s += near(hits, 'kick', t) + 0.5 * near(hits, 'crash', t) - 0.5 * near(hits, 'snare', t);
      if (harm) h += harm.values[Math.round(t * harm.fps)] ?? 0;
    }
    drums.push(s);
    chords.push(h);
  }
  /* both cues as deviations from their own average over the phases, so neither scale dominates by accident */
  const dScale = drums.reduce((a, v) => a + Math.abs(v), 0) / beatsPerBar || 1;
  const hMean = chords.reduce((a, v) => a + v, 0) / beatsPerBar || 1;
  let best = 0;
  let bestScore = -Infinity;
  for (let ph = 0; ph < beatsPerBar; ph++) {
    const score = drums[ph]! / dScale + HARM_WEIGHT * (chords[ph]! / hMean - 1);
    if (score > bestScore + 1e-9) {
      bestScore = score;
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
  /** the hits written (after the sensitivity, the repetition prior and the lane switches), for evaluation */
  hits: DrumHit[];
  /** beat times and bar-start times of the grid the sheet was written on (seconds), for evaluation */
  beats: number[];
  barStarts: number[];
}

const GHOST_LANES = new Set<string>(['snare', 'tom1', 'tom2', 'floor']);

/* What a drummer can play at once: the kick is a foot; everything else is struck by two hands. On one step, at most
   one of hi-hat / ride / crash is written (the hand that keeps time on the hi-hat or ride is the one that moves to
   the crash, and a hi-hat or ride "hit" under a crash is the crash's wash), the crash first; then at most two
   hand-struck notes in all, the strongest ones. */
const HAND_LANES = new Set<DrumClass>(['snare', 'tom1', 'tom2', 'floor', 'hihat', 'crash', 'ride']);
const CYMBAL_LANES = new Set<DrumClass>(['hihat', 'crash', 'ride']);
/** Drops, in place, the notes two hands could not have played (see HAND_LANES); keys are `lane:step`. */
export function playable<N extends { strength: number }>(notes: Map<string, N>): void {
  const steps = new Map<number, Array<{ key: string; cls: DrumClass; s: number }>>();
  for (const [key, n] of notes) {
    const at = key.lastIndexOf(':');
    const cls = key.slice(0, at) as DrumClass;
    if (!HAND_LANES.has(cls)) continue;
    const step = Number(key.slice(at + 1));
    (steps.get(step) || steps.set(step, []).get(step)!).push({ key, cls, s: n.strength });
  }
  for (const hands of steps.values()) {
    if (hands.length < 2) continue;
    hands.sort((a, b) => b.s - a.s);
    const cymbals = hands.filter((x) => CYMBAL_LANES.has(x.cls));
    if (cymbals.length > 1) {
      const keep = cymbals.find((x) => x.cls === 'crash') || cymbals[0]!;
      for (const x of cymbals) if (x !== keep) notes.delete(x.key);
    }
    const left = hands.filter((x) => notes.has(x.key));
    for (const x of left.slice(2)) notes.delete(x.key);
  }
}

/** Writes the hits into a sheet with the review's choices. */
/* Repetition prior: a drum part repeats bar after bar, so a hit on a step where that drum plays in most bars is
   more likely real (and a masked one worth keeping), and a lone hit on a step it never otherwise plays is more likely
   a stray note. Strength is scaled between REP_LO (never elsewhere) and REP_LO + REP_SPAN (every bar). */
const REP_LO = 0.85;
const REP_SPAN = 0.75;
/** fewer bars than this: no prior (nothing to compare with) */
const REP_MIN_BARS = 4;
const REPEATING = new Set<DrumClass>(['kick', 'snare', 'hihat']);

export function toSheet(a: Analysis, o: ReviewOptions, title: string): Transcription {
  const g = meterGrid(o.meter);
  const B = g.beats;
  const spb = g.spb;
  const perBar = B * spb;
  const grid = beatGrid(a, o);
  const factor = a.source === 'model' ? MODEL_CLASS_FACTOR : CLASS_FACTOR;
  const need = (h: DrumHit): number => o.sensitivity * (factor[h.cls] ?? 1);
  const base = a.hits.filter((h) => h.strength >= need(h));
  const baseUse = base.filter((h) => o.lanes[h.cls]);

  /* B extrapolated beats before the first one, so a pickup before bar 1 has somewhere to go */
  const p0 = grid.length > 1 ? grid[1]! - grid[0]! : 0.5;
  const ext = Array.from({ length: B }, (_, i) => grid[0]! - (B - i) * p0).concat(grid);
  const downbeat = guessDownbeat(base, grid, B, a.harm);
  const phase = (((downbeat + o.shift) % B) + B) % B;
  /* bar 1: the last downbeat at or before the first clear drum hit (weak noise before the music is ignored) */
  const half = p0 / spb / 2;
  const clear = baseUse.find((h) => h.strength >= Math.max(0.5, o.sensitivity));
  const first = clear ? clear.t : (baseUse[0]?.t ?? grid[0]!);
  let start = B + phase;
  while (start - B >= 0 && ext[start]! - half > first) start -= B;
  while (start + B < ext.length && ext[start + B]! - half <= first) start += B;
  const t0 = ext[start]!;

  /* nearest 1/16 step of each hit (within its beat, so tempo drift is followed); hits arrive sorted by time */
  let j = 0;
  const stepOf = (h: DrumHit): number => {
    while (j + 1 < ext.length && ext[j + 1]! - (ext[j + 1]! - ext[j]!) / spb / 2 <= h.t) j++;
    const len = (ext[j + 1] ?? ext[j]! + p0) - ext[j]!;
    let beat = j;
    let k = Math.round(((h.t - ext[j]!) / len) * spb);
    if (k >= spb) {
      beat++;
      k -= spb;
    }
    return k < 0 ? -1 : (beat - start) * spb + k;
  };
  const placed = a.hits
    .filter((h) => h.strength >= MIN_STRENGTH)
    .map((h) => ({ h, step: stepOf(h) }))
    .filter((x) => x.step >= 0 && x.step < MAX_BARS * perBar);

  /* the prior: in how many bars does this drum play on this step (counting hits that pass on their own)? */
  const present = new Map<string, Set<number>>();
  let lastBar = 0;
  for (const x of placed) {
    if (x.h.strength < need(x.h)) continue;
    const bar = Math.floor(x.step / perBar);
    lastBar = Math.max(lastBar, bar);
    const key = x.h.cls + ':' + (x.step % perBar);
    (present.get(key) || present.set(key, new Set()).get(key)!).add(bar);
  }
  const nBars = lastBar + 1;
  const kept: Array<{ h: DrumHit; step: number }> = [];
  for (const x of placed) {
    let strength = x.h.strength;
    /* only kick, snare and hi-hat play a repeating part; toms and crashes mark fills and section changes, so a rare
       one is not a stray */
    if (nBars >= REP_MIN_BARS && REPEATING.has(x.h.cls)) {
      const c = (present.get(x.h.cls + ':' + (x.step % perBar))?.size ?? 0) / nBars;
      strength *= REP_LO + REP_SPAN * Math.min(1, c);
    }
    if (strength >= need(x.h)) kept.push({ h: { ...x.h, strength }, step: x.step });
  }
  const found: Partial<Record<DrumClass, number>> = {};
  for (const x of kept) found[x.h.cls] = (found[x.h.cls] || 0) + 1;

  type Note = { level: number; open: boolean; strength: number; hits: DrumHit[] };
  const notes = new Map<string, Note>();
  for (const { h, step } of kept) {
    if (!o.lanes[h.cls]) continue;
    const key = h.cls + ':' + step;
    const prev = notes.get(key);
    if (!prev) notes.set(key, { level: h.level, open: !!h.open, strength: h.strength, hits: [h] });
    else {
      prev.hits.push(h);
      prev.level = Math.max(prev.level, h.level);
      prev.strength = Math.max(prev.strength, h.strength);
      prev.open = prev.open || !!h.open;
    }
  }
  playable(notes);
  let maxStep = -1;
  const written: DrumHit[] = [];
  for (const [key, n] of notes) {
    written.push(...n.hits);
    maxStep = Math.max(maxStep, Number(key.slice(key.lastIndexOf(':') + 1)));
  }
  written.sort((a, b) => a.t - b.t);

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
    hits: written,
    beats: ext,
    barStarts: ext.filter((_, i) => i >= start % B && (i - start) % B === 0),
  };
}
