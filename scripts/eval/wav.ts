/* WAV reading for the evaluation scripts (Node has no Web Audio): PCM 16/24/32-bit and 32-bit float, any channel
   count, down-mixed to mono and resampled to the analysis rate. */
import fs from 'node:fs';
import { SR } from '../../src/transcribe/dsp';
import { biquad } from '../../src/transcribe/synth';

export interface Wav {
  sr: number;
  mono: Float32Array;
}

export function readWav(file: string): Wav {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE')
    throw new Error('not a WAV: ' + file);
  let off = 12;
  let fmt: { format: number; ch: number; sr: number; bits: number } | null = null;
  while (off + 8 <= b.length) {
    const id = b.toString('ascii', off, off + 4);
    const size = b.readUInt32LE(off + 4);
    const body = off + 8;
    if (id === 'fmt ') {
      fmt = {
        format: b.readUInt16LE(body),
        ch: b.readUInt16LE(body + 2),
        sr: b.readUInt32LE(body + 4),
        bits: b.readUInt16LE(body + 14),
      };
      if (fmt.format === 0xfffe) fmt.format = b.readUInt16LE(body + 24);
    } else if (id === 'data' && fmt) {
      const bytes = fmt.bits / 8;
      const frames = Math.floor(Math.min(size, b.length - body) / (bytes * fmt.ch));
      const mono = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        let s = 0;
        for (let c = 0; c < fmt.ch; c++) {
          const p = body + (i * fmt.ch + c) * bytes;
          if (fmt.format === 3) s += bytes === 4 ? b.readFloatLE(p) : b.readDoubleLE(p);
          else if (fmt.bits === 16) s += b.readInt16LE(p) / 32768;
          else if (fmt.bits === 24) s += b.readIntLE(p, 3) / 8388608;
          else if (fmt.bits === 32) s += b.readInt32LE(p) / 2147483648;
          else s += (b.readUInt8(p) - 128) / 128;
        }
        mono[i] = s / fmt.ch;
      }
      return { sr: fmt.sr, mono };
    }
    off = body + size + (size & 1);
  }
  throw new Error('no audio data: ' + file);
}

/** Low-pass below the new Nyquist (two biquads), then linear interpolation to `sr`. */
export function resample(w: Wav, sr: number): Float32Array {
  if (w.sr === sr) return w.mono;
  const x = Float32Array.from(w.mono);
  if (w.sr > sr) {
    biquad(x, w.sr, 'lowpass', sr * 0.45, 0.54);
    biquad(x, w.sr, 'lowpass', sr * 0.45, 1.31);
  }
  const n = Math.floor((x.length * sr) / w.sr);
  const out = new Float32Array(n);
  const k = w.sr / sr;
  for (let i = 0; i < n; i++) {
    const p = i * k;
    const j = Math.floor(p);
    const f = p - j;
    out[i] = x[j]! * (1 - f) + (x[j + 1] ?? 0) * f;
  }
  return out;
}

/** Mono at the analysis rate (SR). */
export function toAnalysisRate(w: Wav): Float32Array {
  return resample(w, SR);
}
