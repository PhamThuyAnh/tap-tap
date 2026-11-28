import { describe, expect, it } from 'vitest';
import { articFits, clampBpm, countLabel, DRUM_KEYS, KIT, LANES, meterGrid, resolvePattern } from './lanes';

describe('meterGrid / countLabel', () => {
  it('uses 1/16 steps in x/4 and eighths split in two in 6/8', () => {
    expect(meterGrid('4/4')).toEqual({ beats: 4, spb: 4 });
    expect(meterGrid('2/4')).toEqual({ beats: 2, spb: 4 });
    expect(meterGrid('6/8')).toEqual({ beats: 6, spb: 2 });
    expect(meterGrid(undefined)).toEqual({ beats: 4, spb: 4 });
  });
  it('counts 1 e & a, 1 &, 1 trip let', () => {
    expect([0, 1, 2, 3].map((i) => countLabel(i, 4, 2))).toEqual(['2', 'e', '&', 'a']);
    expect([0, 1].map((i) => countLabel(i, 2, 5))).toEqual(['5', '&']);
    expect([0, 1, 2].map((i) => countLabel(i, 3, 1))).toEqual(['1', 'trip', 'let']);
  });
});

describe('resolvePattern', () => {
  it('copies the previous bar (and its marks) into a repeated bar', () => {
    const r = resolvePattern(
      { pattern: { kick: [0, 8, 16], snare: [4] }, marks: { 'kick:8': 'accent' }, repeats: [1] },
      16,
    );
    expect(r.pattern.kick).toEqual([0, 8, 16, 24]); // bar 1's own note (16) is replaced by the copy of bar 0
    expect(r.pattern.snare).toEqual([4, 20]);
    expect(r.marks).toMatchObject({ 'kick:8': 'accent', 'kick:24': 'accent' });
  });
  it('chains repeats: bar 2 repeating bar 1 repeating bar 0', () => {
    const r = resolvePattern({ pattern: { kick: [0] }, marks: {}, repeats: [1, 2] }, 16);
    expect(r.pattern.kick).toEqual([0, 16, 32]);
  });
});

describe('lanes and keys', () => {
  it('maps every drum key to a lane', () => {
    for (const [code, [lane]] of Object.entries(DRUM_KEYS)) {
      expect(code).toMatch(/^Key[A-Z]$/);
      expect(LANES.some((l) => l.id === lane)).toBe(true);
    }
  });
  it('has a kit piece for every lane', () => {
    for (const l of LANES) expect(KIT.some((p) => p.id === l.id)).toBe(true);
  });
  it('limits articulations to the drums that take them', () => {
    expect(articFits('ghost', 'snare')).toBe(true);
    expect(articFits('ghost', 'hihat')).toBe(false);
    expect(articFits('open', 'hihat')).toBe(true);
    expect(articFits('open', 'ride')).toBe(false);
    expect(articFits('accent', 'kick')).toBe(true);
    expect(articFits('nope', 'kick')).toBe(false);
  });
  it('clamps BPM to 50–250 and rounds', () => {
    expect(clampBpm(10)).toBe(50);
    expect(clampBpm(300)).toBe(250);
    expect(clampBpm(120.6)).toBe(121);
  });
});
