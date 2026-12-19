/* Runs the ADTOF model on one WAV and prints timing and the onsets per class; with --mid, compares them with a MIDI
   file of reference onsets (pitches 35/36 kick, 38 snare, 47 toms, 42 hi-hat, 49 cymbals; ±20 ms).

   npx vite-node scripts/eval/model-bench.ts -- <file.wav> [--mid ref.mid] */
import fs from 'node:fs';
import { modelFeatures, MODEL_SR } from '../../src/transcribe/model/features';
import { CLASSES, parseWeights, type ModelClass } from '../../src/transcribe/model/frameRnn';
import { modelEngine, runModel, type Engine } from '../../src/transcribe/model/run';
import { pickPeaks } from '../../src/transcribe/model/peaks';
import { readWav, resample } from './wav';

const args = process.argv.slice(2);
const engine: Engine = args.includes('--js') ? 'js' : 'auto';
const file = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--mid');
const midIdx = args.indexOf('--mid');
if (!file) throw new Error('usage: model-bench <file.wav> [--mid ref.mid]');

const buf = fs.readFileSync('public/models/adtof/frame_rnn.bin');
const w = parseWeights(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const wav = readWav(file);
const x = resample(wav, MODEL_SR);
let t = performance.now();
const feats = modelFeatures(x);
const tFeat = performance.now() - t;
t = performance.now();
const act = runModel(w, feats, undefined, undefined, undefined, undefined, engine);
const tModel = performance.now() - t;
const peaks = pickPeaks(act.data, act.frames);
if (args.includes('--compare')) {
  const ref = runModel(w, feats, undefined, undefined, undefined, undefined, 'js');
  let maxd = 0;
  for (let i = 0; i < ref.data.length; i++) maxd = Math.max(maxd, Math.abs(ref.data[i]! - act.data[i]!));
  console.log(`max |${modelEngine()} - js| activation difference:`, maxd.toExponential(2));
}
console.log(
  `${engine === 'js' ? 'js' : modelEngine()} · ${(x.length / MODEL_SR).toFixed(1)} s audio: features ${tFeat.toFixed(0)} ms, model ${tModel.toFixed(0)} ms, ` +
    `${peaks.length} onsets`,
);

if (midIdx >= 0) {
  const ref = readMidiOnsets(args[midIdx + 1]!);
  const PITCH: Record<number, ModelClass> = {
    35: 'kick',
    36: 'kick',
    38: 'snare',
    47: 'toms',
    42: 'hihat',
    49: 'cymbals',
  };
  for (const cls of CLASSES) {
    const r = ref.filter((n) => PITCH[n.pitch] === cls).map((n) => n.t);
    const e = peaks.filter((p) => p.cls === cls).map((p) => p.frame / 100);
    let tp = 0;
    const used = new Set<number>();
    for (const rt of r) {
      const j = e.findIndex((et, i) => !used.has(i) && Math.abs(et - rt) <= 0.02);
      if (j >= 0) {
        used.add(j);
        tp++;
      }
    }
    console.log(`${cls.padEnd(8)} ref ${r.length} est ${e.length} matched ${tp}`);
  }
}

/** Note-on times and pitches of a standard MIDI file (all tracks, tempo map applied). */
function readMidiOnsets(path: string): Array<{ t: number; pitch: number }> {
  const b = fs.readFileSync(path);
  const division = b.readUInt16BE(12);
  let off = 14;
  const events: Array<{ tick: number; type: 'tempo' | 'on'; v: number }> = [];
  while (off < b.length) {
    const id = b.toString('ascii', off, off + 4);
    const len = b.readUInt32BE(off + 4);
    let p = off + 8;
    const end = p + len;
    off = end;
    if (id !== 'MTrk') continue;
    let tick = 0;
    let status = 0;
    const vlq = (): number => {
      let v = 0;
      for (;;) {
        const c = b[p++]!;
        v = (v << 7) | (c & 0x7f);
        if (c < 0x80) return v;
      }
    };
    while (p < end) {
      tick += vlq();
      let s = b[p]!;
      if (s & 0x80) p++;
      else s = status;
      if (s === 0xff) {
        const type = b[p++]!;
        const l = vlq();
        if (type === 0x51) events.push({ tick, type: 'tempo', v: (b[p]! << 16) | (b[p + 1]! << 8) | b[p + 2]! });
        p += l;
      } else if (s === 0xf0 || s === 0xf7) {
        p += vlq();
      } else {
        status = s;
        const hi = s & 0xf0;
        const d1 = b[p++]!;
        const d2 = hi === 0xc0 || hi === 0xd0 ? 0 : b[p++]!;
        if (hi === 0x90 && d2 > 0) events.push({ tick, type: 'on', v: d1 });
      }
    }
  }
  events.sort((a, c) => a.tick - c.tick || (a.type === 'tempo' ? -1 : 1));
  let us = 500000;
  let lastTick = 0;
  let sec = 0;
  const out: Array<{ t: number; pitch: number }> = [];
  for (const e of events) {
    sec += ((e.tick - lastTick) * us) / division / 1e6;
    lastTick = e.tick;
    if (e.type === 'tempo') us = e.v;
    else out.push({ t: sec, pitch: e.v });
  }
  return out;
}
