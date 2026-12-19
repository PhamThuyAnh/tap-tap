/* The main-thread side of the transcription: decode a file, cut the chosen part, down-mix and resample it (Web
   Audio does both), and hand it to Workers. Nothing is uploaded or stored.

   transcribe() uses the drum model (ADTOF, ~1.8 MB, fetched once from this site and then cached by the browser),
   split over several Workers; if the model can't be loaded or run, it falls back to the DSP detector. */
import { type Analysis } from './analyze';
import { SR } from './dsp';
import { frameCount, MODEL_SR, sampleRange, type ModelInput } from './model/features';
import { type Activations } from './model/frameRnn';
import type { WorkerReply, WorkerRequest } from './worker';

/** The longest part that can be transcribed at once (seconds). */
export const MAX_SECTION = 120;
/** Where the model's weights are served from (public/models/adtof/). */
export const MODEL_URL = `${import.meta.env.BASE_URL}models/adtof/frame_rnn.bin`;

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

/** The part [start, end) of a buffer, mono, at `rate` (the DSP analysis rate by default). */
export async function prepare(buf: AudioBuffer, start: number, end: number, rate = SR): Promise<Float32Array> {
  const Ctor = offlineCtor();
  if (!Ctor) throw new Error('no-web-audio');
  const from = Math.max(0, Math.min(start, buf.duration));
  const dur = Math.max(0.1, Math.min(end, buf.duration) - from);
  const ctx = new Ctor(1, Math.ceil(dur * rate), rate);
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
type Request = WorkerRequest extends infer R ? (R extends unknown ? Omit<R, 'id'> : never) : never;
interface Task<T> {
  promise: Promise<T>;
  stop(): void;
}
/** One request to a fresh Worker; the Worker is closed when it answers, fails or is stopped. */
function task<T>(req: Request, transfer: Transferable[], onProgress?: (p: number, stage: string) => void): Task<T> {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const id = ++seq;
  let settle: { res: (v: T) => void; rej: (e: Error) => void } | null = null;
  const promise = new Promise<T>((res, rej) => {
    settle = { res, rej };
  });
  const end = (): { res: (v: T) => void; rej: (e: Error) => void } | null => {
    const s = settle;
    worker.terminate();
    settle = null;
    return s;
  };
  worker.onmessage = (e: MessageEvent<WorkerReply>): void => {
    const m = e.data;
    if (m.id !== id || !settle) return;
    if (m.type === 'progress') onProgress?.(m.p, m.stage);
    else if (m.type === 'done') end()?.res(m.result as T);
    else if (m.type === 'part') end()?.res({ input: m.input, act: m.act, perc: m.perc } as T);
    else end()?.rej(new Error(m.message));
  };
  worker.onerror = (e: ErrorEvent): void => {
    e.preventDefault();
    end()?.rej(new Error(e.message || 'worker'));
  };
  worker.postMessage({ ...req, id } as WorkerRequest, transfer);
  return { promise, stop: () => end()?.rej(new Error('cancelled')) };
}

/** The DSP analysis of mono samples at SR, in a Worker; onProgress gets 0…1 and the stage name. */
export function runAnalysis(samples: Float32Array, onProgress?: (p: number, stage: string) => void): Job {
  const t = task<Analysis>({ kind: 'dsp', samples }, [samples.buffer], onProgress);
  return { promise: t.promise, cancel: t.stop };
}

let weights: Promise<ArrayBuffer> | null = null;
/** The model's weights (fetched once per page; the browser's cache keeps them between visits). */
export function loadModel(): Promise<ArrayBuffer> {
  weights ||= fetch(MODEL_URL)
    .then((r) => {
      if (!r.ok) throw new Error('model-http-' + r.status);
      return r.arrayBuffer();
    })
    .then((b) => {
      if (b.byteLength < 1_000_000 || new TextDecoder().decode(new Uint8Array(b, 0, 7)) !== 'ADTOFv1')
        throw new Error('model-file');
      return b;
    })
    .catch((err: unknown) => {
      weights = null;
      throw err;
    });
  return weights;
}

/** The model reads this many frames (4 s) before and after each Worker's slice, so the slices join seamlessly. */
const WARMUP = 400;
/** Fewer Workers for short parts: each slice should be long next to its warm-up. */
const MIN_SLICE = 2500;

/** How many Workers to split the model over on this device. */
export function modelWorkers(frames: number): number {
  const cores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 2;
  return Math.max(1, Math.min(4, cores, Math.floor(frames / MIN_SLICE)));
}

/** The model analysis of mono samples at MODEL_SR, split over Workers. */
export function runModelAnalysis(
  samples: Float32Array,
  model: ArrayBuffer,
  onProgress?: (p: number, stage: string) => void,
): Job {
  const T = frameCount(samples.length);
  const n = modelWorkers(T);
  const tasks: Array<Task<unknown>> = [];
  const parts = new Array<number>(n).fill(0);
  const report = (): void => onProgress?.((0.9 * parts.reduce((a, b) => a + b, 0)) / n, 'listen');
  let stopped = false;
  const promise = (async (): Promise<Analysis> => {
    const slices = Array.from({ length: n }, (_, k) => {
      const keep0 = Math.floor((k * T) / n);
      const keep1 = Math.floor(((k + 1) * T) / n);
      const t0 = Math.max(0, keep0 - WARMUP);
      const t1 = Math.min(T, keep1 + WARMUP);
      const from = Math.max(0, t0 - 4);
      const to = Math.min(T, t1 + 4);
      const [s0, s1] = sampleRange(from, to);
      const sampleOffset = Math.max(0, s0);
      const slice = samples.slice(sampleOffset, Math.min(samples.length, s1));
      const t = task<{ input: ModelInput; act: Activations; perc: Float32Array }>(
        { kind: 'part', samples: slice, sampleOffset, from, to, t0, t1, T, keep0, keep1, weights: model.slice(0) },
        [slice.buffer],
        (p) => {
          parts[k] = p;
          report();
        },
      );
      tasks.push(t);
      return t.promise;
    });
    const done = await Promise.all(slices);
    if (stopped) throw new Error('cancelled');
    const bins = done[0]!.input.bins;
    const C = done[0]!.act.data.length / Math.max(1, done[0]!.act.frames);
    const input: ModelInput = { offset: 0, frames: T, bins, data: new Float32Array(T * bins) };
    const act: Activations = { frames: T, data: new Float32Array(T * C) };
    const perc = new Float32Array(T * bins);
    for (const d of done) {
      input.data.set(d.input.data, d.input.offset * bins);
      act.data.set(d.act.data, d.input.offset * C);
      perc.set(d.perc, d.input.offset * bins);
    }
    const fin = task<Analysis>({ kind: 'finish', duration: samples.length / MODEL_SR, input, act, perc }, [
      input.data.buffer,
      act.data.buffer,
      perc.buffer,
    ]);
    tasks.push(fin);
    onProgress?.(0.92, 'tempo');
    return fin.promise;
  })();
  return {
    promise,
    cancel: () => {
      stopped = true;
      for (const t of tasks) t.stop();
    },
  };
}

/**
 * Transcribes the part [start, end) of a decoded file: the drum model when it can be loaded, else the DSP detector.
 * onProgress gets 0…1 and a stage: download, listen, tempo (model) or spectrum, separate, tempo, drums (DSP).
 */
export function transcribe(
  buf: AudioBuffer,
  start: number,
  end: number,
  onProgress?: (p: number, stage: string) => void,
): Job {
  let current: Job | null = null;
  let cancelled = false;
  const guard = (): void => {
    if (cancelled) throw new Error('cancelled');
  };
  const promise = (async (): Promise<Analysis> => {
    onProgress?.(0, 'download');
    let model: ArrayBuffer | null = null;
    try {
      model = await loadModel();
    } catch {
      model = null;
    }
    guard();
    if (model) {
      try {
        const samples = await prepare(buf, start, end, MODEL_SR);
        guard();
        current = runModelAnalysis(samples, model, onProgress);
        return await current.promise;
      } catch (err) {
        if (cancelled || (err instanceof Error && err.message === 'cancelled')) throw new Error('cancelled');
        /* fall through to the DSP detector */
      }
    }
    const samples = await prepare(buf, start, end);
    guard();
    current = runAnalysis(samples, onProgress);
    return current.promise;
  })();
  return {
    promise,
    cancel: () => {
      cancelled = true;
      current?.cancel();
    },
  };
}
