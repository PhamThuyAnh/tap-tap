/* Runs the drum model with the fastest engine this browser has: WebAssembly SIMD, else plain TypeScript. The two
   parts can be run apart (Workers project slices of a track in parallel, then each runs the recurrence over its
   slice with its neighbours' rows as warm-up: worker.ts). */
import { type ModelInput } from './features';
import { projectJs, recurJs, runModelJs, type Activations, type Projection, type Weights } from './frameRnn';
import { wasmRunner, type WasmRunner } from './frameRnnWasm';

let runner: WasmRunner | null | undefined;
/** 'js' forces the plain-TypeScript engine (tests compare the two). */
export type Engine = 'auto' | 'js';

export function modelEngine(): 'wasm' | 'js' {
  if (runner === undefined) runner = wasmRunner();
  return runner ? 'wasm' : 'js';
}

const wasm = (engine: Engine): WasmRunner | null => (engine === 'auto' && modelEngine() === 'wasm' ? runner! : null);

/** Activations for frames [t0, t1) of a track of T frames (input must hold them plus 4 frames each side). */
export function runModel(
  w: Weights,
  input: ModelInput,
  t0 = input.offset,
  t1 = input.offset + input.frames,
  T = input.offset + input.frames,
  onProgress?: (p: number) => void,
  engine: Engine = 'auto',
): Activations {
  return (wasm(engine)?.run ?? runModelJs)(w, input, t0, t1, T, onProgress);
}

/** The convolutional part for frames [t0, t1) of a track of T frames (input as for runModel). */
export function projectModel(
  w: Weights,
  input: ModelInput,
  t0 = input.offset,
  t1 = input.offset + input.frames,
  T = input.offset + input.frames,
  onProgress?: (p: number) => void,
  engine: Engine = 'auto',
): Projection {
  return (wasm(engine)?.project ?? projectJs)(w, input, t0, t1, T, onProgress);
}

/** The recurrent part and the output layer over a projection. */
export function recurModel(
  w: Weights,
  p: Projection,
  onProgress?: (p: number) => void,
  engine: Engine = 'auto',
): Activations {
  return (wasm(engine)?.recur ?? recurJs)(w, p, onProgress);
}
