/* From a spectrogram to drum hits. Each onset is split into templates made from the app's own drum voices
   (template-based non-negative decomposition: no training, no model). Also a deliberately simple baseline (band
   energies at each onset) that the tests use to show the template path is worth its extra code. */
import { percussive, spectrogram, SR, type Spec } from './dsp';
import { maxOf, novelty, peakPick } from './rhythm';
import { renderVoice, type SynthVoice } from './synth';

/** The lanes the transcription can write. Cross stick, hi-hat pedal, crash 2 and ride bell are folded into their
    neighbours (snare, —, crash, ride): telling them apart from a recording is beyond this method. */
export type DrumClass = 'kick' | 'snare' | 'tom1' | 'tom2' | 'floor' | 'hihat' | 'crash' | 'ride';
export const DRUM_CLASSES: readonly DrumClass[] = ['kick', 'snare', 'tom1', 'tom2', 'floor', 'hihat', 'crash', 'ride'];

/** Templates: the app's voices, plus retuned / shorter variants of kick, snare and hi-hat (real kits are tuned
    lower or higher, and damped or ringing, compared with the synth kit); several may feed one class. */
interface Component {
  voice: SynthVoice;
  cls: DrumClass;
  tune?: number;
  decay?: number;
}
const COMPONENTS: readonly Component[] = [
  { voice: 'kick', cls: 'kick' },
  { voice: 'kick', cls: 'kick', tune: 0.7 },
  { voice: 'kick', cls: 'kick', tune: 0.5, decay: 0.6 },
  { voice: 'snare', cls: 'snare' },
  { voice: 'snare', cls: 'snare', tune: 0.8, decay: 1.4 },
  { voice: 'snare', cls: 'snare', tune: 1.3, decay: 0.6 },
  { voice: 'xstick', cls: 'snare' },
  { voice: 'tom1', cls: 'tom1' },
  { voice: 'tom2', cls: 'tom2' },
  { voice: 'floor', cls: 'floor' },
  { voice: 'hihat', cls: 'hihat' },
  { voice: 'hihat', cls: 'hihat', tune: 0.75 },
  { voice: 'hihatOpen', cls: 'hihat' },
  { voice: 'crash', cls: 'crash' },
  { voice: 'crash2', cls: 'crash' },
  { voice: 'ride', cls: 'ride' },
  { voice: 'ridebell', cls: 'ride' },
];

/** Frames in a patch: the attack and the first ~70 ms after it (enough for a kick's pitch drop). */
export const PATCH = 6;

/**
 * What a hit adds to the spectrum at an onset frame: PATCH frames × bands, each the rise over the level just before
 * the hit (what was already ringing — a crash, a bass note — is not counted again). Frame-major.
 */
export function patchAt(s: Spec, t: number, out = new Float32Array(PATCH * s.bands)): Float32Array {
  const { bands, data, frames } = s;
  for (let b = 0; b < bands; b++) {
    /* the level before the hit: the loudest of three frames, so noise and ringing are not mistaken for the hit */
    let base = 0;
    for (let f = Math.max(0, t - 5); f <= Math.max(0, t - 3); f++) base = Math.max(base, data[f * bands + b]!);
    for (let k = 0; k < PATCH; k++) {
      const f = Math.min(frames - 1, Math.max(0, t - 1 + k));
      out[k * bands + b] = Math.max(0, data[f * bands + b]! - base);
    }
  }
  return out;
}

interface Templates {
  /** patches summing to 1: each component at the onset frame and one frame either side (an onset found in a busy
      mix can land a frame early or late) */
  patches: Float32Array[];
  /** which component each patch belongs to (−1: a "not a drum" patch) */
  comp: number[];
  /** total of the patch of one normal hit (vel 0.6): the unit a recording's hits are measured in */
  ref: number[];
}
let TEMPLATES: Templates | null = null;
/** The patch of one hit of each of the app's synth voices, taken at the onset the detector itself finds. */
export function templates(): Templates {
  if (TEMPLATES) return TEMPLATES;
  const patches: Float32Array[] = [];
  const comp: number[] = [];
  const ref: number[] = [];
  const lead = 0.2;
  COMPONENTS.forEach(({ voice, tune, decay }, ci) => {
    const x = new Float32Array(Math.round((lead + 0.6) * SR));
    x.set(renderVoice(voice, SR, 0.6, 0.6, 7, tune, decay), Math.round(lead * SR));
    const s = spectrogram(x);
    const nov = novelty(percussive(s));
    let t = Math.round(lead * s.fps);
    for (let k = t - 3; k <= t + 3; k++) if ((nov[k] ?? 0) > (nov[t] ?? 0)) t = k;
    for (const d of [0, -1, 1]) {
      const p = patchAt(s, t + d);
      let sum = 0;
      for (let i = 0; i < p.length; i++) sum += p[i]!;
      for (let i = 0; i < p.length; i++) p[i]! /= sum || 1;
      patches.push(p);
      comp.push(ci);
      ref.push(sum);
    }
  });
  /* "not a drum": a note that starts and holds (piano, guitar, voice, bass) — energy in a few neighbouring bands,
     level over the patch's frames. Each is a place for a pitched onset's energy to go instead of the snare. */
  const B = patches[0]!.length / PATCH;
  const width = 4;
  for (let b0 = 0; b0 + width <= B; b0 += width >> 1) {
    const p = new Float32Array(PATCH * B);
    for (let k = 0; k < PATCH; k++) for (let b = b0; b < b0 + width; b++) p[k * B + b] = k === 0 ? 0.3 : 1;
    let sum = 0;
    for (let i = 0; i < p.length; i++) sum += p[i]!;
    for (let i = 0; i < p.length; i++) p[i]! /= sum;
    patches.push(p);
    comp.push(-1);
    ref.push(1);
  }
  TEMPLATES = { patches, comp, ref };
  return TEMPLATES;
}

export interface DrumHit {
  /** seconds */
  t: number;
  cls: DrumClass;
  /** how clearly it stands out, relative to the recording's typical hit (≈ 1 for a normal hit); the review's
      sensitivity slider filters on this */
  strength: number;
  /** level of the hit in "normal hits" of the app's kit, for accents and ghost notes */
  level: number;
  /** hi-hat only: it keeps ringing (open) */
  open?: boolean;
  /** share of the 1–6 kHz (snare) or 5–11 kHz (hi-hat) bands the hit's rise covers: high for a drum's noise, low for
      a note */
  flat?: number;
}

/** How much of the lo–hi Hz range the hit's rise covers (share of bands rising by at least 15 % of the strongest
    one, first three frames): a drum's noise burst covers most of it, a note's partials only a few bands. */
export function spread(p: Float32Array, centres: Float32Array, lo: number, hi: number): number {
  const B = centres.length;
  const v: number[] = [];
  for (let b = 0; b < B; b++) {
    if (centres[b]! < lo || centres[b]! >= hi) continue;
    let x = 0;
    for (let k = 1; k <= 3; k++) x += p[k * B + b]!;
    v.push(x);
  }
  const m = Math.max(0, ...v);
  if (!m) return 0;
  return v.filter((x) => x >= 0.15 * m).length / v.length;
}

/** A drum must reach this share of the loudest of the listed drums at its onset to count: a kick spills into the
    snare and the toms, a snare into the toms, everything into the cymbals. (A snare next to a loud hi-hat is not
    checked: that is where ghost notes live.) */
const BLEED: Partial<Record<DrumClass, [number, DrumClass[]]>> = {
  snare: [0.35, ['kick']],
  tom1: [0.45, ['kick', 'snare']],
  tom2: [0.45, ['kick', 'snare']],
  floor: [0.45, ['kick', 'snare']],
  hihat: [0.3, ['kick', 'snare', 'crash', 'ride']],
  crash: [0.45, ['kick', 'snare', 'hihat', 'tom1', 'tom2', 'floor']],
  ride: [0.45, ['kick', 'snare', 'hihat', 'tom1', 'tom2', 'floor']],
};

/** Onsets: peaks of the onset curve over all bands, and of the low and high bands on their own (a hi-hat between
    two snare hits barely moves the full-band curve), merged when they are within two frames. */
export function onsetFrames(perc: Spec): number[] {
  const opts = { delta: 0.03, around: 2, meanLen: 6, wait: 3 };
  const all = [
    ...peakPick(novelty(perc), opts),
    ...peakPick(novelty(perc, 0, 200), opts),
    ...peakPick(novelty(perc, 5000), opts),
  ].sort((a, b) => a - b);
  const out: number[] = [];
  for (const t of all) if (!out.length || t - out[out.length - 1]! > 2) out.push(t);
  return out;
}

/** The share of its noise band a snare / hi-hat rise should cover (see `spread`); less scales its strength down. */
const NOISE_SPREAD: Partial<Record<DrumClass, number>> = { snare: 0.35, hihat: 0.75 };

/** Hits weaker than this never leave the analysis (the slider can only go this low). */
export const MIN_STRENGTH = 0.03;

function percentile(x: ArrayLike<number>, p: number): number {
  const a = Float32Array.from(x).sort();
  if (!a.length) return 0;
  return a[Math.min(a.length - 1, Math.floor(p * (a.length - 1)))]!;
}

/**
 * Non-negative least squares by multiplicative updates (KL divergence, Lee & Seung): how much of each template
 * the patch x holds. Templates are fixed; only the gains move. Same input, same output.
 */
export function unmix(x: Float32Array, tpl: Float32Array[], iterations = 50): Float64Array {
  const K = tpl.length;
  const n = x.length;
  let total = 0;
  for (let i = 0; i < n; i++) total += x[i]!;
  const g = new Float64Array(K).fill(total / K + 1e-12);
  const r = new Float64Array(n);
  for (let it = 0; it < iterations; it++) {
    r.fill(1e-12);
    for (let k = 0; k < K; k++) {
      const tk = tpl[k]!;
      const gk = g[k]!;
      for (let i = 0; i < n; i++) r[i]! += gk * tk[i]!;
    }
    for (let k = 0; k < K; k++) {
      const tk = tpl[k]!;
      let num = 0;
      for (let i = 0; i < n; i++) num += (tk[i]! * x[i]!) / r[i]!;
      g[k]! *= num; /* templates sum to 1, so the denominator is 1 */
    }
  }
  return g;
}

/**
 * Drum hits: every onset of the percussive spectrogram is split into the drum templates (2-D: bands × the first
 * frames after the hit, so a kick's falling pitch and a tom's are told apart). A drum that takes a clear share of an
 * onset is a hit. The raw spectrogram is used for the open hi-hat check (an open hat rings on).
 */
export function detectDrums(perc: Spec, raw: Spec, onProgress?: (p: number) => void): DrumHit[] {
  const base = templates();
  const onsets = onsetFrames(perc);
  const patches = onsets.map((t) => patchAt(raw, t));
  const measure = (
    tpl: { patches: Float32Array[]; cls: Array<DrumClass | null>; ref: number[] },
    from: number,
    to: number,
  ) =>
    patches.map((p, i) => {
      const g = unmix(p, tpl.patches);
      const m = new Map<DrumClass, number>();
      tpl.patches.forEach((_, k) => {
        const cls = tpl.cls[k];
        if (cls) m.set(cls, (m.get(cls) || 0) + g[k]! / tpl.ref[k]!);
      });
      if (onProgress && (i & 15) === 0) onProgress(from + ((to - from) * i) / patches.length);
      return m;
    });
  const first = {
    patches: base.patches,
    cls: base.comp.map((c) => (c < 0 ? null : COMPONENTS[c]!.cls)),
    ref: base.ref,
  };
  let levels = measure(first, 0, 0.5);
  /* second pass: kick, snare and hi-hat learn this recording's sound from the onsets where they clearly played alone
     (template adaptation, as in Wu & Lerch 2015), and every onset is split again with those added */
  const learned = { patches: first.patches.slice(), cls: first.cls.slice(), ref: first.ref.slice() };
  for (const cls of ['kick', 'snare', 'hihat'] as const) {
    const top = percentile(
      levels.map((m) => m.get(cls) ?? 0).filter((v) => v > 0),
      0.5,
    );
    const pick: number[] = [];
    levels.forEach((m, i) => {
      const own = m.get(cls) ?? 0;
      let all = 0;
      for (const v of m.values()) all += v;
      if (own >= top && own >= 0.7 * all) pick.push(i);
    });
    if (pick.length < 6) continue;
    const avg = new Float32Array(patches[0]!.length);
    const units: number[] = [];
    for (const i of pick) {
      const p = patches[i]!;
      let sum = 0;
      for (let k = 0; k < p.length; k++) sum += p[k]!;
      if (!sum) continue;
      for (let k = 0; k < p.length; k++) avg[k]! += p[k]! / sum;
      units.push(sum / (levels[i]!.get(cls) ?? 1));
    }
    let tot = 0;
    for (let k = 0; k < avg.length; k++) tot += avg[k]!;
    for (let k = 0; k < avg.length; k++) avg[k]! /= tot || 1;
    units.sort((a, b) => a - b);
    learned.patches.push(avg);
    learned.cls.push(cls);
    learned.ref.push(units[units.length >> 1]!);
  }
  if (learned.patches.length > first.patches.length) levels = measure(learned, 0.5, 1);
  /* the recording's loudness: a clear hit of its main drums (onsets that are only a bass note or noise are many but
     weak, so a high percentile of the strongest drum per onset) */
  const tops = levels.map((m) => Math.max(0, ...m.values()));
  const gain = percentile(tops, 0.85) || 1;
  const hits: DrumHit[] = [];
  const hiBands: number[] = [];
  raw.centres.forEach((c, b) => c >= 6000 && hiBands.push(b));
  const hiAt = (f: number): number => {
    if (f < 0 || f >= raw.frames) return 0;
    let s = 0;
    for (const b of hiBands) s += raw.data[f * raw.bands + b]!;
    return s;
  };
  onsets.forEach((t, i) => {
    const m = levels[i]!;
    for (const [cls, level] of m) {
      const strength = level / gain;
      if (strength < MIN_STRENGTH) continue;
      /* bleed: a share of a much louder hit at the same onset (a kick's boom in the floor tom, a snare's rattle in
         the crash band) is not a hit of its own */
      const bleed = BLEED[cls];
      if (bleed && level < bleed[0] * Math.max(0, ...bleed[1].map((o) => m.get(o) ?? 0))) continue;
      const hit: DrumHit = {
        t: t / perc.fps,
        cls,
        strength,
        level,
        flat:
          cls === 'hihat'
            ? spread(patches[i]!, raw.centres, 5000, 11000)
            : spread(patches[i]!, raw.centres, 1000, 6000),
      };
      /* a snare or hi-hat whose rise covers only a few bands is more likely a note (guitar, keys, voice): weaker */
      const need = NOISE_SPREAD[cls];
      if (need && hit.flat! < need) {
        hit.strength *= hit.flat! / need;
        if (hit.strength < MIN_STRENGTH) continue;
      }
      if (cls === 'hihat') {
        let peak = 0;
        for (let k = t; k <= t + 2; k++) peak = Math.max(peak, hiAt(k));
        let tail = Infinity;
        for (let k = t + 5; k <= t + 9; k++) tail = Math.min(tail, hiAt(k));
        hit.open = peak > 0 && tail / peak > 0.3;
      }
      hits.push(hit);
    }
  });
  /* an open hi-hat needs no crash at the same moment (a crash rings on in the same bands) */
  for (const h of hits)
    if (h.open && hits.some((o) => o.cls === 'crash' && Math.abs(o.t - h.t) < 0.05 && o.strength > 0.5 * h.strength))
      h.open = false;
  return hits;
}

/** Baseline: onsets of the whole signal, each labelled by which bands got louder. Kept for comparison only. */
export function detectBaseline(perc: Spec): DrumHit[] {
  const nov = novelty(perc);
  const peaks = peakPick(nov, { delta: 0.08 });
  const { bands, data, centres } = perc;
  const sum = (t: number, lo: number, hi: number): number => {
    let s = 0;
    for (let b = 0; b < bands; b++) if (centres[b]! >= lo && centres[b]! < hi) s += data[t * bands + b]!;
    return s;
  };
  const hits: DrumHit[] = [];
  const m = maxOf(nov) || 1;
  for (const t of peaks) {
    const u = Math.min(perc.frames - 1, t + 1);
    const low = sum(u, 30, 150);
    const mid = sum(u, 150, 4000);
    const high = sum(u, 6000, 11000);
    const tot = low + mid + high || 1;
    const strength = nov[t]! / m;
    if (low / tot > 0.35) hits.push({ t: t / perc.fps, cls: 'kick', strength, level: low });
    if (mid / tot > 0.3) hits.push({ t: t / perc.fps, cls: 'snare', strength, level: mid });
    if (high / tot > 0.15) hits.push({ t: t / perc.fps, cls: 'hihat', strength, level: high });
  }
  return hits;
}
