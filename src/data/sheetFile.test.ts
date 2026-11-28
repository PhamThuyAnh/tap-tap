import { describe, expect, it } from 'vitest';
import { SAMPLE_SHEETS } from './presets';
import { FILE_FORMAT, safeFileName, sheetFromJson, sheetToJson } from './sheetFile';

describe('sheet file', () => {
  it('round-trips every sample sheet without its browser id', () => {
    for (const s of SAMPLE_SHEETS) {
      const text = sheetToJson(s);
      const parsed = JSON.parse(text) as { app: string; format: number; sheet: Record<string, unknown> };
      expect(parsed.app).toBe('tap&tap');
      expect(parsed.format).toBe(FILE_FORMAT);
      expect('id' in parsed.sheet).toBe(false);
      const back = sheetFromJson(text);
      const { id: _id, ...data } = s;
      expect(back).toEqual({ ...data, marks: data.marks ?? {}, repeats: data.repeats ?? [] });
    }
  });

  it('rejects files that are not tap&tap sheets', () => {
    expect(() => sheetFromJson('{"hello":1}')).toThrow();
    expect(() => sheetFromJson('not json')).toThrow();
    expect(() => sheetFromJson(JSON.stringify({ app: 'tap&tap', format: 99, sheet: {} }))).toThrow(/newer/);
    expect(() =>
      sheetFromJson(
        JSON.stringify({ app: 'tap&tap', format: 1, sheet: { title: 'x', bpm: 100, meter: '5/4', pattern: {} } }),
      ),
    ).toThrow(/missing/);
  });

  it('clamps the tempo and defaults marks and repeats', () => {
    const s = sheetFromJson(
      JSON.stringify({ app: 'tap&tap', format: 1, sheet: { title: 'x', bpm: 999, meter: '6/8', pattern: {} } }),
    );
    expect(s).toMatchObject({ bpm: 250, bars: 1, marks: {}, repeats: [] });
  });

  it('builds a safe file name', () => {
    expect(safeFileName('Rock / fills: "A"?')).toBe('Rock - fills- -A-.taptap.json');
    expect(safeFileName('')).toBe('sheet.taptap.json');
  });
});
