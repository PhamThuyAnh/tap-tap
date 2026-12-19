import { SAMPLE_SHEETS } from '@/data/presets';
import { fft, logBands, percussive, spectrogram, SR, HOP } from './dsp';
import { estimateTempo, fitGrid, novelty, peakPick } from './rhythm';
import { renderHits, renderSheet } from './synth';

/** a click track: one snare hit every beat at `bpm`, starting at `lead` seconds */
function clicks(bpm: number, beats: number, lead = 0.3): Float32Array {
  const hits = Array.from({ length: beats }, (_, i) => ({
    t: lead + (i * 60) / bpm,
    voice: 'snare' as const,
    vel: 0.6,
  }));
  return renderHits(hits, lead + (beats * 60) / bpm + 1, SR);
}

describe('dsp', () => {
  it('finds the bin of a sine with the FFT', () => {
    const n = 1024;
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = Math.sin((2 * Math.PI * 37 * i) / n);
    fft(re, im);
    let best = 0;
    for (let k = 1; k < n / 2; k++) if (Math.hypot(re[k]!, im[k]!) > Math.hypot(re[best]!, im[best]!)) best = k;
    expect(best).toBe(37);
  });
  it('builds log bands that cover the spectrum without gaps', () => {
    const b = logBands();
    expect(b.length).toBeGreaterThan(60);
    for (let i = 1; i < b.length; i++) expect(b[i]!.centre).toBeGreaterThan(b[i - 1]!.centre);
  });
  it('makes one spectrogram frame per hop', () => {
    const s = spectrogram(new Float32Array(SR));
    expect(s.frames).toBe(Math.floor(SR / HOP) + 1);
    expect(s.data.length).toBe(s.frames * s.bands);
  });
  it('keeps hits and drops a sustained tone in the percussive part', () => {
    const x = clicks(120, 8);
    for (let i = 0; i < x.length; i++) x[i]! += 0.3 * Math.sin((2 * Math.PI * 440 * i) / SR);
    const s = spectrogram(x);
    const p = percussive(s);
    const band = s.centres.findIndex((c) => c > 430);
    let before = 0;
    let after = 0;
    for (let t = 0; t < s.frames; t++) {
      before += s.data[t * s.bands + band]!;
      after += p.data[t * s.bands + band]!;
    }
    expect(after / before).toBeLessThan(0.35);
  });
});

describe('rhythm', () => {
  it.each([72, 100, 128, 150])('estimates %i BPM from a click track', (bpm) => {
    const s = spectrogram(clicks(bpm, 32));
    const est = estimateTempo(novelty(s), s.fps);
    expect(Math.abs(est.bpm - bpm)).toBeLessThan(1.5);
  });
  it('places the beats on the clicks', () => {
    const bpm = 110;
    const s = spectrogram(clicks(bpm, 24, 0.5));
    const nov = novelty(s);
    const beats = fitGrid(nov, s.fps, estimateTempo(nov, s.fps).bpm).map((f) => f / s.fps);
    expect(beats.length).toBeGreaterThanOrEqual(22);
    const first = beats.findIndex((b) => b > 0.45);
    for (let i = 0; i < 20; i++) {
      const want = 0.5 + ((first + i - first) * 60) / bpm + (beats[first]! - 0.5);
      expect(Math.abs(beats[first + i]! - want)).toBeLessThan(0.03);
    }
  });
  it('picks one peak per click', () => {
    const s = spectrogram(clicks(100, 16));
    const peaks = peakPick(novelty(s), { delta: 0.1 });
    expect(peaks.length).toBe(16);
  });
  it.each(SAMPLE_SHEETS.map((x) => [x.title, x] as const))('finds the tempo of the sample "%s"', (_t, sheet) => {
    const s = spectrogram(renderSheet(sheet, SR));
    const est = estimateTempo(novelty(percussive(s)), s.fps);
    expect(Math.abs(est.bpm - sheet.bpm)).toBeLessThan(2);
  });
});
