import { resolveOctave } from './analyzeModel';
import { type Peak } from './peaks';

/* 100 frames a second: a beat at 166 BPM is 36.14 frames, at 83 BPM 72.29 */
const BEAT_166 = 6000 / 166;
/** snare onsets on the given beats (0-based, quarters of a bar, fractions allowed) of every bar */
const snares = (beats: number[], bars = 8, beatFrames = BEAT_166): Peak[] => {
  const out: Peak[] = [];
  for (let bar = 0; bar < bars; bar++)
    for (const b of beats)
      out.push({ frame: Math.round((bar * 4 + b) * beatFrames), cls: 'snare', value: 0.8, rel: 2 });
  return out.sort((a, b) => a.frame - b.frame);
};
const slow = { bpm: 83, candidates: [83, 166.5, 110.5] };

describe('resolveOctave', () => {
  it('doubles the tempo when, at the double, the snares sit two beats apart and never one (a backbeat)', () => {
    /* a 166 BPM groove, snare on 2 and 4, read by the autocorrelation as 83 */
    const t = resolveOctave(slow, snares([1, 3]));
    expect(t.bpm).toBe(166.5);
    expect(t.candidates).toEqual([166.5, 83, 110.5]);
    /* the same with double snares (16ths) on 4 and a snare on the "a" of 4 */
    expect(resolveOctave(slow, snares([1, 3, 3.25, 3.75])).bpm).toBe(166.5);
  });
  it('keeps a half-time feel and a real slow backbeat', () => {
    /* snare once a bar at 166 = on beat 3 at 83 */
    expect(resolveOctave(slow, snares([2])).bpm).toBe(83);
    /* a real 83 BPM backbeat */
    expect(resolveOctave(slow, snares([1, 3], 8, 2 * BEAT_166)).bpm).toBe(83);
  });
  it('keeps the tempo without a snare part or a double among the candidates', () => {
    expect(resolveOctave(slow, []).bpm).toBe(83);
    expect(resolveOctave({ bpm: 83, candidates: [83, 110.5] }, snares([1, 3])).bpm).toBe(83);
  });
});
