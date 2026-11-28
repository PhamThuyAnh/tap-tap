/* Generates the metronome's spoken counts with Piper TTS, then trims and peak-normalises each clip with ffmpeg and
   encodes it as a small MP3 (default: public/sounds/voice/, the shipped set). One-off tool; the clips are committed.
   Needs: PIPER (how to run piper, e.g. "…/venv/Scripts/python -m piper"; default "piper"), PIPER_MODEL (the .onnx
   voice, with its .json next to it) and ffmpeg (FFMPEG, default "ffmpeg").
   Tuning (env): VOICE_OUT (output dir), VOICE_PUNCT ("." = sentence-final fall, "," = level, continuing intonation),
   PIPER_NOISE / PIPER_NOISE_W (Piper noise scales; lower = cleaner, flatter), PIPER_LENGTH (pace, 1 = normal),
   PIPER_SPEAKER (multi-speaker models), VOICE_EQ (extra ffmpeg audio filter, e.g. "highpass=f=90"), VOICE_ONLY
   (comma-separated words to regenerate, the others are kept), VOICE_PITCH / VOICE_F0 / VOICE_ACCENT (see Pitch below).
   Shipped set: en_US-kristin-medium (LibriVox, public domain), VOICE_PUNCT="." PIPER_LENGTH=0.85 PIPER_NOISE=0.3
   PIPER_NOISE_W=0.5 VOICE_F0=146 VOICE_EQ="highpass=f=90,equalizer=f=3000:t=q:w=1:g=3,acompressor=threshold=-18dB:ratio=3:attack=5:release=60:makeup=2"
   (a comma made the voice lengthen the last vowel, "three-ee"; the EQ and compressor make the words crisper).
   Usage: PIPER="…/python -m piper" PIPER_MODEL=…/en_US-kristin-medium.onnx VOICE_PUNCT=, … node scripts/make-voice.mjs */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, process.env.VOICE_OUT || 'public/sounds/voice');
const PIPER = (process.env.PIPER || 'piper').split(' ');
const MODEL = process.env.PIPER_MODEL;
if (!MODEL) throw new Error('set PIPER_MODEL to the .onnx voice model');
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const PUNCT = process.env.VOICE_PUNCT || '.';
const EQ = process.env.VOICE_EQ ? ',' + process.env.VOICE_EQ : '';
const env = (k, d) => process.env[k] || d;

/* word → what the voice says: the beat numbers (up to six for 6/8); "1acc" is the emphatic beat 1 */
const WORDS = {
  1: 'one',
  '1acc': 'One!',
  2: 'two',
  3: 'three',
  4: 'four',
  5: 'five',
  6: 'six',
};
/* Pitch: VOICE_PITCH (semitones, default 0) shifts every word; VOICE_F0 (Hz) also evens the words out — each clip's
   median pitch is measured and shifted to that value (Piper's prosody is random, so without this "and" came out
   higher and "ONE!" lower than the numbers) — and VOICE_ACCENT (semitones, default 0) can lift the accented ONE; the
   accent is given by loudness in the app instead.
   A shift resamples up/down and corrects the tempo back, so the length stays. */
const PITCH = parseFloat(process.env.VOICE_PITCH || '0') || 0;
const F0 = parseFloat(process.env.VOICE_F0 || '0') || 0;
const ACCENT = parseFloat(process.env.VOICE_ACCENT || '0');
const pitchFilter = (semis) => {
  if (Math.abs(semis) < 0.05) return '';
  const r = Math.pow(2, semis / 12);
  return ',asetrate=' + Math.round(22050 * r) + ',aresample=22050,atempo=' + (1 / r).toFixed(4);
};
/** median pitch of a wav (autocorrelation over loud, voiced 30 ms frames) */
function medianF0(wav) {
  const sr = 22050;
  const pcm = execFileSync(
    FFMPEG,
    ['-loglevel', 'error', '-i', wav, '-f', 's16le', '-ac', '1', '-ar', String(sr), '-'],
    {
      maxBuffer: 1e8,
    },
  );
  const n = pcm.length / 2;
  const d = new Float32Array(n);
  for (let i = 0; i < n; i++) d[i] = pcm.readInt16LE(i * 2) / 32768;
  const win = Math.round(sr * 0.03);
  const hop = Math.round(sr * 0.01);
  const f = [];
  for (let i = 0; i + win <= n; i += hop) {
    let e = 0;
    let zc = 0;
    for (let j = 0; j < win; j++) {
      e += d[i + j] * d[i + j];
      if (j && d[i + j] * d[i + j - 1] < 0) zc++;
    }
    if (Math.sqrt(e / win) < 0.05 || (zc * sr) / (2 * win) > 2500) continue;
    let best = 0;
    let lag0 = 0;
    for (let lag = Math.round(sr / 400); lag <= Math.round(sr / 80); lag++) {
      let acc = 0;
      for (let j = 0; j + lag < win; j++) acc += d[i + j] * d[i + j + lag];
      if (acc > best) {
        best = acc;
        lag0 = lag;
      }
    }
    if (best / e > 0.5) f.push(sr / lag0);
  }
  f.sort((a, b) => a - b);
  return f.length ? f[f.length >> 1] : 0;
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'taptap-voice-'));
fs.mkdirSync(OUT, { recursive: true });
const manifest = {};
let total = 0;
const only = process.env.VOICE_ONLY ? new Set(process.env.VOICE_ONLY.split(',')) : null;
for (const [k, word] of Object.entries(WORDS)) {
  manifest[k] = k + '.mp3';
  if (only && !only.has(k)) continue;
  const text = word.endsWith('!') ? word : word + PUNCT;
  const wav = path.join(tmp, k + '.wav');
  const args = [
    ...PIPER.slice(1),
    '-m',
    MODEL,
    '-f',
    wav,
    '--sentence-silence',
    '0',
    '--length-scale',
    k === '1acc' ? String(env('PIPER_LENGTH', '1') * 0.9) : env('PIPER_LENGTH', '1'),
    '--noise-scale',
    env('PIPER_NOISE', '0.667'),
    '--noise-w-scale',
    env('PIPER_NOISE_W', '0.8'),
  ];
  if (process.env.PIPER_SPEAKER) args.push('-s', process.env.PIPER_SPEAKER);
  const r = spawnSync(PIPER[0], args, { input: text, encoding: 'utf8' });
  if (r.status !== 0) throw new Error('piper failed for ' + k + ': ' + r.stderr);
  /* trim the leading silence, keep only the first stretch of sound (Piper sometimes adds a stray syllable after a gap),
     trim the trailing silence (+ optional EQ), then lift the peak to -1 dBFS (the app evens the loudness at load) */
  const trimmed = path.join(tmp, k + '.trim.wav');
  execFileSync(FFMPEG, [
    '-y',
    '-loglevel',
    'error',
    '-i',
    wav,
    '-af',
    'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03:stop_periods=1:stop_duration=0.1:stop_threshold=-30dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.06,areverse' +
      EQ,
    trimmed,
  ]);
  const det = spawnSync(FFMPEG, ['-i', trimmed, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const peak = parseFloat((det.match(/max_volume: (-?[\d.]+) dB/) || [])[1] || '0');
  let semis = PITCH;
  const f0 = F0 ? medianF0(trimmed) : 0;
  if (f0) semis += Math.max(-5, Math.min(5, 12 * Math.log2((F0 * Math.pow(2, (k === '1acc' ? ACCENT : 0) / 12)) / f0)));
  const mp3 = path.join(OUT, k + '.mp3');
  execFileSync(FFMPEG, [
    '-y',
    '-loglevel',
    'error',
    '-i',
    trimmed,
    '-af',
    'volume=' + (-1 - peak).toFixed(2) + 'dB' + pitchFilter(semis),
    '-ac',
    '1',
    '-ar',
    '22050',
    '-codec:a',
    'libmp3lame',
    '-b:a',
    '48k',
    mp3,
  ]);
  const size = fs.statSync(mp3).size;
  total += size;
  const dur = spawnSync(FFMPEG, ['-i', mp3, '-f', 'null', '-'], { encoding: 'utf8' }).stderr.match(
    /time=(\d\d:\d\d:\d\d\.\d\d)/,
  );
  console.log(
    `${k.padEnd(5)} "${text}"  ${(size / 1024).toFixed(1)} KB  ${dur ? dur[1].slice(6) + ' s' : ''}` +
      (f0 ? `  F0 ${f0.toFixed(0)} Hz → ${semis >= 0 ? '+' : ''}${semis.toFixed(1)} st` : ''),
  );
}
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${Object.keys(manifest).length} clips, ${(total / 1024).toFixed(0)} KB → ${path.relative(ROOT, OUT)}/`);
