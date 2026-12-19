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
- **Import audio** (its own tab, beside Metronome and Sheets) — turn a recording (MP3, WAV, OGG, M4A, FLAC) into a
  draft sheet: pick a part of up to ten
  minutes (a whole song), tap&tap finds the tempo, the bars and the drums (kick, snare, hi-hat with open/closed, three toms, crash,
  ride, accents and ghost notes), lets you fix tempo (×2 / ÷2 / typed), bar 1, sensitivity and which drums to write,
  then **Save to Sheets** or **Save & open** in the editor. A small drum-transcription model (ADTOF, 1.8 MB, fetched
  once from this site) runs in the browser in Web Workers — no server, no account, no cost per use: the audio never
  leaves the device and is not kept. About 2–3 s for two minutes of music on two cores, 4 s for a whole ten-minute song on eight; see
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

Everything runs in the browser, in `src/transcribe/` (TypeScript, plus one small WebAssembly file):

1. **Drum hits: the ADTOF model** (`src/transcribe/model/`). The part is resampled to 44.1 kHz; a log-filtered
   spectrogram is computed exactly as the model was trained on (madmom: 2048-point frames every 10 ms, 84 bands from
   20 Hz to 20 kHz); the "Frame_RNN" network of Zehren et al. (two convolution blocks, three bidirectional GRU layers,
   ~450 000 weights) gives every 10 ms the probability of a kick, snare, tom, hi-hat or cymbal onset, and its authors'
   peak picking turns that into hits. The network runs in WebAssembly SIMD (`kernels.c`; a plain-TypeScript copy is the
   fallback for old browsers) and is split over up to four Workers, each with 4 s of overlap. Then: toms are split
   into tom 1 / tom 2 / floor by pitch, cymbals into crash (alone) and ride (in a run), hi-hats that ring on are
   written open, and the louder and softer hits of a lane become accents and ghost notes.
2. **Tempo and beat** — the model's onset curve is autocorrelated, each candidate tempo scored on its beat, bar and
   8th/16th periods under a prior around 120 BPM; then one 1/16 grid is fitted to the onsets as a whole (a sheet has
   one tempo) and allowed to drift by less than half a 1/16 every eight beats.
3. **Sheet** — every hit goes to the nearest 1/16 within its beat; a light repetition prior favours kick, snare and
   hi-hat hits on steps where that drum plays in most bars. Bar 1 is the beat with most kick and crash, least snare,
   the most harmonic change (chords tend to change on beat 1) and, if the song starts with a clear hit, that hit's
   beat.

**Without the model** (offline on first use, or the file can't be loaded) the import falls back to the earlier
plain-DSP detector, and says so: harmonic/percussive separation by median filtering, then each onset split into
templates of the app's own drum voices (non-negative least squares). It is slower and much less accurate (below).

### How well it works

Measured on **MDB Drums** (23 real recordings from MedleyDB with annotated drum onsets, beats and downbeats;
CC BY-NC-SA 4.0, not included — clone https://github.com/CarlSouthall/MDBDrums and run
`npm run eval:transcribe -- --mdb "<path>/MDB Drums"`). F-measure of the hits (±50 ms) at the default sensitivity:

| MDB Drums, 15 pop / rock tracks | All hits | Kick | Snare | Hi-hat | Toms | Cymbals | Tempo right (×2/÷2 allowed) | Bar starts right (F) |
| ------------------------------- | -------- | ---- | ----- | ------ | ---- | ------- | --------------------------- | -------------------- |
| full mix (band + vocals)        | 0.93     | 0.98 | 0.92  | 0.93   | 0.49 | 0.86    | 93 % (100 %)                | 0.86                 |
| drums only                      | 0.95     | 0.98 | 0.96  | 0.96   | 0.54 | 0.84    | 93 % (100 %)                | 0.86                 |
| full mix, DSP fallback          | 0.67     | 0.84 | 0.61  | 0.66   | 0.02 | 0.07    | 80 % (93 %)                 | 0.69                 |

Jazz (swing, brushes) is lower: 0.69 full mix (0.80 drums only) — a straight 1/16 grid does not fit it. The model was
trained on other data (the ADTOF datasets), so MDB Drums is a fair test of it; the few post-processing choices (a
stricter threshold for toms) were made on half of the tracks and checked on the other half. Toms remain the weakest
lane. Speed for 120 s of music in Chromium on a 2-core machine: 2.7 s (DSP fallback: 7.4 s); more cores, faster.
Not supported yet: 6/8, swing and triplets (the grid is straight 1/16), tempo changes, hi-hat pedal, cross stick,
crash 2 and ride bell (folded into snare, crash, ride). What two hands can play is enforced on every step: one of hi-hat / ride / crash (the crash first) and at most two hand-struck notes, the kick besides. A song read at half its tempo (83 for 166) is corrected when the snare's backbeat says so.

The lanes the model does not name are decided by rules measured the same way (matched onsets, pop / rock full
mixes): open hi-hat 96 %, crash vs ride 97 %, which tom 100 % right. Speed, 120 s of music in Chromium: about 1 s
on 8 cores, 1.2 s on 4, 1.9 s on 2 (the convolutions run exactly per Worker slice; only the recurrent layers warm
up on the neighbours' rows).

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
src/transcribe/  audio import: drum model (model/), tempo and beat grid, DSP fallback, sheet writer, Workers
src/data/        types, lanes, sheet file format, sample sheets, IndexedDB + migration
src/i18n/        English and Vietnamese strings
src/components/  one folder per component (class names and CSS from the design system)
src/app/         page wiring and preferences
public/sounds/   spoken counts (voice/) and the recorded drum samples (drums/, with manifest.json)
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
- **Drum samples**: the recorded one-shots come from the SampleFocus collection
  [Acoustic Drum Kit](https://samplefocus.com/collections/acoustic-drum-kit), under SampleFocus' standard licence (owner's decision, 19 Dec 2026: shipped with
  the app, the same set as the web demo); they are in `public/sounds/drums/` (see the README there), and
  `npm run sounds` re-extracts them from the hand-off.
- **Drum transcription model** (Import audio): ADTOF "Frame_RNN" by Mickaël Zehren, Mattia Alunno and Paolo
  Bientinesi ([paper](https://doi.org/10.3390/signals4040042), [code and weights](https://github.com/MZehren/ADTOF)),
  under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/): non-commercial use, with attribution.
  The weights are converted unchanged into `public/models/adtof/frame_rnn.bin` (see the README there).
- Icons were drawn for this design system; the brand mark is the wordmark set in type.

Report a bug: https://github.com/PhamThuyAnh/tap-tap/issues
