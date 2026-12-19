/* Test audio: a sheet played by the synth kit, optionally "humanised" (timing ±10 ms, velocity ±15 %) and over a
   backing band (bass on every beat, a chord pad that changes every bar, a little noise). Used by the unit tests and
   by the Playwright test, which writes it to a WAV file. Relative imports only. */
import { meterGrid } from '../data/lanes';
import { type SheetData } from '../data/types';
import { renderHits, rng, sheetHits } from './synth';

export interface FixtureOptions {
  humanise?: boolean;
  /** level of the backing band, 0 for none */
  band?: number;
  seed?: number;
  /** seconds of silence before bar 1 */
  lead?: number;
}

export function renderFixture(doc: SheetData, sr: number, o: FixtureOptions = {}): Float32Array {
  const lead = o.lead ?? 0.5;
  const seed = o.seed ?? 3;
  const { hits, dur } = sheetHits(doc, lead);
  const r = rng(seed);
  const played = o.humanise
    ? hits.map((h) => ({ ...h, t: h.t + (r() - 0.5) * 0.02, vel: Math.min(1, h.vel * (0.85 + 0.3 * r())) }))
    : hits;
  const x = renderHits(played, dur, sr, seed);
  const level = o.band ?? 0;
  if (!level) return x;
  const g = meterGrid(doc.meter);
  const beat = 60 / doc.bpm;
  const roots = [55, 55 * 1.335, 55 * 1.498, 55 * 1.26];
  let ph1 = 0;
  let ph2 = 0;
  const songEnd = lead + doc.bars * g.beats * beat;
  for (let i = 0; i < x.length; i++) {
    const t = i / sr;
    if (t < lead || t > songEnd) continue;
    const bt = (t - lead) / beat;
    const bar = Math.floor(bt / g.beats);
    const f = roots[bar % 4]!;
    const inNote = (bt % 1) * beat;
    const release = inNote < beat * 0.9 ? 1 : Math.max(0, 1 - (inNote - beat * 0.9) / (beat * 0.1));
    const benv = Math.min(1, inNote / 0.015) * Math.exp(-1.2 * inNote) * release;
    ph1 += f / sr;
    ph2 += (f * 4) / sr;
    const bass = Math.sin(2 * Math.PI * ph1) + 0.4 * Math.sin(4 * Math.PI * ph1) + 0.2 * Math.sin(6 * Math.PI * ph1);
    const penv = Math.min(1, ((bt % g.beats) * beat) / 0.05);
    const pad = Math.sin(2 * Math.PI * ph2) + Math.sin(2 * Math.PI * ph2 * 1.25) + Math.sin(2 * Math.PI * ph2 * 1.5);
    x[i]! += level * (0.6 * bass * benv + 0.15 * pad * penv + 0.03 * (r() * 2 - 1));
  }
  return x;
}

/** 16-bit PCM WAV, mono. */
export function encodeWav(x: Float32Array, sr: number): Uint8Array {
  let peak = 0;
  for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]!));
  const k = peak > 0.98 ? 0.98 / peak : 1;
  const buf = new ArrayBuffer(44 + x.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string): void => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, 'RIFF');
  v.setUint32(4, 36 + x.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++)
    v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, x[i]! * k)) * 32767), true);
  return new Uint8Array(buf);
}
