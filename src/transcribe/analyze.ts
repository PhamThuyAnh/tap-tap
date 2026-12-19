/* The whole analysis, from mono samples at SR to beats and drum hits. Pure: no DOM, no Web Audio, so it runs in the
   Worker and in the unit tests alike. Turning the result into a sheet (with the review's choices) is quantize.ts. */
import { detectDrums, type DrumHit } from './detect';
import { percussive, spectrogram, SR } from './dsp';
import { estimateTempo, fitGrid, harmonicChange, novelty } from './rhythm';

export interface Analysis {
  /** seconds analysed */
  duration: number;
  /** tempo of the tracked beat */
  bpm: number;
  /** other tempo candidates, best first */
  candidates: number[];
  /** beat times in seconds (one tempo, following small drifts) */
  beats: number[];
  hits: DrumHit[];
  /** harmonic change over time (see rhythm.ts), for telling beat 1 from beat 3 */
  harm?: { fps: number; values: Float32Array };
  /** which detector found the hits: the DSP one (default) or the ADTOF model ("high accuracy") */
  source?: 'dsp' | 'model';
}

export type Progress = (stage: 'spectrum' | 'separate' | 'tempo' | 'drums', p: number) => void;

export function analyze(samples: Float32Array, onProgress?: Progress): Analysis {
  const spec = spectrogram(samples, (p) => onProgress?.('spectrum', p));
  const perc = percussive(spec, (p) => onProgress?.('separate', p));
  onProgress?.('tempo', 0);
  const nov = novelty(perc);
  const tempo = estimateTempo(nov, perc.fps);
  const beats = fitGrid(nov, perc.fps, tempo.bpm).map((f) => f / perc.fps);
  const hits = detectDrums(perc, spec, (p) => onProgress?.('drums', p));
  const harm = harmonicChange(spec, perc);
  return { duration: samples.length / SR, bpm: tempo.bpm, candidates: tempo.candidates, beats, hits, harm };
}
