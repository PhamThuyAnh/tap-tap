import { describe, expect, it } from 'vitest';
import { countWord, VOICE_WORDS, voiceGain, voiceLead } from './voice';

function buffer(samples: Float32Array, sampleRate = 48000): AudioBuffer {
  return { getChannelData: () => samples, sampleRate, duration: samples.length / sampleRate } as unknown as AudioBuffer;
}

describe('voiceLead', () => {
  it('finds where a word is heard to start: half of the peak loudness', () => {
    const sr = 48000;
    const d = new Float32Array(sr); // 1 s
    // 60 ms of silence, then a soft consonant (0.1), then the vowel (1.0) from 100 ms
    for (let i = Math.round(sr * 0.06); i < Math.round(sr * 0.1); i++) d[i] = 0.1;
    for (let i = Math.round(sr * 0.1); i < Math.round(sr * 0.3); i++) d[i] = 1;
    const lead = voiceLead(buffer(d, sr));
    expect(lead).toBeGreaterThanOrEqual(0.095);
    expect(lead).toBeLessThanOrEqual(0.105);
  });
  it('skips a leading fricative ("s-ix") and lands on the vowel', () => {
    const sr = 48000;
    const d = new Float32Array(sr / 2);
    /* 150 ms of loud noise (an "s": zero crossings on nearly every sample), then a 200 Hz vowel */
    let seed = 1;
    for (let i = 0; i < Math.round(sr * 0.15); i++) {
      seed = (seed * 16807) % 2147483647;
      d[i] = (seed / 2147483647 - 0.5) * 1.6;
    }
    for (let i = Math.round(sr * 0.15); i < d.length; i++) d[i] = 0.8 * Math.sin((i / sr) * 2 * Math.PI * 200);
    const lead = voiceLead(buffer(d, sr));
    expect(lead).toBeGreaterThanOrEqual(0.145);
    expect(lead).toBeLessThanOrEqual(0.16);
  });
  it('caps the lead at 200 ms and returns 0 for silence', () => {
    const sr = 48000;
    const d = new Float32Array(sr);
    for (let i = Math.round(sr * 0.5); i < sr; i++) d[i] = 1;
    expect(voiceLead(buffer(d, sr))).toBe(0.2);
    expect(voiceLead(buffer(new Float32Array(1000), sr))).toBe(0);
  });
});

describe('voiceGain', () => {
  const sr = 48000;
  const tone = (amp: number): AudioBuffer => {
    const d = new Float32Array(sr / 2);
    for (let i = 0; i < d.length; i++) d[i] = amp * Math.sign(Math.sin((i / sr) * 2 * Math.PI * 200));
    return buffer(d, sr);
  };
  it('lifts a quiet clip so its loudest 50 ms reaches about -12 dBFS', () => {
    const g = voiceGain(tone(0.03)); // -30 dBFS
    expect(g * 0.03).toBeCloseTo(0.25, 2);
  });
  it('never attenuates a loud clip and never boosts more than 16 times', () => {
    expect(voiceGain(tone(0.8))).toBe(1);
    expect(voiceGain(tone(0.001))).toBe(16);
    expect(voiceGain(buffer(new Float32Array(1000), sr))).toBe(1);
  });
});

describe('count words', () => {
  it('counts "ONE 2 3 4" in every bar (up to six), nothing on subdivisions', () => {
    expect([0, 1, 2, 3, 4, 5].map((b) => countWord(b, 0))).toEqual(['1acc', '2', '3', '4', '5', '6']);
    expect([1, 2, 3].map((s) => countWord(1, s))).toEqual([null, null, null]);
    for (let b = 0; b < 8; b++) expect(VOICE_WORDS).toContain(countWord(b, 0));
  });
});
