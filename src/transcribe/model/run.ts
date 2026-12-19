/* Runs the drum model with the fastest engine this browser has: WebAssembly SIMD, else plain TypeScript. */
import { type ModelInput } from './features';
import { runModelJs, type Activations, type Weights } from './frameRnn';
import { wasmRunner, type WasmRunner } from './frameRnnWasm';

let runner: WasmRunner | null | undefined;
/** 'js' forces the plain-TypeScript engine (tests compare the two). */
export type Engine = 'auto' | 'js';

export function modelEngine(): 'wasm' | 'js' {
  if (runner === undefined) runner = wasmRunner();
  return runner ? 'wasm' : 'js';
}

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
  if (engine === 'auto' && modelEngine() === 'wasm') return runner!.run(w, input, t0, t1, T, onProgress);
  return runModelJs(w, input, t0, t1, T, onProgress);
}
