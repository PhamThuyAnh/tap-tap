import { softClip } from './tone';

describe('metronome soft clip', () => {
  it('leaves normal levels untouched and keeps loud peaks under full scale', () => {
    expect(softClip(0.5)).toBe(0.5);
    expect(softClip(-0.65)).toBe(-0.65);
    expect(softClip(1.1)).toBeGreaterThan(0.8);
    expect(softClip(1.1)).toBeLessThan(0.86);
    expect(softClip(-4)).toBeGreaterThan(-0.86);
    expect(softClip(0.9)).toBeLessThan(softClip(1.0));
  });
});
