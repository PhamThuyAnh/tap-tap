/* Runs the analysis off the main thread: the metronome and the editor keep their timing while it works. */
import { analyze, type Analysis } from './analyze';

export interface WorkerRequest {
  id: number;
  /** mono, at SR (22 050 Hz) */
  samples: Float32Array;
}
export type WorkerReply =
  | { id: number; type: 'progress'; stage: string; p: number }
  | { id: number; type: 'done'; result: Analysis }
  | { id: number; type: 'error'; message: string };

/* rough share of the time each stage takes, to turn stage progress into one bar */
const SPAN: Record<string, [number, number]> = {
  spectrum: [0, 0.3],
  separate: [0.3, 0.55],
  tempo: [0.55, 0.75],
  drums: [0.75, 1],
};

const post = (m: WorkerReply): void => (self as unknown as { postMessage(m: WorkerReply): void }).postMessage(m);

self.onmessage = (e: MessageEvent<WorkerRequest>): void => {
  const { id, samples } = e.data;
  let last = 0;
  try {
    const result = analyze(samples, (stage, p) => {
      const now = Date.now();
      if (now - last < 60 && p > 0) return;
      last = now;
      const [a, b] = SPAN[stage] ?? [0, 1];
      post({ id, type: 'progress', stage, p: a + (b - a) * p });
    });
    post({ id, type: 'done', result });
  } catch (err) {
    post({ id, type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
