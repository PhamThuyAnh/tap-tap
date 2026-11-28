import { clampBpm, isArticulation, isMeter } from './lanes';
import { type DrumMarks, type DrumPattern, type Sheet } from './types';

/** Version of the record shape in IndexedDB. Bump it and extend `migrateSheet` when the shape changes. */
export const SCHEMA_VERSION = 1;

/** A sheet as stored: the sheet, the schema version it was written with, and its place in the library. */
export interface StoredSheet extends Sheet {
  v: number;
  order: number;
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const isoOrUndefined = (x: unknown): string | undefined =>
  typeof x === 'string' && !isNaN(Date.parse(x)) ? x : undefined;

function cleanSteps(x: unknown): number[] {
  if (!Array.isArray(x)) return [];
  const out = new Set<number>();
  for (const v of x) if (typeof v === 'number' && Number.isInteger(v) && v >= 0) out.add(v);
  return [...out].sort((a, b) => a - b);
}
function cleanPattern(x: unknown): DrumPattern {
  const out: DrumPattern = {};
  if (!isObj(x)) return out;
  for (const [lane, steps] of Object.entries(x)) {
    const s = cleanSteps(steps);
    if (s.length) out[lane] = s;
  }
  return out;
}
function cleanMarks(x: unknown, pattern: DrumPattern): DrumMarks {
  const out: DrumMarks = {};
  if (!isObj(x)) return out;
  for (const [key, mark] of Object.entries(x)) {
    const at = key.lastIndexOf(':');
    if (at < 0 || !isArticulation(mark)) continue;
    const lane = key.slice(0, at);
    const step = Number(key.slice(at + 1));
    if (pattern[lane]?.includes(step)) out[key] = mark;
  }
  return out;
}

let seq = 0;
const freshId = (): string => 'm' + Date.now().toString(36) + (++seq).toString(36);

/**
 * Normalises a stored record from any known shape to the current one. Returns null when it is not a sheet at all.
 * - v0 (no `v`): the demo's localStorage shape — `marks`, `repeats`, dates may be missing; nothing is validated.
 * - v1: the current shape.
 * Unknown newer versions are kept as they are (fields the current code knows are still cleaned).
 */
export function migrateSheet(raw: unknown, order = 0): StoredSheet | null {
  if (!isObj(raw)) return null;
  const v = typeof raw.v === 'number' ? raw.v : 0;
  if (typeof raw.title !== 'string' && typeof raw.pattern !== 'object') return null;
  const now = new Date().toISOString();
  const pattern = cleanPattern(raw.pattern);
  const bars = Math.max(1, typeof raw.bars === 'number' ? raw.bars | 0 : 1);
  const sheet: StoredSheet = {
    id: typeof raw.id === 'string' && raw.id ? raw.id : freshId(),
    title: typeof raw.title === 'string' ? raw.title : 'Untitled sheet',
    bpm: clampBpm(typeof raw.bpm === 'number' && isFinite(raw.bpm) ? raw.bpm : 100),
    meter: isMeter(raw.meter) ? raw.meter : '4/4',
    bars,
    pattern,
    marks: cleanMarks(raw.marks, pattern),
    repeats: cleanSteps(raw.repeats).filter((b) => b >= 1 && b < bars),
    created: isoOrUndefined(raw.created) ?? isoOrUndefined(raw.updated) ?? now,
    updated: isoOrUndefined(raw.updated) ?? isoOrUndefined(raw.created) ?? now,
    v: Math.max(v, SCHEMA_VERSION),
    order: typeof raw.order === 'number' ? raw.order : order,
  };
  return sheet;
}

/** Normalises a whole list (e.g. the demo's localStorage array); invalid entries are dropped, order follows the array. */
export function migrateList(raw: unknown): StoredSheet[] {
  if (!Array.isArray(raw)) return [];
  const out: StoredSheet[] = [];
  const seen = new Set<string>();
  raw.forEach((item, i) => {
    const s = migrateSheet(item, i);
    if (s && !seen.has(s.id)) {
      seen.add(s.id);
      s.order = out.length;
      out.push(s);
    }
  });
  return out;
}

/** The sheet without its storage bookkeeping. */
export function toSheet(s: StoredSheet): Sheet {
  const { v: _v, order: _o, ...sheet } = s;
  return sheet;
}
