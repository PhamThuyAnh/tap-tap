/* Runs the analysis off the main thread: the metronome and the editor keep their timing while it works.
   Jobs: the whole DSP analysis; the drum model in three steps over several Workers (client.ts drives them):
   1. 'part': one slice of the track through the convolutional part (local, so the slices are exact), with the
      spectrogram and its percussive split; the slice's projection stays here, its first and last rows go back;
   2. 'recur': the recurrent part over the slice, warmed up on the neighbours' rows, giving the activations;
   3. 'finish': beat grid and hits from the joined slices, done by one of those same Workers. */
import { analyze, type Analysis } from './analyze';
import { percussive } from './dsp';
import { fromActivations, linearSpec, specOf } from './model/analyzeModel';
import { modelFeatures } from './model/features';
import {
  joinProjections,
  parseWeights,
  sliceProjection,
  type Activations,
  type Projection,
  type Weights,
} from './model/frameRnn';
import { projectModel, recurModel } from './model/run';

export type WorkerRequest =
  /** mono at SR (22 050 Hz) */
  | { id: number; kind: 'dsp'; samples: Float32Array }
  /**
   * The convolutional part on track frames [keep0, keep1) of T. `samples` (at MODEL_SR) starts at track sample
   * `sampleOffset` and covers the frames [from, to) the model reads (keep0 − 4 … keep1 + 4). Replies with the
   * spectrogram, its percussive part and the first and last `warmup` rows of the projection.
   */
  | {
      id: number;
      kind: 'part';
      samples: Float32Array;
      sampleOffset: number;
      from: number;
      to: number;
      T: number;
      keep0: number;
      keep1: number;
      warmup: number;
      weights: ArrayBuffer;
    }
  /** the recurrent part over the projection kept from request `part`, between the neighbours' rows */
  | { id: number; kind: 'recur'; part: number; before: Projection | null; after: Projection | null }
  /** the joined slices of the whole part: `frames` × `bins` rows of the spectrogram and its percussive part */
  | {
      id: number;
      kind: 'finish';
      duration: number;
      frames: number;
      bins: number;
      spec: Float32Array;
      act: Activations;
      perc: Float32Array;
    };

/** One slice's convolutional result: rows [offset, offset + frames) of the track. */
export interface PartReply {
  id: number;
  type: 'part';
  offset: number;
  frames: number;
  bins: number;
  /** linear spectrogram, frame-major */
  spec: Float32Array;
  perc: Float32Array;
  /** the first and the last rows of the projection, for the neighbours' warm-up */
  head: Projection;
  tail: Projection;
}

export type WorkerReply =
  | { id: number; type: 'progress'; stage: string; p: number }
  | { id: number; type: 'done'; result: Analysis }
  | PartReply
  | { id: number; type: 'act'; act: Activations }
  | { id: number; type: 'error'; message: string };

/* rough share of the time each DSP stage takes, to turn stage progress into one bar */
const SPAN: Record<string, [number, number]> = {
  spectrum: [0, 0.3],
  separate: [0.3, 0.55],
  tempo: [0.55, 0.75],
  drums: [0.75, 1],
};
/* the same for a model slice's first step: features (FFT), the convolutions, the harmonic/percussive split */
const PART: Record<string, [number, number]> = {
  features: [0, 0.22],
  model: [0.22, 0.9],
  separate: [0.9, 1],
};
/* the time median of the percussive split reaches this many frames either side */
const SPLIT_REACH = 8;

/** Projections waiting for their 'recur' request, by the id of the 'part' request that made them. */
const kept = new Map<number, { w: Weights; proj: Projection }>();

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
      const step = (stage: keyof typeof PART, p: number): void => {
        const [a, b] = PART[stage]!;
        progress('listen', a + (b - a) * p);
      };
      const w = parseWeights(m.weights);
      const input = modelFeatures(m.samples, m.from, m.to, m.sampleOffset, (p) => step('features', p));
      const proj = projectModel(w, input, m.keep0, m.keep1, m.T, (p) => step('model', p));
      kept.set(m.id, { w, proj });
      const bins = input.bins;
      const spec = linearSpec(input);
      /* the split is local, so it runs on the kept rows plus the median's reach */
      const s0 = Math.max(0, m.keep0 - SPLIT_REACH - m.from);
      const s1 = Math.min(input.frames, m.keep1 + SPLIT_REACH - m.from);
      const perc = percussive({ ...spec, data: spec.data.subarray(s0 * bins, s1 * bins), frames: s1 - s0 }, (p) =>
        step('separate', p),
      );
      const a = m.keep0 - m.from;
      const b = m.keep1 - m.from;
      const W = Math.min(proj.frames, m.warmup);
      const reply: PartReply = {
        id: m.id,
        type: 'part',
        offset: m.keep0,
        frames: m.keep1 - m.keep0,
        bins,
        spec: spec.data.slice(a * bins, b * bins),
        perc: perc.data.slice((a - s0) * bins, (b - s0) * bins),
        head: sliceProjection(proj, 0, W),
        tail: sliceProjection(proj, proj.frames - W, proj.frames),
      };
      post(reply, [
        reply.spec.buffer,
        reply.perc.buffer,
        reply.head.fw.buffer,
        reply.head.bw.buffer,
        reply.tail.fw.buffer,
        reply.tail.bw.buffer,
      ]);
    } else if (m.kind === 'recur') {
      const k = kept.get(m.part);
      kept.delete(m.part);
      if (!k) throw new Error('no-part');
      const parts = [m.before, k.proj, m.after].filter((p): p is Projection => !!p);
      const all = recurModel(k.w, joinProjections(parts), (p) => progress('listen', p));
      const b0 = m.before?.frames ?? 0;
      const n = k.proj.frames;
      const C = all.data.length / all.frames;
      const act: Activations = { frames: n, data: all.data.slice(b0 * C, (b0 + n) * C) };
      post({ id: m.id, type: 'act', act }, [act.data.buffer]);
    } else {
      progress('tempo', 0);
      const result = fromActivations(m.duration, specOf(m.spec, m.frames, m.bins), m.act, m.perc, (p) =>
        progress('tempo', p),
      );
      post({ id: m.id, type: 'done', result });
    }
  } catch (err) {
    post({ id: m.id, type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
