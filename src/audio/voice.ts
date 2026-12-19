import { AUDIO, onAudioWarm, track } from './context';
import { metroOut } from './tone';

/* Voice: every beat is counted aloud with the click underneath — "ONE! two three four" in every bar (up to six in
   6/8); beat 1 is an emphatic "ONE!" (same pitch as the other numbers, 3 dB louder and read with more force). Subdivisions (1/8, 1/8T, 1/16) stay clicks: a spoken syllable needs about 200 ms to be intelligible,
   which a 1/16 at 100 BPM (150 ms) cannot give. A female narrator voice (Piper neural TTS, "Kristin",
   trained on public-domain LibriVox recordings, raised two semitones), seven small MP3s (~27 KB together) under
   public/sounds/voice/, made by scripts/make-voice.mjs. */

export const VOICE_WORDS = ['1', '1acc', '2', '3', '4', '5', '6'] as const;
export type VoiceWord = (typeof VOICE_WORDS)[number];

/** The word spoken on step `s` (0-based) of beat `b` (0-based); null = click only (every subdivision). */
export function countWord(b: number, s: number): VoiceWord | null {
  if (s !== 0) return null;
  return b === 0 ? '1acc' : (String(Math.min(b + 1, 6)) as VoiceWord);
}

interface VoiceState {
  buf: Partial<Record<VoiceWord, AudioBuffer>>;
  lead: Partial<Record<VoiceWord, number>>;
  /** per-clip make-up gain (see voiceGain) */
  gain: Partial<Record<VoiceWord, number>>;
  ctx: AudioContext | null;
  base: string;
  bus: { ctx: AudioContext; node: AudioNode } | null;
}
export const VOICE: VoiceState = { buf: {}, lead: {}, gain: {}, ctx: null, base: '', bus: null };

/* The Piper clips are quiet: their loudest 50 ms sits around -27…-31 dBFS, while the click underneath is a -5/-11 dBFS
   square wave, so on laptop speakers the count was masked by the click. Each clip gets a make-up gain that brings its
   loudest 50 ms to VOICE_TARGET (about -12 dBFS; the vol argument of playVoice still shapes beat 1 / beats / syllables
   on top of that), and the voices go through a fast limiter so the few sharp transients cannot clip. */
const VOICE_TARGET = 0.25;
const VOICE_MAX_GAIN = 16;
/** Make-up gain for a clip: VOICE_TARGET over the RMS of its loudest 50 ms, never below 1 or above VOICE_MAX_GAIN. */
export function voiceGain(buf: AudioBuffer): number {
  const d = buf.getChannelData(0);
  const w = Math.max(1, Math.round(buf.sampleRate * 0.05));
  let best = 0;
  for (let i = 0; i + w <= d.length; i += Math.max(1, w >> 2)) {
    let s = 0;
    for (let j = 0; j < w; j++) s += (d[i + j] as number) * (d[i + j] as number);
    best = Math.max(best, Math.sqrt(s / w));
  }
  if (!best) return 1;
  return Math.min(VOICE_MAX_GAIN, Math.max(1, VOICE_TARGET / best));
}
function voiceOut(ctx: AudioContext): AudioNode {
  if (!VOICE.bus || VOICE.bus.ctx !== ctx) {
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -10;
    lim.knee.value = 4;
    lim.ratio.value = 12;
    lim.attack.value = 0.002;
    lim.release.value = 0.08;
    /* the count is part of the metronome: same bus as its click, so their balance is unchanged */
    lim.connect(metroOut(ctx));
    VOICE.bus = { ctx, node: lim };
  }
  return VOICE.bus.node;
}

/** Where the spoken-count files live (set once by the app: `${BASE_URL}sounds/voice/`). */
export function setVoiceBase(url: string): void {
  VOICE.base = url;
  onAudioWarm((c) => loadVoices(c));
}

/* Where a spoken word is *heard* to land: the beat of a word is its vowel, not the consonant in front of it ("s-ix",
   "f-ive", "th-ree" start with a fricative that can last 100 ms or more, and decoders may add a little silence). Find
   the first 5 ms frame that is both loud (half the peak loudness) and voiced (few zero crossings: a fricative is noise
   above 2.5 kHz, a vowel is not); the clip is started that much early, at most VOICE_LEAD_MAX. */
export const VOICE_LEAD_MAX = 0.2;
export function voiceLead(buf: AudioBuffer): number {
  const d = buf.getChannelData(0);
  const sr = buf.sampleRate;
  const win = Math.max(1, Math.round(sr * 0.005));
  const env: number[] = [];
  const voiced: boolean[] = [];
  let peak = 0;
  for (let i = 0; i < d.length; i += win) {
    let s = 0;
    let zc = 0;
    const n = Math.min(win, d.length - i);
    for (let j = 0; j < n; j++) {
      const x = d[i + j] as number;
      s += x * x;
      if (j > 0 && x * (d[i + j - 1] as number) < 0) zc++;
    }
    const v = Math.sqrt(s / n);
    env.push(v);
    voiced.push((zc * sr) / (2 * n) < 2500);
    if (v > peak) peak = v;
  }
  for (let k = 0; k < env.length; k++)
    if ((env[k] as number) >= peak * 0.5 && voiced[k]) return Math.min(VOICE_LEAD_MAX, (k * win) / sr);
  return 0;
}

/** Fetches and decodes every count word for this context (once per context). */
export function loadVoices(ctx: AudioContext | null): void {
  if (!ctx || VOICE.ctx === ctx || !VOICE.base) return;
  VOICE.ctx = ctx;
  VOICE_WORDS.forEach((k) => {
    fetch(VOICE.base + k + '.mp3')
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((ab) => new Promise<AudioBuffer>((res, rej) => ctx.decodeAudioData(ab, res, rej)))
      .then(
        (b) => {
          if (VOICE.ctx === ctx) {
            VOICE.buf[k] = b;
            VOICE.lead[k] = voiceLead(b);
            VOICE.gain[k] = voiceGain(b);
          }
        },
        (err: unknown) => {
          /* the click keeps counting; say why in the console so a missing or undecodable clip is easy to spot */
          console.warn('tap&tap: count voice "' + k + '" not loaded from ' + VOICE.base, err);
        },
      );
  });
}

export function voicesLoaded(): number {
  return Object.keys(VOICE.buf).length;
}

/** Speaks word `n` so its vowel lands at audio time `when`; false when the clip is not ready. */
export function playVoice(n: VoiceWord, when: number, vol: number, maxSec: number): boolean {
  const ctx = AUDIO.ctx;
  const buf = VOICE.buf[n];
  if (!ctx || !buf) return false;
  const s = ctx.createBufferSource();
  const g = ctx.createGain();
  const lead = VOICE.lead[n] || 0;
  const t0 = when || ctx.currentTime + 0.005;
  const t = Math.max(ctx.currentTime + 0.002, t0 - lead);
  const end = t0 + Math.max(0.05, Math.min(buf.duration - lead, maxSec));
  s.buffer = buf;
  const v = vol * (VOICE.gain[n] || 1);
  g.gain.setValueAtTime(v, t);
  g.gain.setValueAtTime(v, Math.max(t, end - 0.03));
  g.gain.linearRampToValueAtTime(0.0001, end);
  s.connect(g);
  g.connect(voiceOut(ctx));
  s.start(t);
  s.stop(end + 0.02);
  track(s, t0);
  return true;
}
