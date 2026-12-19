/* Runs the analysis off the main thread: the metronome and the editor keep their timing while it works.
   Three jobs: the whole DSP analysis; one slice of the drum model (several Workers run slices in parallel); and the
   model's finishing step (beat grid and hits from the joined slices). */
import { analyze, type Analysis } from './analyze';
import { fromActivations, percussiveOf } from './model/analyzeModel';
import { modelFeatures, type ModelInput } from './model/features';
import { parseWeights, type Activations } from './model/frameRnn';
import { runModel } from './model/run';

export type WorkerRequest =
  /** mono at SR (22 050 Hz) */
  | { id: number; kind: 'dsp'; samples: Float32Array }
  /**
   * The model on track frames [t0, t1) of T. `samples` (at MODEL_SR) starts at track sample `sampleOffset` and covers
   * the frames [from, to) the model reads (t0 − 4 … t1 + 4). Replies with the features and activations of [keep0, keep1).
   */
  | {
      id: number;
      kind: 'part';
      samples: Float32Array;
      sampleOffset: number;
      from: number;
      to: number;
      t0: number;
      t1: number;
      T: number;
      keep0: number;
      keep1: number;
      weights: ArrayBuffer;
    }
  | { id: number; kind: 'finish'; duration: number; input: ModelInput; act: Activations; perc: Float32Array };

export type WorkerReply =
  | { id: number; type: 'progress'; stage: string; p: number }
  | { id: number; type: 'done'; result: Analysis }
  | { id: number; type: 'part'; input: ModelInput; act: Activations; perc: Float32Array }
  | { id: number; type: 'error'; message: string };

/* rough share of the time each DSP stage takes, to turn stage progress into one bar */
const SPAN: Record<string, [number, number]> = {
  spectrum: [0, 0.3],
  separate: [0.3, 0.55],
  tempo: [0.55, 0.75],
  drums: [0.75, 1],
};

const post = (m: WorkerReply, transfer: Transferable[] = []): void =>
  (self as unknown as { postMessage(m: WorkerReply, t: Transferable[]): void }).postMessage(m, transfer);

function throttle(id: number): (stage: string, p: number) => void {
  let last = 0;
  return (stage, p) => {
    const now = Date.now();
    if (now - last < 60 && p > 0 && p < 1) return;
    last = now;
    post({ id, type: 'progress', stage, p });
  };
}

self.onmessage = (e: MessageEvent<WorkerRequest>): void => {
  const m = e.data;
  const progress = throttle(m.id);
  try {
    if (m.kind === 'dsp') {
      const result = analyze(m.samples, (stage, p) => {
        const [a, b] = SPAN[stage] ?? [0, 1];
        progress(stage, a + (b - a) * p);
      });
      post({ id: m.id, type: 'done', result });
    } else if (m.kind === 'part') {
      const w = parseWeights(m.weights);
      const input = modelFeatures(m.samples, m.from, m.to, m.sampleOffset);
      progress('listen', 0.1);
      const act = runModel(w, input, m.t0, m.t1, m.T, (p) => progress('listen', 0.1 + 0.9 * p));
      const bins = input.bins;
      const keepInput: ModelInput = {
        offset: m.keep0,
        frames: m.keep1 - m.keep0,
        bins,
        data: input.data.slice((m.keep0 - m.from) * bins, (m.keep1 - m.from) * bins),
      };
      const C = act.data.length / act.frames;
      const keepAct: Activations = {
        frames: m.keep1 - m.keep0,
        data: act.data.slice((m.keep0 - m.t0) * C, (m.keep1 - m.t0) * C),
      };
      /* the harmonic/percussive split is local (±8 frames), so each slice does its own share */
      const perc = percussiveOf(input, m.keep0, m.keep1);
      post({ id: m.id, type: 'part', input: keepInput, act: keepAct, perc }, [
        keepInput.data.buffer,
        keepAct.data.buffer,
        perc.buffer,
      ]);
    } else {
      progress('tempo', 0);
      const result = fromActivations(m.duration, m.input, m.act, m.perc);
      post({ id: m.id, type: 'done', result });
    }
  } catch (err) {
    post({ id: m.id, type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
