import Dexie, { type Table } from 'dexie';
import { migrateList, migrateSheet, SCHEMA_VERSION, toSheet, type StoredSheet } from './migrate';
import { type Sheet } from './types';

interface MetaRow {
  key: string;
  value: unknown;
}

/** The app's IndexedDB: one table of sheets (ordered as in the library) and a few bookkeeping rows. */
export class TapTapDB extends Dexie {
  sheets!: Table<StoredSheet, string>;
  meta!: Table<MetaRow, string>;
  constructor(name = 'taptap') {
    super(name);
    /* Dexie version 1 = schema version 1. Add `this.version(2).stores(…).upgrade(…)` next to a SCHEMA_VERSION bump. */
    this.version(1).stores({ sheets: 'id, order, updated', meta: 'key' });
  }
}

export const db = new TapTapDB();

const META_SEEDED = 'seeded';
const META_SCHEMA = 'schemaVersion';
/** The demo kept its sheets in localStorage; the first run after the switch brings them over. */
export const LEGACY_SHEETS_KEY = 'taptap.demo.sheets.v2';
export const LEGACY_SEEDED_KEY = 'taptap.demo.seeded.v1';
/** Presets that shipped before the seeded list existed (the demo's first four). */
const FIRST_SEEDS = ['g-rock', 'g-ballad', 'g-bossa', 'g-funk'];

async function getMeta<T>(d: TapTapDB, key: string): Promise<T | undefined> {
  const row = await d.meta.get(key);
  return row ? (row.value as T) : undefined;
}
const setMeta = (d: TapTapDB, key: string, value: unknown): Promise<string> => d.meta.put({ key, value });

function readLegacy(storage: Storage | null): { sheets: StoredSheet[] | null; seeded: string[] | null } {
  if (!storage) return { sheets: null, seeded: null };
  let sheets: StoredSheet[] | null = null;
  let seeded: string[] | null = null;
  try {
    const raw = JSON.parse(storage.getItem(LEGACY_SHEETS_KEY) || 'null') as unknown;
    if (Array.isArray(raw)) sheets = migrateList(raw);
  } catch {
    /* no legacy data */
  }
  try {
    const raw = JSON.parse(storage.getItem(LEGACY_SEEDED_KEY) || 'null') as unknown;
    if (Array.isArray(raw)) seeded = raw.filter((x): x is string => typeof x === 'string');
  } catch {
    /* no legacy data */
  }
  return { sheets, seeded };
}

/**
 * Loads the library. On the very first run the sample sheets are seeded once (and their ids remembered). Later a
 * sample added in a newer version shows up for people who already have sheets, while one they deleted never comes back.
 * A retired sample (`retired`: id → the `updated` stamp it was seeded with) is removed unless the user edited it.
 * Records written by an older schema are migrated on the way in and written back.
 */
export async function loadSheets(
  samples: readonly Sheet[],
  d: TapTapDB = db,
  storage: Storage | null = null,
  retired: Readonly<Record<string, string>> = {},
): Promise<Sheet[]> {
  return d.transaction('rw', d.sheets, d.meta, async () => {
    const dbRows = await d.sheets.orderBy('order').toArray();
    let rows = dbRows;
    let seeded = await getMeta<string[]>(d, META_SEEDED);
    if (!rows.length && seeded === undefined) {
      /* first run: the demo's localStorage data (same origin) or the samples */
      const legacy = readLegacy(storage);
      if (legacy.sheets && legacy.sheets.length) {
        rows = legacy.sheets;
        seeded = legacy.seeded ?? FIRST_SEEDS.slice();
      } else {
        rows = migrateList(samples);
        seeded = samples.map((s) => s.id);
      }
    }
    if (!Array.isArray(seeded)) seeded = FIRST_SEEDS.slice();
    rows = rows.filter((r) => !(retired[r.id] && r.updated === retired[r.id]));
    const have = new Set(rows.map((r) => r.id));
    const add = samples.filter((s) => !seeded!.includes(s.id) && !have.has(s.id));
    if (add.length) {
      rows = migrateList([...add, ...rows]);
      seeded = seeded.concat(add.map((s) => s.id));
    }
    /* normalise every row to the current schema; rewrite what changed */
    const fixed = rows.map((r, i) => migrateSheet(r, i)).filter((r): r is StoredSheet => !!r);
    fixed.forEach((r, i) => (r.order = i));
    const changed =
      fixed.length !== dbRows.length || fixed.some((r, i) => JSON.stringify(r) !== JSON.stringify(dbRows[i]));
    if (changed) {
      await d.sheets.clear();
      await d.sheets.bulkPut(fixed);
    }
    await setMeta(d, META_SEEDED, seeded);
    await setMeta(d, META_SCHEMA, SCHEMA_VERSION);
    return fixed.map(toSheet);
  });
}

/** Writes the whole library in this order (adds, updates and removes as needed). */
export async function saveSheets(list: readonly Sheet[], d: TapTapDB = db): Promise<void> {
  await d.transaction('rw', d.sheets, async () => {
    const keep = new Set(list.map((s) => s.id));
    const gone = (await d.sheets.toCollection().primaryKeys()).filter((k) => !keep.has(k));
    if (gone.length) await d.sheets.bulkDelete(gone);
    await d.sheets.bulkPut(list.map((s, i) => ({ ...s, v: SCHEMA_VERSION, order: i })));
  });
}

/** Writes one sheet (keeps its place in the library; new sheets go first). */
export async function saveSheet(sheet: Sheet, d: TapTapDB = db): Promise<void> {
  await d.transaction('rw', d.sheets, async () => {
    const cur = await d.sheets.get(sheet.id);
    let order = cur?.order;
    if (order === undefined) {
      const first = await d.sheets.orderBy('order').first();
      order = first ? first.order - 1 : 0;
    }
    await d.sheets.put({ ...sheet, v: SCHEMA_VERSION, order });
  });
}

export async function schemaVersionStored(d: TapTapDB = db): Promise<number | undefined> {
  return getMeta<number>(d, META_SCHEMA);
}
