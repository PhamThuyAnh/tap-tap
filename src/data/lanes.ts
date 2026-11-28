import {
  type Articulation,
  type DrumLane,
  type DrumMarks,
  type DrumPattern,
  type KitPiece,
  type Meter,
  type SheetData,
} from './types';

export const BPM_MIN = 50;
export const BPM_MAX = 250;
export const clampBpm = (v: number): number => Math.max(BPM_MIN, Math.min(BPM_MAX, Math.round(v)));

export const METERS: Meter[] = ['2/4', '3/4', '4/4', '6/8'];
export const isMeter = (v: unknown): v is Meter => typeof v === 'string' && (METERS as string[]).includes(v);

/* pos = staff position in half-spaces below the top line (F5 = 0); head x = cymbal notehead; foot = stem down */
export const LANES: readonly DrumLane[] = [
  { id: 'crash', label: 'Crash 1', tone: 'cymbal', pos: -2, head: 'x', key: 'T' },
  { id: 'crash2', label: 'Crash 2', tone: 'cymbal', pos: -3, head: 'x', key: 'I' },
  { id: 'ride', label: 'Ride', tone: 'cymbal', pos: 0, head: 'x', key: 'K' },
  { id: 'ridebell', label: 'Ride bell', tone: 'cymbal', pos: 0, head: 'd', key: 'O', alt: 'ride' },
  { id: 'hihat', label: 'Hi-hat', tone: 'hihat', pos: -1, head: 'x', key: 'G', key2: 'F' },
  { id: 'tom1', label: 'Tom 1', tone: 'tom', pos: 1, head: 'n', key: 'Y' },
  { id: 'tom2', label: 'Tom 2', tone: 'tom', pos: 2, head: 'n', key: 'U' },
  { id: 'snare', label: 'Snare', tone: 'snare', pos: 3, head: 'n', key: 'H' },
  { id: 'xstick', label: 'Cross stick', tone: 'snare', pos: 3, head: 'xc', key: 'N', alt: 'snare' },
  { id: 'floor', label: 'Floor tom', tone: 'tom', pos: 5, head: 'n', key: 'J' },
  { id: 'kick', label: 'Kick', tone: 'kick', pos: 7, head: 'n', key: 'B', foot: true },
  { id: 'hhpedal', label: 'Hi-hat pedal', tone: 'hihat', pos: 9, head: 'x', key: 'V', foot: true },
];
export const laneById = (id: string): DrumLane | undefined => LANES.find((l) => l.id === id);

/** keyboard drum input in the editor (event.code, so Telex/VNI do not interfere): [lane, forced mark] */
export const DRUM_KEYS: Record<string, [string] | [string, Articulation]> = {
  KeyB: ['kick'],
  KeyH: ['snare'],
  KeyN: ['xstick'],
  KeyG: ['hihat'],
  KeyF: ['hihat', 'open'],
  KeyV: ['hhpedal'],
  KeyT: ['crash'],
  KeyI: ['crash2'],
  KeyY: ['tom1'],
  KeyU: ['tom2'],
  KeyJ: ['floor'],
  KeyO: ['ridebell'],
  KeyK: ['ride'],
};

/** ride/ride bell and snare/cross stick share a staff position: the note menu switches a note between them */
export const PAIR: Record<string, string> = { ride: 'ridebell', ridebell: 'ride', snare: 'xstick', xstick: 'snare' };

/* articulations: what a pad shows, and which lanes take it */
export const ARTIC: Record<Articulation, { pad: string; lanes?: string[] }> = {
  accent: { pad: '>' },
  ghost: { pad: 'G', lanes: ['snare', 'tom1', 'tom2', 'floor'] },
  flam: { pad: 'F', lanes: ['snare', 'tom1', 'tom2', 'floor'] },
  open: { pad: 'OH', lanes: ['hihat'] },
};
export function articFits(tool: string, lane: string): boolean {
  const a = ARTIC[tool as Articulation];
  return !!a && (!a.lanes || a.lanes.includes(lane));
}
export const isArticulation = (v: unknown): v is Articulation => typeof v === 'string' && v in ARTIC;

const COUNT16 = ['', 'e', '&', 'a'];
const COUNT8 = ['', '&'];
const COUNT12 = ['', 'trip', 'let'];
/** The count syllable for a step: the beat number on the beat, then e & a / & / trip let. */
export function countLabel(stepInBeat: number, spb: number, beatNo: number): string {
  if (stepInBeat === 0) return String(beatNo);
  if (spb === 4) return COUNT16[stepInBeat] ?? '·';
  if (spb === 2) return COUNT8[stepInBeat] ?? '·';
  if (spb === 3) return COUNT12[stepInBeat] ?? '·';
  return '·';
}
/** sheet grid geometry: 1/16 everywhere; in 6/8 the beat is the eighth, split in two */
export function meterGrid(meter: string | undefined): { beats: number; spb: number } {
  const p = String(meter || '4/4').split('/');
  const n = parseInt(p[0] ?? '4', 10) || 4;
  const d = parseInt(p[1] ?? '4', 10) || 4;
  return d === 8 ? { beats: n, spb: 2 } : { beats: n, spb: 4 };
}

/** the pattern as it sounds: a repeated bar copies the bar before it */
export function resolvePattern(
  doc: Pick<SheetData, 'pattern' | 'marks' | 'repeats'>,
  perBar: number,
): { pattern: DrumPattern; marks: DrumMarks } {
  const reps = doc.repeats || [];
  const out: DrumPattern = {};
  const marks: DrumMarks = { ...(doc.marks || {}) };
  Object.keys(doc.pattern || {}).forEach((lane) => {
    const src = (doc.pattern[lane] || []).filter((s) => !reps.includes(Math.floor(s / perBar)));
    const all = src.slice();
    reps
      .slice()
      .sort((a, b) => a - b)
      .forEach((rb) => {
        all
          .filter((s) => Math.floor(s / perBar) === rb - 1)
          .forEach((s) => {
            all.push(s + perBar);
            const m = marks[lane + ':' + s];
            if (m) marks[lane + ':' + (s + perBar)] = m;
          });
      });
    out[lane] = all;
  });
  return { pattern: out, marks };
}

/* viewBox 640x420; the drummer sits at the bottom centre. kind: cymbal | hihat | drum | kick | pedal | bell | stick */
export const KIT: readonly KitPiece[] = [
  {
    id: 'kick',
    keys: ['B'],
    label: 'Kick',
    tone: 'kick',
    kind: 'kick',
    lx: 342,
    ly: 352,
    la: 'start',
    x: 322,
    y: 236,
    w: 128,
    h: 150,
  },
  {
    id: 'hhpedal',
    keys: ['V'],
    label: 'Pedal',
    tone: 'hihat',
    kind: 'pedal',
    lx: 124,
    ly: 401,
    la: 'middle',
    x: 102,
    y: 352,
    w: 32,
    h: 58,
  },
  {
    id: 'tom1',
    keys: ['Y'],
    label: 'Tom 1',
    tone: 'tom',
    kind: 'drum',
    lx: 268,
    ly: 93,
    la: 'middle',
    x: 268,
    y: 150,
    r: 40,
    lugs: 6,
  },
  {
    id: 'tom2',
    keys: ['U'],
    label: 'Tom 2',
    tone: 'tom',
    kind: 'drum',
    lx: 374,
    ly: 89,
    la: 'middle',
    x: 374,
    y: 150,
    r: 44,
    lugs: 6,
  },
  {
    id: 'snare',
    keys: ['H'],
    label: 'Snare',
    tone: 'snare',
    kind: 'drum',
    lx: 222,
    ly: 214,
    la: 'middle',
    x: 222,
    y: 284,
    r: 48,
    lugs: 10,
  },
  {
    id: 'xstick',
    keys: ['N'],
    label: 'Cross stick',
    tone: 'snare',
    kind: 'stick',
    lx: 226,
    ly: 362,
    la: 'middle',
    x: 252,
    y: 314,
    len: 62,
    ang: 36,
  },
  {
    id: 'floor',
    keys: ['J'],
    label: 'Floor tom',
    tone: 'tom',
    kind: 'drum',
    lx: 476,
    ly: 386,
    la: 'middle',
    x: 456,
    y: 302,
    r: 60,
    lugs: 8,
  },
  {
    id: 'hihat',
    keys: ['G', 'F'],
    label: 'Hi-hat',
    tone: 'hihat',
    kind: 'hihat',
    lx: 108,
    ly: 200,
    la: 'middle',
    x: 108,
    y: 262,
    r: 52,
  },
  {
    id: 'crash',
    keys: ['T'],
    label: 'Crash 1',
    tone: 'cymbal',
    kind: 'cymbal',
    lx: 156,
    ly: 26,
    la: 'middle',
    x: 156,
    y: 108,
    r: 68,
  },
  {
    id: 'crash2',
    keys: ['I'],
    label: 'Crash 2',
    tone: 'cymbal',
    kind: 'cymbal',
    lx: 466,
    ly: 18,
    la: 'middle',
    x: 466,
    y: 88,
    r: 56,
  },
  {
    id: 'ride',
    keys: ['K'],
    label: 'Ride',
    tone: 'cymbal',
    kind: 'cymbal',
    lx: 566,
    ly: 292,
    la: 'middle',
    x: 566,
    y: 206,
    r: 70,
  },
  {
    id: 'ridebell',
    keys: ['O'],
    label: 'Ride bell',
    tone: 'cymbal',
    kind: 'bell',
    lx: 566,
    ly: 124,
    la: 'middle',
    x: 566,
    y: 206,
    r: 19,
  },
];
