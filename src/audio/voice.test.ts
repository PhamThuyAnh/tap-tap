import { describe, expect, it } from 'vitest';
import { VOICE_SYLL, VOICE_WORDS, voiceLead } from './voice';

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
  it('caps the lead at 120 ms and returns 0 for silence', () => {
    const sr = 48000;
    const d = new Float32Array(sr);
    for (let i = Math.round(sr * 0.5); i < sr; i++) d[i] = 1;
    expect(voiceLead(buffer(d, sr))).toBe(0.12);
    expect(voiceLead(buffer(new Float32Array(1000), sr))).toBe(0);
  });
});

describe('count words', () => {
  it('has a clip for every syllable the subdivisions use', () => {
    for (const syl of Object.values(VOICE_SYLL)) for (const w of syl) if (w) expect(VOICE_WORDS).toContain(w);
    for (const n of ['1', '1acc', '2', '3', '4', '5', '6']) expect(VOICE_WORDS).toContain(n);
  });
});
