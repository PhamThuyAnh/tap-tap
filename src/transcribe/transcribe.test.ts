import { SAMPLE_SHEETS } from '@/data/presets';
import { analyze } from './analyze';
import { detectBaseline } from './detect';
import { percussive, spectrogram, SR } from './dsp';
import { score } from './evaluate';
import { renderFixture } from './fixtures';
import { defaultReview, toSheet } from './quantize';

/* End to end on the four sample sheets played by the app's own synth kit: does the transcription give the sheet back?
   Scores are F-measures on exact 1/16 steps (precision and recall together; 1 = every note right, nothing extra). */
const T = 60_000;

describe.each(SAMPLE_SHEETS.map((s) => [s.title, s] as const))('transcribing "%s"', (_title, sheet) => {
  it(
    'clean drums: tempo, bars and notes',
    () => {
      const a = analyze(renderFixture(sheet, SR));
      const r = toSheet(a, defaultReview(), 'x');
      expect(Math.abs(r.doc.bpm - sheet.bpm)).toBeLessThanOrEqual(1);
      expect(r.doc.bars).toBe(sheet.bars);
      const sc = score(sheet, r.doc);
      /* tuned on real recordings (MDB Drums, see scripts/eval): toms and cymbals must stand out a lot, so the
         synth kit's tom fills and soft ride notes are partly missed */
      expect(sc.f).toBeGreaterThan(0.82);
      expect(sc.lanes.kick!.f).toBeGreaterThan(0.95);
      expect(sc.lanes.snare!.f).toBeGreaterThan(0.88);
    },
    T,
  );
  it(
    'humanised drums over a backing band, and better than the band-energy baseline',
    () => {
      const x = renderFixture(sheet, SR, { humanise: true, band: 0.25 });
      const a = analyze(x);
      const r = toSheet(a, defaultReview(), 'x');
      const sc = score(sheet, r.doc);
      expect(Math.abs(r.doc.bpm - sheet.bpm)).toBeLessThanOrEqual(1);
      expect(sc.f).toBeGreaterThan(0.78);
      const base = toSheet({ ...a, hits: detectBaseline(percussive(spectrogram(x))) }, defaultReview(), 'x');
      expect(sc.f - score(sheet, base.doc).f).toBeGreaterThan(0.25);
    },
    T,
  );
});

it('gives the same result every run', () => {
  const x = renderFixture(SAMPLE_SHEETS[2]!, SR, { band: 0.25 });
  expect(analyze(x)).toEqual(analyze(x));
});

it('returns no hits and no beats for silence', () => {
  const a = analyze(new Float32Array(SR * 3));
  expect(a.hits).toEqual([]);
  expect(a.beats).toEqual([]);
});
