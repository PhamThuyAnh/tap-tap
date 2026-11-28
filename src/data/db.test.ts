import { beforeEach, describe, expect, it } from 'vitest';
import {
  LEGACY_SEEDED_KEY,
  LEGACY_SHEETS_KEY,
  loadSheets,
  saveSheet,
  saveSheets,
  schemaVersionStored,
  TapTapDB,
} from './db';
import { SCHEMA_VERSION } from './migrate';
import { type Sheet } from './types';

const sample = (id: string, title = id): Sheet => ({
  id,
  title,
  bpm: 100,
  meter: '4/4',
  bars: 1,
  pattern: {},
  marks: {},
  repeats: [],
});
const SAMPLES: Sheet[] = [sample('g-rock'), sample('g-ballad')];

let n = 0;
let d: TapTapDB;
beforeEach(() => {
  d = new TapTapDB('taptap-test-' + ++n);
});

describe('loadSheets', () => {
  it('seeds the samples once on first run and records the schema version', async () => {
    const list = await loadSheets(SAMPLES, d);
    expect(list.map((s) => s.id)).toEqual(['g-rock', 'g-ballad']);
    expect(await schemaVersionStored(d)).toBe(SCHEMA_VERSION);
    const again = await loadSheets(SAMPLES, d);
    expect(again.map((s) => s.id)).toEqual(['g-rock', 'g-ballad']);
  });

  it('never brings back a sample the user deleted, but adds a sample from a newer version', async () => {
    await loadSheets(SAMPLES, d);
    await saveSheets([sample('mine'), sample('g-ballad')], d); // user deleted g-rock and added their own
    const list = await loadSheets([...SAMPLES, sample('g-new')], d);
    expect(list.map((s) => s.id)).toEqual(['g-new', 'mine', 'g-ballad']);
  });

  it('removes a retired sample the user never edited and keeps one they changed', async () => {
    const stamp = '2026-11-10T08:00:00Z';
    const old = (id: string): Sheet => ({ ...sample(id), created: stamp, updated: stamp });
    await loadSheets([sample('g-rock'), old('g-old'), old('g-old2')], d);
    await saveSheet({ ...old('g-old2'), title: 'Mine now', updated: '2026-11-20T10:00:00Z' }, d);
    const list = await loadSheets([sample('g-rock')], d, null, { 'g-old': stamp, 'g-old2': stamp });
    expect(list.map((s) => s.id)).toEqual(['g-rock', 'g-old2']);
    expect((await loadSheets([sample('g-rock')], d, null, { 'g-old': stamp })).map((s) => s.id)).toEqual([
      'g-rock',
      'g-old2',
    ]);
  });

  it('imports the demo localStorage data on first run instead of the samples', async () => {
    const storage = {
      [LEGACY_SHEETS_KEY]: JSON.stringify([
        { id: 'old', title: 'Old', bpm: 90, meter: '3/4', bars: 2, pattern: { kick: [0] } },
      ]),
      [LEGACY_SEEDED_KEY]: JSON.stringify(['g-rock']),
    } as Record<string, string>;
    const fake = { getItem: (k: string) => storage[k] ?? null } as unknown as Storage;
    const list = await loadSheets(SAMPLES, d, fake);
    // g-rock was seen (deleted) in the demo, g-ballad is new to this browser → added in front
    expect(list.map((s) => s.id)).toEqual(['g-ballad', 'old']);
    expect(list[1]).toMatchObject({ meter: '3/4', marks: {}, repeats: [] });
  });

  it('migrates records written by an older schema in place', async () => {
    await d.sheets.put({
      id: 'legacy',
      title: 'L',
      bpm: 500,
      meter: '4/4',
      bars: 1,
      pattern: { snare: [4, 4] },
      marks: {},
      repeats: [],
      v: 0,
      order: 0,
    });
    await d.meta.put({ key: 'seeded', value: ['g-rock', 'g-ballad'] });
    const list = await loadSheets(SAMPLES, d);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: 'legacy', bpm: 250, pattern: { snare: [4] } });
    expect((await d.sheets.get('legacy'))!.v).toBe(SCHEMA_VERSION);
  });
});

describe('saveSheets / saveSheet', () => {
  it('writes the list in order and removes what is gone', async () => {
    await loadSheets(SAMPLES, d);
    await saveSheets([sample('b'), sample('a')], d);
    expect((await loadSheets(SAMPLES, d)).map((s) => s.id)).toEqual(['b', 'a']);
  });
  it('keeps a saved sheet in its place and puts a new one first', async () => {
    await saveSheets([sample('a'), sample('b')], d);
    await saveSheet({ ...sample('b'), title: 'B2' }, d);
    await saveSheet(sample('c'), d);
    const list = await loadSheets([], d);
    expect(list.map((s) => s.id + ':' + s.title)).toEqual(['c:c', 'a:a', 'b:B2']);
  });
});
