import { AUDIO, audioCtx, onAudioWarm, track } from './context';

/* Drum voices, synthesised with Web Audio so every piece has its own sound:
   kick (pitch-dropping sine + beater click), snare (two-tone body + band noise), three toms tuned high / mid / low,
   hi-hat (808-style metallic partials: closed, open, pedal chick), crash 1 (bright, splashy), crash 2 (darker, longer),
   ride (bell-like ping with a short wash). All voices go through one gentle compressor. */

export type DrumVoiceId =
  | 'kick'
  | 'snare'
  | 'xstick'
  | 'tom1'
  | 'tom2'
  | 'floor'
  | 'hihat'
  | 'hihatOpen'
  | 'hhpedal'
  | 'crash'
  | 'crash2'
  | 'ride'
  | 'ridebell';
export type DrumMark = 'accent' | 'ghost' | 'flam' | 'open';
export type DrumListener = (voice: DrumVoiceId, mark: DrumMark | null, fromSample: boolean) => void;

interface Bus {
  ctx: AudioContext | null;
  out: AudioNode | null;
  noise: AudioBuffer | null;
}
let BUS: Bus = { ctx: null, out: null, noise: null };

function drumOut(ctx: AudioContext): AudioNode {
  if (BUS.ctx !== ctx || !BUS.out) {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    const g = ctx.createGain();
    g.gain.value = 1;
    comp.connect(g);
    /* a limiter after the bus: the kit plays about 2 dB louder than through the compressor alone, and the loudest
       chords (accented kick and snare with a cymbal) stay under full scale instead of just reaching it */
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -2;
    lim.knee.value = 0;
    lim.ratio.value = 20;
    lim.attack.value = 0.001;
    lim.release.value = 0.05;
    g.connect(lim);
    lim.connect(ctx.destination);
    const len = Math.floor(ctx.sampleRate * 2.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    BUS = { ctx, out: comp, noise: buf };
  }
  return BUS.out as AudioNode;
}
function dEnv(ctx: AudioContext, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  return g;
}
interface NoiseOpt {
  type?: BiquadFilterType;
  f?: number;
  q?: number;
  hp?: number;
  peak: number;
  a?: number;
  d: number;
}
function dNoise(ctx: AudioContext, t: number, out: AudioNode, o: NoiseOpt): void {
  const src = ctx.createBufferSource();
  src.buffer = BUS.noise;
  src.loop = true;
  let node: AudioNode = src;
  if (o.type) {
    const f = ctx.createBiquadFilter();
    f.type = o.type;
    f.frequency.value = o.f ?? 1000;
    if (o.q) f.Q.value = o.q;
    node.connect(f);
    node = f;
  }
  if (o.hp) {
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = o.hp;
    node.connect(hp);
    node = hp;
  }
  const g = dEnv(ctx, t, o.peak, o.a || 0.001, o.d);
  node.connect(g);
  g.connect(out);
  src.start(t, Math.random() * 1.5);
  src.stop(t + (o.a || 0.001) + o.d + 0.05);
  track(src, t);
}
interface ToneOpt {
  type?: OscillatorType;
  f0: number;
  f1?: number;
  peak: number;
  a?: number;
  d: number;
  glide?: number;
}
function dTone(ctx: AudioContext, t: number, out: AudioNode, o: ToneOpt): void {
  const osc = ctx.createOscillator();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(o.f0, t);
  if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + (o.glide || o.d));
  const g = dEnv(ctx, t, o.peak, o.a || 0.002, o.d);
  osc.connect(g);
  g.connect(out);
  osc.start(t);
  osc.stop(t + (o.a || 0.002) + o.d + 0.05);
  track(osc, t);
}
interface MetalOpt {
  base: number;
  bp: number;
  q?: number;
  hp: number;
  peak: number;
  a?: number;
  d: number;
}
/* inharmonic square partials through a band-pass and a high-pass: cymbal and hi-hat colour */
function dMetal(ctx: AudioContext, t: number, out: AudioNode, o: MetalOpt): void {
  const sum = ctx.createGain();
  sum.gain.value = 0.16;
  [2, 3, 4.16, 5.43, 6.79, 8.21].forEach((r) => {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = o.base * r;
    osc.connect(sum);
    osc.start(t);
    osc.stop(t + o.d + 0.08);
    track(osc, t);
  });
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = o.bp;
  bp.Q.value = o.q || 0.8;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = o.hp;
  const g = dEnv(ctx, t, o.peak, o.a || 0.001, o.d);
  sum.connect(bp);
  bp.connect(hp);
  hp.connect(g);
  g.connect(out);
}

type Voice = (c: AudioContext, t: number, v: number, o: AudioNode) => void;
export const DRUM_VOICE: Record<DrumVoiceId, Voice> = {
  kick: (c, t, v, o) => {
    dTone(c, t, o, { f0: 160, f1: 44, glide: 0.12, peak: v * 1.5, d: 0.42 });
    dNoise(c, t, o, { type: 'highpass', f: 2500, peak: v * 0.25, d: 0.012 });
  },
  snare: (c, t, v, o) => {
    dTone(c, t, o, { f0: 220, f1: 175, peak: v * 0.5, d: 0.11 });
    dTone(c, t, o, { type: 'triangle', f0: 340, f1: 300, peak: v * 0.22, d: 0.07 });
    dNoise(c, t, o, { type: 'bandpass', f: 3200, q: 0.6, hp: 1200, peak: v * 0.85, d: 0.2 });
  },
  tom1: (c, t, v, o) => {
    dTone(c, t, o, { f0: 260, f1: 190, peak: v * 0.95, d: 0.3 });
    dNoise(c, t, o, { type: 'bandpass', f: 2200, q: 1, peak: v * 0.12, d: 0.035 });
  },
  tom2: (c, t, v, o) => {
    dTone(c, t, o, { f0: 185, f1: 135, peak: v * 0.95, d: 0.38 });
    dNoise(c, t, o, { type: 'bandpass', f: 1700, q: 1, peak: v * 0.11, d: 0.04 });
  },
  floor: (c, t, v, o) => {
    dTone(c, t, o, { f0: 120, f1: 82, peak: v * 1.0, d: 0.55 });
    dNoise(c, t, o, { type: 'bandpass', f: 1100, q: 1, peak: v * 0.1, d: 0.05 });
  },
  hihat: (c, t, v, o) => {
    dMetal(c, t, o, { base: 40, bp: 10000, q: 0.9, hp: 7000, peak: v * 1.6, d: 0.05 });
    dNoise(c, t, o, { type: 'highpass', f: 9000, peak: v * 0.18, d: 0.04 });
  },
  hihatOpen: (c, t, v, o) => {
    dMetal(c, t, o, { base: 40, bp: 9500, q: 0.8, hp: 6500, peak: v * 1.8, d: 0.42 });
    dNoise(c, t, o, { type: 'highpass', f: 8000, peak: v * 0.16, d: 0.35 });
  },
  hhpedal: (c, t, v, o) => {
    dMetal(c, t, o, { base: 38, bp: 8000, q: 1.2, hp: 5500, peak: v * 2.4, a: 0.004, d: 0.035 });
    dNoise(c, t, o, { type: 'bandpass', f: 6000, q: 1, peak: v * 0.12, a: 0.003, d: 0.03 });
  },
  crash: (c, t, v, o) => {
    dNoise(c, t, o, { type: 'highpass', f: 5200, peak: v * 0.55, d: 1.5 });
    dMetal(c, t, o, { base: 52, bp: 7500, q: 0.6, hp: 4500, peak: v * 0.35, d: 1.1 });
  },
  crash2: (c, t, v, o) => {
    dNoise(c, t, o, { type: 'bandpass', f: 3600, q: 0.5, hp: 2400, peak: v * 0.6, a: 0.006, d: 2.1 });
    dMetal(c, t, o, { base: 36, bp: 4800, q: 0.7, hp: 2800, peak: v * 0.3, a: 0.006, d: 1.6 });
  },
  ridebell: (c, t, v, o) => {
    dTone(c, t, o, { type: 'sine', f0: 1180, peak: v * 0.3, d: 1.4 });
    dTone(c, t, o, { type: 'sine', f0: 1750, peak: v * 0.18, d: 1.1 });
    dTone(c, t, o, { type: 'sine', f0: 2960, peak: v * 0.1, d: 0.7 });
    dMetal(c, t, o, { base: 70, bp: 4200, q: 3, hp: 2500, peak: v * 0.8, d: 0.6 });
  },
  xstick: (c, t, v, o) => {
    dTone(c, t, o, { type: 'triangle', f0: 1650, f1: 1300, peak: v * 0.5, d: 0.05 });
    dNoise(c, t, o, { type: 'bandpass', f: 2600, q: 2, peak: v * 0.4, d: 0.04 });
  },
  ride: (c, t, v, o) => {
    dMetal(c, t, o, { base: 64, bp: 5400, q: 2.2, hp: 3000, peak: v * 1.6, d: 0.9 });
    dTone(c, t, o, { type: 'sine', f0: 2650, peak: v * 0.12, d: 0.7 });
    dTone(c, t, o, { type: 'sine', f0: 3870, peak: v * 0.07, d: 0.45 });
    dNoise(c, t, o, { type: 'highpass', f: 9000, peak: v * 0.12, d: 0.25 });
  },
};

/* Recorded drum samples. setDrumSamples({ kick, snare, … }) takes data: URIs, ArrayBuffers or same-origin URLs;
   each piece without a sample keeps its synth voice. */
export type SampleSource = string | ArrayBuffer;
export type SampleMap = Partial<Record<DrumVoiceId, SampleSource>>;
interface Samples {
  src: SampleMap;
  buf: Partial<Record<DrumVoiceId, AudioBuffer>>;
  ctx: AudioContext | null;
  open: { s: AudioBufferSourceNode; g: GainNode } | null;
  listener: DrumListener | null;
}
const SAMPLES: Samples = { src: {}, buf: {}, ctx: null, open: null, listener: null };

export function setDrumSamples(map: SampleMap | null | undefined): void {
  SAMPLES.src = { ...(map || {}) };
  SAMPLES.buf = {};
  SAMPLES.ctx = null;
  const c = AUDIO.ctx;
  if (c) loadDrumSamples(c);
}
export function drumSamplesLoaded(): DrumVoiceId[] {
  return Object.keys(SAMPLES.buf) as DrumVoiceId[];
}
/** fn(voice, mark, fromSample) on every drum sound — for meters, tests or visuals. */
export function setDrumListener(fn: DrumListener | null): void {
  SAMPLES.listener = typeof fn === 'function' ? fn : null;
}
export function b64ToBuf(uri: string): ArrayBuffer {
  const b = atob(uri.slice(uri.indexOf(',') + 1));
  const u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u.buffer;
}
export function loadDrumSamples(ctx: AudioContext): void {
  if (SAMPLES.ctx === ctx) return;
  SAMPLES.ctx = ctx;
  (Object.keys(SAMPLES.src) as DrumVoiceId[]).forEach((k) => {
    const s = SAMPLES.src[k];
    if (!s) return;
    const get: Promise<ArrayBuffer> =
      s instanceof ArrayBuffer
        ? Promise.resolve(s.slice(0))
        : /^data:/.test(s)
          ? Promise.resolve(b64ToBuf(s))
          : fetch(s).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))));
    get
      .then((ab) => new Promise<AudioBuffer>((res, rej) => ctx.decodeAudioData(ab, res, rej)))
      .then(
        (buf) => {
          if (SAMPLES.ctx === ctx) SAMPLES.buf[k] = buf;
        },
        () => {
          /* keep the synth voice */
        },
      );
  });
}
onAudioWarm((c) => loadDrumSamples(c));

/** level of each recorded sample in the kit (samples are peak-normalised). Balanced by loudness on 19 Dec 2026
    (DECISIONS.md): kick and snare lead, the toms a touch under the snare, crash 1 about 4.5 dB under it (the owner
    asked for it quieter) and crash 2 about 2 dB under, the ride some 8 dB under and its bell 4 dB over the ride,
    the hi-hats 9–10 dB under the snare. */
export const SAMPLE_MIX: Record<DrumVoiceId, number> = {
  kick: 1.81,
  snare: 1.06,
  xstick: 1.3,
  tom1: 1.0,
  tom2: 0.56,
  floor: 0.5,
  hihat: 0.26,
  hihatOpen: 0.25,
  hhpedal: 0.22,
  crash: 0.25,
  crash2: 0.38,
  ride: 0.69,
  ridebell: 0.47,
};
function playSample(ctx: AudioContext, out: AudioNode, voice: DrumVoiceId, t: number, v: number): boolean {
  let rate = 1;
  let buf = SAMPLES.buf[voice];
  if (!buf && voice === 'hhpedal' && SAMPLES.buf.hihat) {
    buf = SAMPLES.buf.hihat;
    rate = 0.82; /* pedal chick: the closed hat, a little lower */
  }
  if (!buf) return false;
  v = v * (SAMPLE_MIX[voice] || 0.7);
  /* a closed hi-hat or the pedal chokes a ringing open hi-hat */
  if ((voice === 'hihat' || voice === 'hhpedal') && SAMPLES.open) {
    try {
      const o = SAMPLES.open;
      o.g.gain.setTargetAtTime(0.0001, t, 0.012);
      o.s.stop(t + 0.08);
    } catch {
      /* already stopped */
    }
    SAMPLES.open = null;
  }
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = v;
  s.connect(g);
  g.connect(out);
  s.start(t);
  track(s, t);
  if (voice === 'hihatOpen') SAMPLES.open = { s, g };
  return true;
}

/** Plays a lane with an optional articulation at audio time `at` (now when omitted). */
export function kitSound(lane: string, mark?: DrumMark | null, at?: number): void {
  try {
    const ctx = audioCtx();
    if (!ctx) return;
    const out = drumOut(ctx);
    const voice = (lane === 'hihat' && mark === 'open' ? 'hihatOpen' : lane) as DrumVoiceId;
    loadDrumSamples(ctx);
    const fn = DRUM_VOICE[voice];
    if (!fn) return;
    if (SAMPLES.listener) {
      try {
        SAMPLES.listener(voice, mark || null, !!(SAMPLES.buf[voice] || (voice === 'hhpedal' && SAMPLES.buf.hihat)));
      } catch {
        /* listener error */
      }
    }
    const v = mark === 'accent' ? 0.95 : mark === 'ghost' ? 0.2 : 0.6;
    const t = at || ctx.currentTime + 0.005;
    const hit = (when: number, vol: number): void => {
      if (!playSample(ctx, out, voice, when, vol * 1.5)) fn(ctx, when, vol, out);
    };
    if (mark === 'flam') {
      hit(t, v * 0.4);
      hit(t + 0.028, v);
    } else hit(t, v);
  } catch {
    /* audio unavailable */
  }
}
