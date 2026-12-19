/* The main-thread side of the transcription: decode a file, cut the chosen part, down-mix and resample it (Web
   Audio does both), and hand it to Workers. Nothing is uploaded or stored.

   transcribe() uses the drum model (ADTOF, ~1.8 MB, fetched once from this site and then cached by the browser),
   split over several Workers; if the model can't be loaded or run, it falls back to the DSP detector. */
import { type Analysis } from './analyze';
import { SR } from './dsp';
import { frameCount, MODEL_SR, sampleRange } from './model/features';
import { type Activations } from './model/frameRnn';
import type { PartReply, WorkerReply, WorkerRequest } from './worker';

/** The longest part that can be transcribed at once (seconds): ten minutes, a whole song. The work grows with the
    length (about 1 s per 2 minutes on 8 cores, 2 s on 2); what the browser holds meanwhile is the mono samples
    (176 KB a second) and the model's spectrogram with its percussive part (70 KB a second). */
export const MAX_SECTION = 600;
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
const spawn = (): Worker => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });

/**
 * One request to a Worker, which stays alive for the next one (the caller terminates it). Stopping rejects the
 * promise and terminates the Worker, since the job cannot be interrupted any other way.
 */
function request<T>(
  worker: Worker,
  req: Request,
  transfer: Transferable[],
  onProgress?: (p: number, stage: string) => void,
): Task<T> {
  const id = ++seq;
  let settle: { res: (v: T) => void; rej: (e: Error) => void } | null = null;
  const promise = new Promise<T>((res, rej) => {
    settle = { res, rej };
  });
  const end = (): { res: (v: T) => void; rej: (e: Error) => void } | null => {
    const s = settle;
    settle = null;
    return s;
  };
  worker.onmessage = (e: MessageEvent<WorkerReply>): void => {
    const m = e.data;
    if (m.id !== id || !settle) return;
    if (m.type === 'progress') onProgress?.(m.p, m.stage);
    else if (m.type === 'done') end()?.res(m.result as T);
    else if (m.type === 'part' || m.type === 'act') end()?.res(m as T);
    else end()?.rej(new Error(m.message));
  };
  worker.onerror = (e: ErrorEvent): void => {
    e.preventDefault();
    worker.terminate();
    end()?.rej(new Error(e.message || 'worker'));
  };
  worker.postMessage({ ...req, id } as WorkerRequest, transfer);
  return {
    promise,
    stop: () => {
      worker.terminate();
      end()?.rej(new Error('cancelled'));
    },
  };
}

/** The DSP analysis of mono samples at SR, in a Worker; onProgress gets 0…1 and the stage name. */
export function runAnalysis(samples: Float32Array, onProgress?: (p: number, stage: string) => void): Job {
  const worker = spawn();
  const t = request<Analysis>(worker, { kind: 'dsp', samples }, [samples.buffer], onProgress);
  t.promise.finally(() => worker.terminate()).catch(() => undefined);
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

/**
 * The recurrent part of the model runs over each Worker's slice plus this many frames (8 s) of its neighbours on
 * either side, so its state is warm where the slice begins: the activations are then within ~1 % of a single run.
 * (The convolutional part is local and exact on every slice.)
 */
const GRU_WARMUP = 800;
/** Fewer Workers for short parts (frames): each slice should be long next to its warm-up and to a Worker's start. */
const MIN_SLICE = 1000;
/** Share of the bar for the slices (the convolutions, then the recurrence); the rest is the finishing step. */
const PARTS_SHARE = 0.9;
const PROJECT_SHARE = 0.8;

/** How many Workers to split the model over on this device. */
export function modelWorkers(frames: number): number {
  const cores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 2;
  return Math.max(1, Math.min(8, cores, Math.floor(frames / MIN_SLICE)));
}

/** The model analysis of mono samples at MODEL_SR, split over Workers. */
export function runModelAnalysis(
  samples: Float32Array,
  model: ArrayBuffer,
  onProgress?: (p: number, stage: string) => void,
  pool: Worker[] = [],
): Job {
  const T = frameCount(samples.length);
  const n = modelWorkers(T);
  /* Workers spawned ahead (while the part was resampled) are used first */
  const workers: Worker[] = pool.splice(0, n);
  const tasks: Array<Task<unknown>> = [];
  const parts = new Array<number>(n).fill(0);
  const report = (): void => onProgress?.((PARTS_SHARE * parts.reduce((a, b) => a + b, 0)) / n, 'listen');
  let stopped = false;
  const promise = (async (): Promise<Analysis> => {
    /* 1. the convolutional part, one slice a Worker */
    const slices = Array.from({ length: n }, (_, k) => {
      const keep0 = Math.floor((k * T) / n);
      const keep1 = Math.floor(((k + 1) * T) / n);
      const from = Math.max(0, keep0 - 4);
      const to = Math.min(T, keep1 + 4);
      const [s0, s1] = sampleRange(from, to);
      const sampleOffset = Math.max(0, s0);
      const slice = samples.slice(sampleOffset, Math.min(samples.length, s1));
      const worker = workers[k] ?? spawn();
      workers[k] = worker;
      const t = request<PartReply>(
        worker,
        {
          kind: 'part',
          samples: slice,
          sampleOffset,
          from,
          to,
          T,
          keep0,
          keep1,
          warmup: GRU_WARMUP,
          weights: model.slice(0),
        },
        [slice.buffer],
        (p) => {
          parts[k] = PROJECT_SHARE * p;
          report();
        },
      );
      tasks.push(t);
      return t.promise;
    });
    const done = await Promise.all(slices);
    if (stopped) throw new Error('cancelled');
    /* 2. the recurrent part, each slice between its neighbours' rows */
    const acts = await Promise.all(
      done.map((d, k) => {
        const before = k > 0 ? done[k - 1]!.tail : null;
        const after = k + 1 < n ? done[k + 1]!.head : null;
        const t = request<{ act: Activations }>(
          workers[k]!,
          { kind: 'recur', part: d.id, before, after },
          [before, after].flatMap((p) => (p ? [p.fw.buffer, p.bw.buffer] : [])),
          (p) => {
            parts[k] = PROJECT_SHARE + (1 - PROJECT_SHARE) * p;
            report();
          },
        );
        tasks.push(t);
        return t.promise;
      }),
    );
    if (stopped) throw new Error('cancelled');
    const bins = done[0]!.bins;
    const C = acts[0]!.act.data.length / Math.max(1, acts[0]!.act.frames);
    const spec = new Float32Array(T * bins);
    const perc = new Float32Array(T * bins);
    const act: Activations = { frames: T, data: new Float32Array(T * C) };
    done.forEach((d, k) => {
      spec.set(d.spec, d.offset * bins);
      perc.set(d.perc, d.offset * bins);
      act.data.set(acts[k]!.act.data, d.offset * C);
    });
    /* the finishing step goes to the first Worker (already loaded); the others are done */
    for (const w of workers.slice(1)) w.terminate();
    const fin = request<Analysis>(
      workers[0]!,
      { kind: 'finish', duration: samples.length / MODEL_SR, frames: T, bins, spec, act, perc },
      [spec.buffer, act.data.buffer, perc.buffer],
      (p) => onProgress?.(PARTS_SHARE + (1 - PARTS_SHARE) * p, 'tempo'),
    );
    tasks.push(fin);
    return fin.promise;
  })();
  promise.finally(() => workers.forEach((w) => w.terminate())).catch(() => undefined);
  return {
    promise,
    cancel: () => {
      stopped = true;
      for (const t of tasks) t.stop();
      workers.forEach((w) => w.terminate());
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
  /* the Workers start loading now, while the model arrives and the part is resampled */
  const seconds = Math.max(0.1, Math.min(end, buf.duration) - Math.max(0, Math.min(start, buf.duration)));
  const pool = Array.from({ length: modelWorkers(frameCount(Math.ceil(seconds * MODEL_SR))) }, spawn);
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
        current = runModelAnalysis(samples, model, onProgress, pool);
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
  promise.finally(() => pool.forEach((w) => w.terminate())).catch(() => undefined);
  return {
    promise,
    cancel: () => {
      cancelled = true;
      current?.cancel();
      pool.forEach((w) => w.terminate());
    },
  };
}
