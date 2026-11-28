import { AUDIO, onAudioWarm, track } from './context';

/* Voice: every bar is counted aloud, with the click still sounding underneath. Beat 1 is an emphatic "ONE!", the other
   numbers are calm; the count follows the subdivision: 1/4 "one two three four", 1/8 "one and two and …", 1/8T "one trip
   let …", 1/16 "one e and a …" (numbers up to six for 6/8). A smooth narrator voice (Piper neural TTS, "Lessac" — an
   audiobook-style voice), stored as small MP3s (~36 KB together) under public/sounds/voice/. */

export const VOICE_WORDS = ['1', '1acc', '2', '3', '4', '5', '6', 'a', 'and', 'e', 'let', 'trip'] as const;
export type VoiceWord = (typeof VOICE_WORDS)[number];

/** Syllables spoken on the subdivisions of a beat (null = the beat number itself). */
export const VOICE_SYLL: Record<number, Array<VoiceWord | null>> = {
  1: [null],
  2: [null, 'and'],
  3: [null, 'trip', 'let'],
  4: [null, 'e', 'and', 'a'],
};

interface VoiceState {
  buf: Partial<Record<VoiceWord, AudioBuffer>>;
  lead: Partial<Record<VoiceWord, number>>;
  ctx: AudioContext | null;
  base: string;
}
export const VOICE: VoiceState = { buf: {}, lead: {}, ctx: null, base: '' };

/** Where the spoken-count files live (set once by the app: `${BASE_URL}sounds/voice/`). */
export function setVoiceBase(url: string): void {
  VOICE.base = url;
  onAudioWarm((c) => loadVoices(c));
}

/* Where a spoken word is *heard* to land: the beat of a word is its vowel, not its first consonant (and decoders may also
   add a little silence in front). Find when the smoothed loudness first reaches half its peak; the clip is started that
   much early. */
export function voiceLead(buf: AudioBuffer): number {
  const d = buf.getChannelData(0);
  const sr = buf.sampleRate;
  const win = Math.max(1, Math.round(sr * 0.005));
  const env: number[] = [];
  let peak = 0;
  for (let i = 0; i < d.length; i += win) {
    let s = 0;
    const n = Math.min(win, d.length - i);
    for (let j = 0; j < n; j++) s += (d[i + j] as number) * (d[i + j] as number);
    const v = Math.sqrt(s / n);
    env.push(v);
    if (v > peak) peak = v;
  }
  for (let k = 0; k < env.length; k++) if ((env[k] as number) >= peak * 0.5) return Math.min(0.12, (k * win) / sr);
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
          }
        },
        () => {
          /* keep the click */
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
  g.gain.setValueAtTime(vol, t);
  g.gain.setValueAtTime(vol, Math.max(t, end - 0.03));
  g.gain.linearRampToValueAtTime(0.0001, end);
  s.connect(g);
  g.connect(ctx.destination);
  s.start(t);
  s.stop(end + 0.02);
  track(s, t0);
  return true;
}
