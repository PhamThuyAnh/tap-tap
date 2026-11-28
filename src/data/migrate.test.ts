import { describe, expect, it } from 'vitest';
import { migrateList, migrateSheet, SCHEMA_VERSION, toSheet } from './migrate';

describe('migrateSheet', () => {
  it('upgrades a v0 (demo localStorage) record to the current schema', () => {
    const raw = {
      id: 'g-rock',
      title: 'Rock – basic 8ths',
      bpm: 100,
      meter: '4/4',
      bars: 2,
      pattern: { hihat: [2, 0, 2, 4], snare: [4, 12] },
      marks: { 'hihat:4': 'open', 'snare:4': 'accent', 'snare:99': 'ghost', 'kick:0': 'nope' },
      repeats: [1, 0, 5],
      created: '2026-11-09T09:00:00Z',
      updated: '2026-11-10T08:00:00Z',
    };
    const s = migrateSheet(raw, 3);
    expect(s).not.toBeNull();
    expect(s!.v).toBe(SCHEMA_VERSION);
    expect(s!.order).toBe(3);
    expect(s!.pattern.hihat).toEqual([0, 2, 4]); // sorted, deduplicated
    expect(s!.marks).toEqual({ 'hihat:4': 'open', 'snare:4': 'accent' }); // only marks on existing notes, valid names
    expect(s!.repeats).toEqual([1]); // bar 0 cannot repeat, bar 5 does not exist
    expect(s!.created).toBe('2026-11-09T09:00:00Z');
    expect(s!.updated).toBe('2026-11-10T08:00:00Z');
  });

  it('fills missing fields with safe defaults', () => {
    const s = migrateSheet({ title: 'x', pattern: {} });
    expect(s).toMatchObject({ title: 'x', bpm: 100, meter: '4/4', bars: 1, pattern: {}, marks: {}, repeats: [] });
    expect(s!.id).toMatch(/^m/);
    expect(typeof s!.created).toBe('string');
    expect(s!.updated).toBe(s!.created);
  });

  it('clamps the tempo and rejects unknown meters', () => {
    expect(migrateSheet({ title: 'a', bpm: 999, meter: '7/8', pattern: {} })).toMatchObject({ bpm: 250, meter: '4/4' });
    expect(migrateSheet({ title: 'a', bpm: 1, meter: '6/8', pattern: {} })).toMatchObject({ bpm: 50, meter: '6/8' });
  });

  it('returns null for things that are not sheets', () => {
    expect(migrateSheet(null)).toBeNull();
    expect(migrateSheet('nope')).toBeNull();
    expect(migrateSheet({ foo: 1 })).toBeNull();
    expect(migrateSheet([1, 2])).toBeNull();
  });

  it('keeps a newer version number untouched', () => {
    expect(migrateSheet({ v: 7, title: 'a', pattern: {} })!.v).toBe(7);
  });
});

describe('migrateList', () => {
  it('keeps order, drops junk and duplicate ids', () => {
    const list = migrateList([
      { id: 'a', title: 'A', pattern: {} },
      'junk',
      { id: 'a', title: 'A2', pattern: {} },
      { id: 'b', title: 'B', pattern: {} },
    ]);
    expect(list.map((s) => s.id)).toEqual(['a', 'b']);
    expect(list.map((s) => s.order)).toEqual([0, 1]);
  });
  it('returns an empty list for non-arrays', () => {
    expect(migrateList(null)).toEqual([]);
    expect(migrateList({})).toEqual([]);
  });
});

describe('toSheet', () => {
  it('strips storage bookkeeping', () => {
    const s = toSheet(migrateSheet({ id: 'x', title: 'X', pattern: {} }, 4)!);
    expect('v' in s).toBe(false);
    expect('order' in s).toBe(false);
    expect(s.id).toBe('x');
  });
});
