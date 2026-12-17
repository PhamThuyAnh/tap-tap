/* The main-thread side of the transcription: decode a file, cut the chosen part, down-mix and resample it to the
   analysis rate (Web Audio does both), and hand it to the Worker. Nothing is uploaded or stored. */
import { type Analysis } from './analyze';
import { SR } from './dsp';
import type { WorkerReply, WorkerRequest } from './worker';

/** The longest part that can be transcribed at once (seconds). */
export const MAX_SECTION = 120;

type OfflineCtor = typeof OfflineAudioContext;
function offlineCtor(): OfflineCtor | null {
  const w = window as unknown as { OfflineAudioContext?: OfflineCtor; webkitOfflineAudioContext?: OfflineCtor };
  return w.OfflineAudioContext || w.webkitOfflineAudioContext || null;
}

/** Whether this browser can do it at all (Web Audio offline rendering and Workers). */
export function canTranscribe(): boolean {
  return typeof window !== 'undefined' && !!offlineCtor() && typeof Worker !== 'undefined';
}

/** Decodes an audio file (any format the browser plays: MP3, WAV, OGG, M4A/AAC, FLAC…). */
export async function decodeFile(file: Blob): Promise<AudioBuffer> {
  const Ctor = offlineCtor();
  if (!Ctor) throw new Error('no-web-audio');
  const data = await file.arrayBuffer();
  const ctx = new Ctor(1, 1, 44100);
  return new Promise<AudioBuffer>((res, rej) => {
    const p = ctx.decodeAudioData(data, res, rej);
    if (p && typeof p.then === 'function') p.then(res, rej);
  });
}

/** The part [start, end) of a buffer, mono, at the analysis rate. */
export async function prepare(buf: AudioBuffer, start: number, end: number): Promise<Float32Array> {
  const Ctor = offlineCtor();
  if (!Ctor) throw new Error('no-web-audio');
  const from = Math.max(0, Math.min(start, buf.duration));
  const dur = Math.max(0.1, Math.min(end, buf.duration) - from);
  const ctx = new Ctor(1, Math.ceil(dur * SR), SR);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(ctx.destination);
  src.start(0, from, dur);
  const out = await ctx.startRendering();
  return out.getChannelData(0).slice();
}

export interface Job {
  promise: Promise<Analysis>;
  cancel(): void;
}

let seq = 0;
/** Runs the analysis in a Worker; onProgress gets 0…1 and the stage name. cancel() stops the Worker at once. */
export function runAnalysis(samples: Float32Array, onProgress?: (p: number, stage: string) => void): Job {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const id = ++seq;
  let settle: { res: (a: Analysis) => void; rej: (e: Error) => void } | null = null;
  const promise = new Promise<Analysis>((res, rej) => {
    settle = { res, rej };
  });
  const done = (): void => {
    worker.terminate();
    settle = null;
  };
  worker.onmessage = (e: MessageEvent<WorkerReply>): void => {
    const m = e.data;
    if (m.id !== id || !settle) return;
    if (m.type === 'progress') onProgress?.(m.p, m.stage);
    else if (m.type === 'done') {
      const s = settle;
      done();
      s.res(m.result);
    } else {
      const s = settle;
      done();
      s.rej(new Error(m.message));
    }
  };
  worker.onerror = (e: ErrorEvent): void => {
    const s = settle;
    done();
    s?.rej(new Error(e.message || 'worker'));
  };
  const req: WorkerRequest = { id, samples };
  worker.postMessage(req, [samples.buffer]);
  return {
    promise,
    cancel: () => {
      const s = settle;
      done();
      s?.rej(new Error('cancelled'));
    },
  };
}
