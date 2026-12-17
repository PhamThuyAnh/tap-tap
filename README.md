# tap&tap

A metronome and a drum sheet maker for drummers, in the browser. Tap pads or click the kit and the staff writes
itself; keep your sheets in your browser, back them up as JSON and print them to PDF. English and Vietnamese, six
colour themes, no account.

**Live:** https://phamthuyanh.github.io/tap-tap/ (see [PUBLISH.md](PUBLISH.md))

## Features

- **Metronome** — 50–250 BPM, 2/4 · 3/4 · 4/4 · 6/8, subdivisions (1/4, 1/8, 1/8T, 1/16), three sounds (Click,
  Woodblock, Voice — every beat counted aloud over the click; subdivisions stay clicks), tap tempo, a swinging drawing that follows the beat.
  Timing comes from the Web Audio clock with look-ahead scheduling, so it stays exact in a background tab.
- **Sheets** — a library of drum sheets (list or grid), four sample grooves, rename / duplicate / delete, export and
  import `.taptap.json`, restore the samples.
- **Editor** — five-line percussion staff (hands up, feet down, beamed by beat, accents, ghost notes, flams, open
  hi-hat, simile bars), a top-down drum kit you can play, a pad grid of every 1/16 step, 13 lanes (crash 1 & 2, ride,
  ride bell, hi-hat, open hi-hat, pedal, toms, snare, cross stick, floor tom, kick), per-note articulation menu,
  repeat bars, undo / redo, record a take in real time, metronome click while playing, reading mode, print / PDF.
  The three sections can be resized, swapped and folded; the layout adapts to what is shown.
- **Import audio** — turn a recording (MP3, WAV, OGG, M4A, FLAC) into a draft sheet: pick a part of up to two
  minutes, tap&tap finds the tempo, the bars and the drums (kick, snare, hi-hat with open/closed, three toms, crash,
  ride, accents and ghost notes), lets you fix tempo (×2 / ÷2 / typed), bar 1, sensitivity and which drums to write,
  then **Save to Sheets** or **Save & open** in the editor. Plain signal processing in a Web Worker — no AI model, no
  server: the audio never leaves the device and is not kept. Best on recordings where the drums are loud; see
  [How audio import works](#how-audio-import-works).
- **Look** — Practice room, Espresso, Neon, Royal, Volt and Orchid themes; a hidden sheet of music lights up
  under the mouse pointer; keycaps on every control can be switched off.
- **Guided tour** of each page from the `?` button.

## Keyboard shortcuts (desktop)

| Metronome |                                               |
| --------- | --------------------------------------------- |
| Space     | Play / Stop                                   |
| ↑ ↓       | BPM ±1 (hold: ±10 repeatedly)                 |
| ← →       | Sound (Click / Woodblock / Voice)             |
| Q W E R   | Time signature 2/4, 3/4, 4/4, 6/8             |
| A S D F   | Subdivision 1/4, 1/8, 1/8T, 1/16 (off in 6/8) |
| T         | Tap tempo                                     |

| Editor                       |                                                           |
| ---------------------------- | --------------------------------------------------------- |
| Space · ⇧ Space              | Play / Stop · Play from the start                         |
| Ctrl/⌘ Z · Ctrl Y / ⌘⇧ Z     | Undo · Redo                                               |
| R · M                        | Record · Metronome click on/off                           |
| T · I · K · O                | Crash 1 · Crash 2 · Ride · Ride bell                      |
| G · F · V                    | Hi-hat closed · open · pedal                              |
| Y · U · J                    | Tom 1 · Tom 2 · Floor tom                                 |
| H · N · B                    | Snare · Cross stick · Kick                                |
| Arrows / Enter               | Move between pads / toggle a pad                          |
| Right-click, Menu, Shift+F10 | How a note is played (Normal, Accent, Ghost, Flam, Open…) |

Keys are read from `KeyboardEvent.code`, so Vietnamese input methods (Telex, VNI) do not get in the way; shortcuts
pause while a text field has focus. Tablets get neither shortcuts nor keycaps.

## How audio import works

All of it is deterministic TypeScript in `src/transcribe/` (no training, no model file, same input → same sheet):

1. **Spectrogram** — the chosen part is down-mixed and resampled to 22.05 kHz with Web Audio, then a 1024-point FFT
   every 11.6 ms on a log-frequency axis (12 bands per octave, 30 Hz – 11 kHz).
2. **Drums apart from the rest** — harmonic/percussive separation by median filtering (Fitzgerald 2010): sustained
   notes are horizontal lines on a spectrogram, hits are vertical.
3. **Tempo and beat** — an onset curve (spectral flux) is autocorrelated, each candidate tempo scored on its beat,
   bar and 8th/16th periods under a prior around 120 BPM; then one 1/16 grid is fitted to the onsets as a whole
   (a sheet has one tempo) and allowed to drift by less than half a 1/16 every eight beats.
4. **Which drum** — at every onset, what the hit added to the spectrum over its first ~70 ms is split into
   templates (non-negative least squares): the app's own drum voices rendered offline by `src/transcribe/synth.ts`,
   retuned and damped variants of kick, snare and hi-hat, and "not a drum" templates (a note that starts and holds)
   that take the energy of guitars, keys and voices. A second pass adds kick, snare and hi-hat templates learned from
   the recording itself (the onsets where each clearly played alone). Each drum's share, measured in "normal hits",
   decides whether it was played; toms and cymbals must stand out more, a share that is only bleed from a louder
   drum at the same moment is dropped, and a snare or hi-hat whose rise covers only a few bands (a note, not a
   drum's noise) counts for less.
5. **Sheet** — every hit goes to the nearest 1/16 within its beat. A light repetition prior then favours kick,
   snare and hi-hat hits on steps where that drum plays in most bars (drum parts repeat; a masked snare on the
   backbeat is kept, a stray note elsewhere is dropped). Bar 1 is the beat with most kick and crash, least snare and
   the most harmonic change (chords tend to change on beat 1); the loudest and softest notes of a lane become
   accents and ghost notes; a hi-hat that keeps ringing is written open.

### How well it works

Measured on **MDB Drums** (23 real recordings from MedleyDB with annotated drum onsets, beats and downbeats;
CC BY-NC-SA 4.0, not included — clone https://github.com/CarlSouthall/MDBDrums and run
`npm run eval:transcribe -- --mdb "<path>/MDB Drums"`). F-measure of the hits (±50 ms) at the default sensitivity:

| MDB Drums, 15 pop / rock tracks | All hits | Kick | Snare | Hi-hat | Toms | Cymbals | Tempo right (×2/÷2 allowed) | Bar starts right (F) |
| ------------------------------- | -------- | ---- | ----- | ------ | ---- | ------- | --------------------------- | -------------------- |
| drums only                      | 0.82     | 0.97 | 0.84  | 0.79   | 0.04 | 0.02    | 93 % (100 %)                | 0.66                 |
| full mix (band + vocals)        | 0.67     | 0.84 | 0.61  | 0.66   | 0.02 | 0.07    | 80 % (93 %)                 | 0.63                 |

Jazz (swing, brushes) is much lower (0.35 full mix) — a straight 1/16 grid does not fit it. On the app's own synth
kit the four sample sheets come back with 0.84–0.97 (clean) and 0.80–0.95 (over a backing band). In short: kick,
snare and hi-hat are a useful draft, toms and cymbals are mostly missed, and a full mix needs more fixing than a drum
track. Not supported yet: 6/8, swing and triplets (the grid is straight 1/16), tempo changes, hi-hat pedal, cross
stick, crash 2 and ride bell (folded into snare, crash, ride).

## Your data stays in the browser

Sheets are saved automatically to IndexedDB (via Dexie) in this browser; theme, language, keycap and list/grid settings in
localStorage.
There is no server, no sign-in and no analytics. **Export JSON** is your backup and the way to move sheets to another
device; **Import JSON** always adds a new sheet.

## Local development

```bash
npm install
npm run sounds       # optional: extract the recorded drum samples from the design hand-off (see Licences)
npm run dev          # http://localhost:5173/tap-tap/
npm run check        # lint + typecheck + unit tests
npm run e2e          # Playwright end-to-end tests (downloads Chromium once: npx playwright install chromium)
npm run build && npm run preview   # production build served under /tap-tap/
```

Other scripts: `npm run tokens` regenerates `src/styles/tokens.css` from the design tokens; `node scripts/shots.mjs`
takes comparison screenshots of the app and the reference demo; `node scripts/make-voice.mjs` regenerates the spoken
counts with Piper TTS (needs `piper-tts`, the Kristin model and ffmpeg; see the script header).

Stack: Vite 7, React 18, TypeScript (strict), Dexie, Vitest + Testing Library, Playwright, ESLint + Prettier.
Project layout:

```
src/audio/       audio clock, click sets, spoken counts, drum voices and samples
src/transcribe/  audio import: spectrogram, separation, tempo and beat grid, drum detection, sheet writer, Worker
src/data/        types, lanes, sheet file format, sample sheets, IndexedDB + migration
src/i18n/        English and Vietnamese strings
src/components/  one folder per component (class names and CSS from the design system)
src/app/         page wiring and preferences
public/sounds/   spoken counts (voice/) and an empty drums/manifest.json placeholder; the real drum samples are
                 served from the git-ignored sounds-private/ in dev and copied into dist/ by a local build
```

The design hand-off (tokens, component docs, reference bundle) lives in `tap-tap-design-handoff/design-handoff/`.
Decisions taken while porting are in [DECISIONS.md](DECISIONS.md); the build plan in [PLAN.md](PLAN.md).

## Credits and licences

- Design and reference implementation: Asher Phạm.
- **Fonts** (self-hosted via `@fontsource`): Bricolage Grotesque, Lexend, Nunito Sans, JetBrains Mono, Noto Music —
  all under the SIL Open Font License. Lufga and Avenir are licensed typefaces: they are only named in the font
  stacks and are used when installed on your device; they are not shipped.
- **Counting voice**: the spoken counts were generated with [Piper TTS](https://github.com/rhasspy/piper) and its
  `en_US-kristin-medium` voice, trained on public-domain [LibriVox](https://librivox.org) recordings; the clips
  (7 MP3s, 24 KB) are shipped in `public/sounds/voice/`.
- **Drum samples**: the recorded one-shots come from [SampleFocus](https://samplefocus.com) under its standard
  licence, which allows use inside an app but not redistribution as downloadable files. They are therefore **not in
  this repository** and not in the public build (the kit falls back to its synthesised voices). Locally,
  `npm run sounds` extracts them from the hand-off into the git-ignored `sounds-private/`.
- Icons were drawn for this design system; the brand mark is the wordmark set in type.

Report a bug: https://github.com/PhamThuyAnh/tap-tap/issues
