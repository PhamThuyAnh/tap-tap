/* Accuracy of "Import audio" on MDB Drums (23 real recordings from MedleyDB with drum annotations, CC BY-NC-SA 4.0:
   https://github.com/CarlSouthall/MDBDrums — not shipped with tap&tap; clone it yourself).

   npx vite-node scripts/eval/transcribe-eval.ts -- --mdb "<path>/MDB Drums" [--mix full_mix|drum_only|both]
       [--only Disco,Punk] [--out eval-report]

   Three levels, so a bad score says where it went wrong:
   A. hits: each detected drum vs the annotated onsets (±50 ms, per drum class), after the review's default filter;
   B. tempo (within 4 %, and "within 4 % allowing ×2 ÷2 ×3 ÷3") and bar 1 (is the guessed bar start on an annotated
      downbeat?);
   C. a sensitivity sweep of level A, to check the default slider position.

   --engine dsp (default) measures the DSP detector; --engine model the ADTOF model ("high accuracy" mode, weights
   from public/models/adtof/frame_rnn.bin). */
import fs from 'node:fs';
import path from 'node:path';
import { analyze, type Analysis } from '../../src/transcribe/analyze';
import { type DrumClass } from '../../src/transcribe/detect';
import { scoreOnsets, type OnsetScore, type TimedOnset } from '../../src/transcribe/evaluate';
import { defaultReview, toSheet } from '../../src/transcribe/quantize';
import { type Meter } from '../../src/data/types';
import { analyzeModel } from '../../src/transcribe/model/analyzeModel';
import { MODEL_SR } from '../../src/transcribe/model/features';
import { parseWeights } from '../../src/transcribe/model/frameRnn';
import { SR } from '../../src/transcribe/dsp';
import { readWav, resample } from './wav';

const args = process.argv.slice(2);
const arg = (k: string, d = ''): string => {
  const i = args.indexOf('--' + k);
  return i >= 0 ? (args[i + 1] ?? d) : d;
};
const ROOT = arg('mdb');
if (!ROOT || !fs.existsSync(ROOT)) {
  console.error('Pass --mdb "<path to the MDB Drums folder>" (the one with audio/ and annotations/).');
  process.exit(1);
}
const MIXES = arg('mix', 'both') === 'both' ? ['full_mix', 'drum_only'] : [arg('mix')];
const ONLY = arg('only') ? arg('only').split(',') : null;
/* --set pop: leave the jazz tracks out; --set dev / test: the tuning half / the held-out half of the pop tracks
   (alternate tracks in name order), so a change is chosen on one half and confirmed on the other */
const SET = arg('set');
const POP_ONLY = SET === 'pop' || SET === 'dev' || SET === 'test';
const OUT = arg('out', 'eval-report');
const ENGINE = arg('engine', 'dsp');
const WEIGHTS =
  ENGINE === 'model'
    ? (() => {
        const b = fs.readFileSync('public/models/adtof/frame_rnn.bin');
        return parseWeights(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
      })()
    : null;
const RATE = ENGINE === 'model' ? MODEL_SR : SR;

/* the genres closest to the app's target (pop, rock, dance) vs jazz (swing, brushes: known not to fit a straight grid) */
const JAZZ = new Set([
  'BebopJazz',
  'CoolJazz',
  'FreeJazz',
  'FunkJazz',
  'FusionJazz',
  'LatinJazz',
  'ModalJazz',
  'SwingJazz',
]);

/* MDB subclasses → the five classes scored. PHH (hi-hat pedal) and TMB (tambourine) are "ignore": the app does not
   write them, and a hi-hat written there is not counted wrong. */
const SUB: Record<string, string | null> = {
  KD: 'KD',
  SD: 'SD',
  SDB: 'SD',
  SDD: 'SD',
  SDF: 'SD',
  SDG: 'SD',
  SDNS: 'SD',
  SST: 'SD',
  CHH: 'HH',
  OHH: 'HH',
  PHH: null,
  TMB: null,
  HIT: 'TT',
  MHT: 'TT',
  HFT: 'TT',
  LFT: 'TT',
  CRC: 'CY',
  CHC: 'CY',
  SPC: 'CY',
  RDC: 'CY',
  RDB: 'CY',
};
const OURS: Record<DrumClass, string> = {
  kick: 'KD',
  snare: 'SD',
  hihat: 'HH',
  tom1: 'TT',
  tom2: 'TT',
  floor: 'TT',
  crash: 'CY',
  ride: 'CY',
};
const CLASSES = ['KD', 'SD', 'HH', 'TT', 'CY'];
/* MDB subclasses → the lane the app should write (level D); SD subclasses all count as the snare */
const SUBLANE: Record<string, string> = {
  CHH: 'closed',
  OHH: 'open',
  HIT: 'tom1',
  MHT: 'tom2',
  HFT: 'floor',
  LFT: 'floor',
  CRC: 'crash',
  CHC: 'crash',
  SPC: 'crash',
  RDC: 'ride',
  RDB: 'ride',
};
interface SubOnset extends TimedOnset {
  sub: string;
}
/** ref → est confusion of the sub-lanes on the matched onsets of HH, TT and CY (closest pairs within ±50 ms). */
function matchSub(ref: SubOnset[], est: SubOnset[]): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const cls of ['HH', 'TT', 'CY']) {
    const r = ref.filter((o) => o.cls === cls);
    const e = est.filter((o) => o.cls === cls);
    const pairs: Array<[number, number, number]> = [];
    for (let i = 0; i < r.length; i++)
      for (let j = 0; j < e.length; j++) {
        const d = Math.abs(r[i]!.t - e[j]!.t);
        if (d <= 0.05) pairs.push([d, i, j]);
      }
    pairs.sort((a, b) => a[0] - b[0]);
    const usedR = new Set<number>();
    const usedE = new Set<number>();
    for (const [, i, j] of pairs) {
      if (usedR.has(i) || usedE.has(j)) continue;
      usedR.add(i);
      usedE.add(j);
      const key = r[i]!.sub + '→' + e[j]!.sub;
      (out[cls] ||= {})[key] = (out[cls]![key] ?? 0) + 1;
    }
  }
  return out;
}

function readPairs(file: string): Array<[number, string]> {
  return fs
    .readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim().split(/\s+/))
    .filter((p) => p.length >= 2 && isFinite(Number(p[0])))
    .map((p) => [Number(p[0]), p[1]!]);
}

interface TrackResult {
  name: string;
  mix: string;
  jazz: boolean;
  seconds: number;
  ms: number;
  refBpm: number;
  bpm: number;
  tempo1: boolean;
  tempo2: boolean;
  bar1: boolean;
  onBeat: boolean;
  /** F of the grid's beats and bar starts against the annotated beats and downbeats (±70 ms) */
  beatF: number;
  downbeatF: number;
  hits: { classes: Record<string, OnsetScore>; all: OnsetScore };
  sweep: Record<string, { tp: number; fp: number; fn: number }>;
  /** per class, 'annotated→written' sub-lane counts on the matched onsets */
  subs: Record<string, Record<string, number>>;
}

/* the hits the sheet would get: after the sensitivity, the repetition prior and the lane switches */
function estimated(a: Analysis, review: ReturnType<typeof defaultReview>, sensitivity: number): TimedOnset[] {
  return toSheet(a, { ...review, sensitivity }, 'x').hits.map((h) => ({ t: h.t, cls: OURS[h.cls] }));
}

const tracks = fs
  .readdirSync(path.join(ROOT, 'annotations', 'subclass'))
  .map((f) => f.replace(/_subclass\.txt$/, ''))
  .filter((n) => !ONLY || ONLY.some((o) => n.includes(o)))
  .filter((n) => !POP_ONLY || !JAZZ.has(n.replace('MusicDelta_', '')))
  .sort()
  .filter((_, i) => (SET === 'dev' ? i % 2 === 0 : SET === 'test' ? i % 2 === 1 : true));

const SWEEP = [0.03, 0.06, 0.1, 0.15, 0.2, 0.3];
const results: TrackResult[] = [];
for (const mix of MIXES) {
  for (const name of tracks) {
    const audio = path.join(ROOT, 'audio', mix, name + (mix === 'full_mix' ? '_MIX.wav' : '_Drum.wav'));
    if (!fs.existsSync(audio)) continue;
    const sub = readPairs(path.join(ROOT, 'annotations', 'subclass', name + '_subclass.txt'));
    const ref: TimedOnset[] = [];
    const ignore: TimedOnset[] = [];
    for (const [t, s] of sub) {
      const c = SUB[s];
      if (c) ref.push({ t, cls: c });
      else if (s === 'PHH' || s === 'TMB') ignore.push({ t, cls: 'HH' });
    }
    const beats = readPairs(path.join(ROOT, 'annotations', 'beats', name + '_MIX.beats')).map(([t, p]) => ({
      t,
      pos: Number(p),
    }));
    const per = Math.max(...beats.map((b) => b.pos));
    const meter: Meter = per === 3 ? '3/4' : per === 2 ? '2/4' : '4/4';
    const gaps = beats
      .slice(1)
      .map((b, i) => b.t - beats[i]!.t)
      .sort((x, y) => x - y);
    const refBpm = 60 / gaps[gaps.length >> 1]!;

    const x = resample(readWav(audio), RATE);
    const t0 = performance.now();
    const a = ENGINE === 'model' ? analyzeModel(x, WEIGHTS) : analyze(x);
    const ms = performance.now() - t0;
    const review = { ...defaultReview(), meter };
    const r = toSheet(a, review, name);
    const bpm = r.doc.bpm;
    const near = (v: number, w: number): boolean => Math.abs(v - w) / w <= 0.04;
    const downbeats = beats.filter((b) => b.pos === 1).map((b) => b.t);
    const barLen = downbeats.length > 1 ? downbeats[1]! - downbeats[0]! : (per * 60) / refBpm;
    const inSong = (t: number): boolean => t >= beats[0]!.t - 0.1 && t <= beats[beats.length - 1]!.t + 0.1;
    const beatF = scoreOnsets(
      beats.map((b) => ({ t: b.t, cls: 'b' })),
      r.beats.filter(inSong).map((t) => ({ t, cls: 'b' })),
      0.07,
    ).all.f;
    const downbeatF = scoreOnsets(
      downbeats.map((t) => ({ t, cls: 'd' })),
      r.barStarts.filter(inSong).map((t) => ({ t, cls: 'd' })),
      0.07,
    ).all.f;
    const hits = scoreOnsets(
      ref,
      r.hits.map((h) => ({ t: h.t, cls: OURS[h.cls] })),
      0.05,
      ignore,
    );
    /* level D: on the matched onsets, the finer choice the app makes: open or closed hi-hat, crash or ride, which tom */
    const subs = matchSub(
      sub.filter(([, s]) => SUB[s]).map(([t, s]) => ({ t, cls: SUB[s]!, sub: SUBLANE[s] ?? s })),
      r.hits.map((h) => ({ t: h.t, cls: OURS[h.cls], sub: h.cls === 'hihat' ? (h.open ? 'open' : 'closed') : h.cls })),
    );
    const sweep: TrackResult['sweep'] = {};
    for (const s of SWEEP) {
      const sc = scoreOnsets(ref, estimated(a, review, s), 0.05, ignore).all;
      sweep[String(s)] = { tp: sc.tp, fp: sc.fp, fn: sc.fn };
    }
    const res: TrackResult = {
      name: name.replace('MusicDelta_', ''),
      mix,
      jazz: JAZZ.has(name.replace('MusicDelta_', '')),
      seconds: x.length / RATE,
      ms,
      refBpm,
      bpm,
      tempo1: near(bpm, refBpm),
      tempo2: [1, 2, 0.5, 3, 1 / 3].some((k) => near(bpm, refBpm * k)),
      /* bar 1 on an annotated downbeat, or a whole number of bars before the first one (a pickup bar) */
      bar1:
        downbeats.some((d) => Math.abs(d - r.start) < 0.07) ||
        (r.start < downbeats[0]! && Math.abs((((downbeats[0]! - r.start) / barLen + 0.5) % 1) - 0.5) * barLen < 0.07),
      onBeat: beats.some((b) => Math.abs(b.t - r.start) < 0.07),
      beatF,
      downbeatF,
      hits,
      sweep,
      subs,
    };
    results.push(res);
    const f = (c: string): string => (hits.classes[c] ? hits.classes[c]!.f.toFixed(2) : '  - ');
    console.log(
      `${mix.padEnd(9)} ${res.name.padEnd(12)} F ${hits.all.f.toFixed(2)} | ${CLASSES.map((c) => c + ' ' + f(c)).join(' ')} | ` +
        `${bpm} BPM (ref ${refBpm.toFixed(1)}) ${res.tempo1 ? 'ok' : res.tempo2 ? '×/÷' : 'NO'} | bar 1 ${res.bar1 ? 'ok' : res.onBeat ? 'beat' : 'NO'} | ${Math.round(ms)} ms`,
    );
  }
}

/* summaries: pooled counts (every onset weighs the same) */
function pool(list: TrackResult[]): { all: OnsetScore; classes: Record<string, OnsetScore> } {
  const sum = (c?: string): OnsetScore => {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    for (const r of list) {
      const s = c ? r.hits.classes[c] : r.hits.all;
      if (!s) continue;
      tp += s.tp;
      fp += s.fp;
      fn += s.fn;
    }
    return {
      tp,
      fp,
      fn,
      f: tp + fp + fn ? (2 * tp) / (2 * tp + fp + fn) : 1,
      precision: tp + fp ? tp / (tp + fp) : 1,
      recall: tp + fn ? tp / (tp + fn) : 1,
    };
  };
  return { all: sum(), classes: Object.fromEntries(CLASSES.map((c) => [c, sum(c)])) };
}
const pct = (n: number, d: number): string => (d ? Math.round((100 * n) / d) + '%' : '-');
const lines: string[] = [
  '# Import audio on MDB Drums',
  '',
  `Generated ${new Date().toISOString().slice(0, 16)} · engine ${ENGINE} · window ±50 ms · default review`,
  '',
];
lines.push(
  '| Set | Tracks | F (all) | Precision | Recall | Kick | Snare | Hi-hat | Toms | Cymbals | Tempo ok | Tempo ok ×/÷ | Bar 1 ok | Beat F | Downbeat F |',
);
lines.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const mix of MIXES) {
  for (const [label, filter] of [
    ['pop / rock', (r: TrackResult) => !r.jazz],
    ['jazz', (r: TrackResult) => r.jazz],
    ['all', () => true],
  ] as const) {
    const list = results.filter((r) => r.mix === mix && filter(r));
    if (!list.length) continue;
    const p = pool(list);
    lines.push(
      `| ${mix} · ${label} | ${list.length} | ${p.all.f.toFixed(2)} | ${p.all.precision.toFixed(2)} | ${p.all.recall.toFixed(2)} | ` +
        CLASSES.map((c) => p.classes[c]!.f.toFixed(2)).join(' | ') +
        ` | ${pct(list.filter((r) => r.tempo1).length, list.length)} | ${pct(list.filter((r) => r.tempo2).length, list.length)} | ${pct(list.filter((r) => r.bar1).length, list.length)}` +
        ` | ${(list.reduce((x, r) => x + r.beatF, 0) / list.length).toFixed(2)} | ${(list.reduce((x, r) => x + r.downbeatF, 0) / list.length).toFixed(2)} |`,
    );
  }
}
lines.push(
  '',
  '## Sensitivity sweep (pop / rock, F of all hits)',
  '',
  '| Mix | ' + SWEEP.join(' | ') + ' |',
  '|---|' + SWEEP.map(() => '---').join('|') + '|',
);
for (const mix of MIXES) {
  const list = results.filter((r) => r.mix === mix && !r.jazz);
  lines.push(
    `| ${mix} | ` +
      SWEEP.map((s) => {
        let tp = 0;
        let fp = 0;
        let fn = 0;
        for (const r of list) {
          const v = r.sweep[String(s)]!;
          tp += v.tp;
          fp += v.fp;
          fn += v.fn;
        }
        return ((2 * tp) / (2 * tp + fp + fn || 1)).toFixed(2);
      }).join(' | ') +
      ' |',
  );
}
lines.push('', '## Sub-lanes on the matched onsets (pop / rock): annotated → written', '');
for (const mix of MIXES) {
  const list = results.filter((r) => r.mix === mix && !r.jazz);
  for (const cls of ['HH', 'CY', 'TT']) {
    const conf: Record<string, number> = {};
    for (const r of list) for (const [k, v] of Object.entries(r.subs[cls] ?? {})) conf[k] = (conf[k] ?? 0) + v;
    const total = Object.values(conf).reduce((a, b) => a + b, 0);
    const right = Object.entries(conf)
      .filter(([k]) => k.split('→')[0] === k.split('→')[1])
      .reduce((a, [, v]) => a + v, 0);
    lines.push(
      `- ${mix} · ${cls}: ${pct(right, total)} right of ${total} · ` +
        Object.entries(conf)
          .sort((a, b) => b[1] - a[1])
          .map(([k, v]) => `${k} ${v}`)
          .join(', '),
    );
  }
}
lines.push(
  '',
  '## Tracks',
  '',
  '| Mix | Track | s | F | Kick | Snare | Hi-hat | Toms | Cymbals | BPM (ref) | Tempo | Bar 1 |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|',
);
for (const r of results) {
  const f = (c: string): string =>
    r.hits.classes[c] && r.hits.classes[c]!.tp + r.hits.classes[c]!.fn ? r.hits.classes[c]!.f.toFixed(2) : '–';
  lines.push(
    `| ${r.mix} | ${r.name}${r.jazz ? ' (jazz)' : ''} | ${r.seconds.toFixed(0)} | ${r.hits.all.f.toFixed(2)} | ${CLASSES.map(f).join(' | ')} | ${r.bpm} (${r.refBpm.toFixed(0)}) | ${r.tempo1 ? 'ok' : r.tempo2 ? '×/÷' : 'wrong'} | ${r.bar1 ? 'ok' : r.onBeat ? 'off by beats' : 'wrong'} |`,
  );
}
fs.writeFileSync(OUT + '.md', lines.join('\n') + '\n');
fs.writeFileSync(OUT + '.json', JSON.stringify(results, null, 1));
for (const mix of MIXES) {
  const p = pool(results.filter((r) => r.mix === mix && !r.jazz));
  console.log(
    mix +
      ' pop/rock P/R: ' +
      CLASSES.map(
        (c) =>
          `${c} ${p.classes[c]!.precision.toFixed(2)}/${p.classes[c]!.recall.toFixed(2)} (${p.classes[c]!.tp}/${p.classes[c]!.fp}/${p.classes[c]!.fn})`,
      ).join('  '),
  );
}
console.log('\n' + lines.slice(0, 12).join('\n') + '\n\nwritten ' + OUT + '.md / .json');
