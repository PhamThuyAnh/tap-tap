# Decisions

Choices made while porting the design hand-off to the production app. Each entry: what was decided, why, and the
alternatives considered. Anything here can be changed later; the reference behaviour is the demo in
`tap-tap-design-handoff/design-handoff/reference/taptap-demo.html`.

## Repository layout

**The hand-off sits at `tap-tap-design-handoff/design-handoff/`, not `./design-handoff/`.** The prompt describes the
folder as `./design-handoff/` next to it, but the unzipped tree in this clone has one more level. The project was built
in the repository root as instructed, and every script and doc points at the real path.
_Alternative:_ moving the folder up one level — avoided so the user's checkout is not rearranged.

**`reference/taptap-demo.html` is git-ignored.** It embeds the SampleFocus drum samples as base64, so committing it to
a public repository would make the samples downloadable (see Licences). The rest of the hand-off (README, tokens,
component docs, the reference bundle) is committed as project documentation.
_Alternative:_ committing a copy of the demo with the samples stripped — possible later with a small script.

## Licences

**Drum samples live in `sounds-private/` (git-ignored) and are loaded when present.** `npm run sounds` extracts the 12
SampleFocus one-shots from the demo into that folder. A small Vite plugin (`vite.config.ts`) serves the folder under
`/tap-tap/sounds/drums/` in dev and copies it into `dist/` on a local build. The app fetches
`sounds/drums/manifest.json` at start-up; when it is missing (the public GitHub Actions build) every piece keeps its
synthesised Web Audio voice. The audio code is unchanged otherwise (`setDrumSamples`, `SAMPLE_MIX`, hi-hat choke).
_Alternatives:_ a private npm package or a separate asset host for the samples; committing them to a private repo.
Either can be plugged in by pointing `loadPrivateSamples` at another URL.

- **Superseded (owner, 19 Dec 2026): the samples ship with the public build.** The deployed site sounded different
  from the web demo (synth kit), so the owner chose to ship the demo's sample set (from the SampleFocus collection
  [Acoustic Drum Kit](https://samplefocus.com/collections/acoustic-drum-kit)): the 12 MP3s and their manifest are
  committed in `public/sounds/drums/`, `npm run sounds` writes there, and the `sounds-private/` Vite plugin is gone.
  The owner considers the SampleFocus samples free to use this way; SampleFocus' standard licence was earlier read as
  "in-app use, no redistribution as downloadable files", and a static site necessarily serves the files themselves.

**Counting voice generated with Piper TTS and the "Kristin" voice** (public-domain LibriVox recordings, no
attribution or commercial-use caveat), shipped under `public/sounds/voice/` and credited in the README. The hand-off's own
`VOICE_COUNTS` clips were unusable: see "Changes requested".

**Lufga and Avenir are not shipped.** They remain the first names in the `display` and `sans` stacks (used when
installed locally); Lexend and Nunito Sans load from `@fontsource`. Because the `@fontsource-variable` packages register
their families as "<Name> Variable", `scripts/gen-tokens.mjs` inserts that name right before the Google name in every
stack (e.g. `"Lexend Variable", "Lexend"`), keeping `tokens.json` the single source of truth.

## Storage

**Sheets in IndexedDB (Dexie), preferences in localStorage.** The prompt asks for IndexedDB instead of the demo's
localStorage; sheets, the seeded-samples list and the schema version are in Dexie (`src/data/db.ts`). Theme, keycaps,
editor layout and hidden panels stay in a tiny localStorage record (`taptap.prefs.v1`) because the theme has to be
applied **before the first paint** (an inline script in `index.html` reads it synchronously) — IndexedDB is async and
would flash the default theme.
_Alternative:_ mirror the theme into localStorage and keep everything else in Dexie — more code for no visible gain.

**Schema version and migration.** Every stored record carries `v` (currently 1) and `order`; `migrateSheet()` upgrades
any older or looser shape (the demo's v0 localStorage records: missing `marks`/`repeats`/dates, unsorted steps, marks on
missing notes, out-of-range repeats, unknown meters) and is unit-tested. `loadSheets()` rewrites rows whose normalised
form differs. On the very first run the samples are seeded once; a sample the user deleted never comes back by itself; a
sample added in a later version appears at the top (same rule as the demo). If the demo's localStorage keys exist on the
same origin, they are imported instead of the samples.

**Library order** is explicit (`order` column) so "new first", "duplicate after original" and "restore samples first" are
preserved exactly as in the demo. The library writes the whole list on each change (a few dozen rows at most); the
editor writes one sheet 600 ms after the last edit.

## Behaviour kept as in the demo (not "improved")

- **Language**: the first visit follows the browser; since 1 Dec 2026 the EN/VI choice is remembered in the prefs
  record (`lang`), as the owner asked (the hand-off only promised the theme and the keycap switch).
- **Sample sheets**: the demo ships eight; on 29 Nov 2026 the owner cut the defaults to four (see below).
- The metronome's "Voice" sound was once called "stick" in older prefs; `normalizeAccentSound` maps it.
- The `inert` attribute on the hidden page is set with an empty string (React 18 has no typing for it).

## Changes requested after the port (29 Nov 2026)

- **No tile morph from Metronome to Sheets.** The demo breaks the metronome panel into tiles that fly to the cards;
  the owner asked for the grid to appear directly, so the `tt:page` listener in `SheetLibrary` was removed (the
  page slide stays; the morph CSS in `components.css` is unused but kept verbatim).
- **Faster, smaller hidden score** (`CursorTrail`): the trail fades in 0.9 s instead of 1.6 s and the spotlight
  follows the pointer sooner; the staff spacing is 7.5 px instead of 9 (glyphs scale with it).

- **Playback timing made robust** (reported: notes smearing together / off the beat while a sheet plays). Measured with
  `scripts/audio-lead.mjs`: in the development build, with the mouse moving over the editor, hits were scheduled up to
  214 ms _late_ (the 120 ms look-ahead was eaten by 100–240 ms re-renders of the whole editor on every 1/16 step), and
  late hits all sound at once. Three fixes: the clock schedules 200 ms ahead; a step that is still late (a stall longer
  than the look-ahead) is dropped and the handlers skip it, so the grid stays on time instead of bunching; and the
  staff lines (`StaffLine`) and pad rows (`PadRow`) are memoised so a playhead move redraws only the line and the
  row it touches. After: no late hits, longest task 62 ms (dev build). Unit test: `clock.test.ts` "drops the steps
  missed during a main-thread stall".
- **Playback rides out browser-chrome interactions** (reported: opening the vertical tabs pane or switching tabs made
  a playing sheet stutter or drift). A side pane resizes the window many times a second; every resize re-measured the
  editor and rebuilt the hidden score canvas, stalling the main thread for 200–240 ms — longer than the 200 ms look-ahead.
  Now the clock schedules **500 ms** ahead (1.6 s while hidden); a step less than half a step late still sounds at once,
  later ones are dropped (grid kept); the score canvas is rebuilt only once the size settles (200 ms). Stop stays
  instant: every scheduled source is tracked (`track` in `src/audio/context.ts`) and `cancelScheduled()` silences what
  has not sounded yet. Tempo changes while playing apply within ~0.5 s. `scripts/audio-lead.mjs … mouse,resize,tabs`
  reproduces the stress: no late hit after the change.
- **Four default sheets** (Kit showcase – groove & fills, Funk groove & break, Rock – basic 8ths, Funk 16ths); the
  other four demo samples were retired. A browser that already holds a retired sample keeps it only if the user edited
  it (`RETIRED_SAMPLES` in `presets.ts` maps each id to the `updated` stamp it was seeded with; `loadSheets`
  drops an untouched copy). "Restore sample sheets" restores the four.
- **Drum kit**: the kit view starts 8 px in so the ride's hit halo is no longer clipped on the right; in a kit panel
  narrower than 560 px the "Play freely…" hint moves under the panel head on its own line instead of being truncated.
- **Sheet list view is two lines per row**: the created/edited dates sit on the line with the tempo, meter and length
  (CSS only, `app.css`); the grid cards keep three lines.
- **"Voice" metronome sound removed** (reported: no spoken count, then "two clicks on top of each other"). The 12
  `VOICE_COUNTS` clips in the hand-off are not speech: each one is a single 10 ms transient followed by silence (the
  loudest 50 ms sits at -27…-31 dBFS, no pitch periodicity), identical in bundle.js and the reference demo and decoded
  without error in Edge 158 and Chromium. Boosting them only made the transient a second click. With no usable
  recordings the option was dropped: `AccentSound` is `'click' | 'wood'`, `src/audio/voice.ts` and
  `public/sounds/voice/` are gone, old prefs naming "voice"/"stick" fall back to the click. A real spoken count can
  be added back later by restoring that module and shipping proper clips (a loudness-normalised set, about
  -12 dBFS short-term).
- **Voice regenerated from a different package** (same day). `scripts/make-voice.mjs` synthesises the 12 words with
  Piper TTS and `en_US-ljspeech-high` (LJ Speech, public domain), trims the silence, lifts the peak to -1 dBFS and
  encodes 48 kbps MP3s (33 KB in all). Measured: sustained sound for 120–200 ms per word, voiced pitch 145–220 Hz.
  The voice module is restored with its loudness normalisation (loudest 50 ms → about -12 dBFS) and the limiter; the
  click under the voice stays at half level. The "Voice" option, the tour text and the README credit are back.
- **Voice counts bars, not beats** (owner's decision, 30 Nov 2026). Speaking every beat and subdivision cannot work at
  tempo: a 1/16 syllable at 100 BPM lasts 150 ms, less than any intelligible TTS word. The purpose of the voice is to
  know where you are in the phrase, so it now speaks the bar's number on beat 1 of every bar ("ONE! · · · two · · ·
  three · · · four · · ·"), the other beats and all subdivisions click, and a Phrase setting (4 bars, default, or 8)
  appears when Voice is selected. The voice is Piper "Kristin" with level intonation (`VOICE_PUNCT=,`, lower noise,
  90 Hz high-pass), chosen by the owner on an audition page over LJSpeech, Cori and Bryce; the sentence-final
  intonation of isolated words sounded low and creaky. The clip set is nine words (1–8 and the emphatic ONE).
  The bar counter in the scheduler advances with the clock (also across dropped steps), so the spoken number stays
  aligned with the on-screen bar.
- **…and back to counting beats** (owner's decision, same day, after hearing it): "ONE! two three four" on every beat
  as in the demo, but subdivisions stay clicks (no "and / e / a / trip / let" clips any more), so nothing crowds at
  fast tempos; the Phrase setting and the bar counter are gone. The voice is raised two semitones
  (`VOICE_PITCH=2`: resample up, `atempo` back, length unchanged) at the owner's request, and the script now keeps
  only the first stretch of sound of each clip (Piper sometimes adds a stray syllable after a gap, heard as a tail on
  "three"). Seven clips, 27 KB.
- **Crisper voice** (owner: "needs more punch and clarity", "three sounds like three-ee", "a little lower"): the
  comma (continuing) intonation lengthened the last vowel, visible as the level rising again at the end of the clip, so
  the words are now sentence-final ("."), read at 0.85 pace with lower Piper noise, with a 3 kHz presence boost and a
  gentle compressor (3:1, -18 dB) so every word starts hard; pitch +1 semitone instead of +2.
- **"and" on 1/8** (owner): "ONE and two and three and four and"; triplets and 1/16 stay clicks. Eight clips.
- **Pitch evened out, ONE accented** (owner: "stress ONE, higher than 2-3-4; and must match 2-3-4"). Measured before:
  ONE! was the _lowest_ word (134 Hz, -1.4 st below 2-3-4) and "and" the highest (+1.7 st), because Piper's prosody
  is random per word. `make-voice.mjs` now measures each clip's median pitch and shifts it to `VOICE_F0` (146 Hz),
  with ONE! `VOICE_ACCENT` = 3 semitones above. After: 1–6 and "and" within ±0.2 st of each other, ONE! +3.5 st.
- **Words no longer cut at subdivisions** (owner: "1/8 and 1/16 cut the voice audibly"). A word was faded at the
  length of one subdivision step (117 ms for a 1/16 at 120 BPM). It now lasts until the next _spoken_ word: a whole
  beat with 1/4, triplets and 1/16, half a beat plus 80 ms of overlap with 1/8.
- **Accent by loudness, not pitch** (owner: "stress it, not a higher pitch"; "click under the voice a little
  louder"). ONE! is back at the pitch of the other numbers (`VOICE_ACCENT` default 0) and the levels are now ONE 1.0,
  other beats 0.7 (+3 dB apart), "and" 0.35 (owner: "quiet"); the click under the voice is 0.40/0.20/0.08 (about 3 dB under the plain
  click set instead of 6).
- **"and" removed again** (owner, 1 Dec 2026): every subdivision is a click; seven clips.
- **Bar number on beat 1** (owner, same day): "1 2 3 4 / 2 2 3 4 / 3 2 3 4 / 4 2 3 4" — beat 1 says the bar's
  number in a fixed 4-bar phrase (`PHRASE` in `voice.ts`; the first bar's is the emphatic ONE!), the other beats
  their own number. The scheduler keeps a bar counter again (advancing across dropped steps). No phrase setting.
- **…and back to "ONE 2 3 4" in every bar** (owner, 1 Dec 2026): no bar numbers; the bar counter is gone again.
- **Typing a tempo no longer moves the panel**: the BPM input took Chromium's own minimum input height plus its 2 px
  border, so the slider and everything below jumped while editing. `app.css` gives the input exactly 1em of height
  and absorbs the border with a negative margin (measured: panel 450 px before, during and after). The input also
  takes the exact measured width of the number it replaces (set on click), so − and + do not move either.
- **Click under the voice at full level** (owner, after two steps up): `M_SETS.voice.v` equals the plain click set
  (0.55/0.28/0.10).
- **From the whole-project verification (1 Dec 2026)**: Enter in a dialog's text field now confirms it (the rename box
  needed a click on Save); the library's list/grid choice is remembered in the prefs record (`view`); and the public
  build ships an empty `sounds/drums/manifest.json` placeholder so the browser no longer logs a 404 for the missing
  private samples (a local build still overwrites it with the real manifest; `TAPTAP_PUBLIC=1 vite build` produces the
  Pages variant on purpose).
- **↑ ↓ always change the tempo** (owner: after clicking a sound, ↑ ↓ switched the sound instead of the BPM). Segment
  groups now answer only to ← → and a mouse click on a segment no longer takes focus; the metronome's ↑ ↓ shortcut
  works whatever has focus except the slider (which handles its own keys). Tab navigation is unchanged. The same
  audit found the pads: after a mouse click on a pad, Space toggled that pad instead of playing; pads no longer take
  focus on a mouse click either (keyboard users Tab into the grid, where Space/Enter still toggle). Checked and fine:
  Play, −/+, Tap tempo, the kit pieces (already focus-free), the Reading-mode switch, library buttons.
- **Reading mode centres the score** (owner): on a wide window the staff stops at its natural width and used to
  sit against the left edge; `app.css` centres each staff line (`margin-inline: auto`). Editing mode is unchanged.
- **One-tap tempos under the slider** (owner, 19 Dec 2026): 60, 80, 100, 120, 150, 180, 200 (`TEMPO_PRESETS` in
  `Metronome.tsx`; the owner named 100, 120, 150). Each is a plain number (no frame, owner's request) under the slider at
  its own tempo with a small tick, in bold primary colour when the tempo matches; below 560 px they become an even row (at their tempo they would touch). Like the
  segments, a click does not keep focus, so Space and ↑ ↓ keep working.
- **A louder metronome** (owner: "louder", twice, 19 Dec 2026): the metronome page's clicks and spoken count go
  through one bus (`metroOut` in `tone.ts`): gain ×3 (`METRO_GAIN`), then a WaveShaper soft clip, linear up to 0.65 and
  bending towards a 0.86 ceiling (the 4x oversampling overshoots a clipped square by about 1 dB), so nothing reaches
  0 dBFS. Each metronome tone also holds its peak before decaying (`METRO_HOLD`: 15 / 8 / 3 ms for beat 1 / beats /
  subdivisions), which gives most of the extra loudness. Loudness over 50 ms, click set: beat 1 -14.3 → -5.7 dB,
  beats -20.8 → -10.2, subdivisions -30.9 → -22.5; beat 1 stays 4–5 dB above the other beats, and the voice keeps its
  balance with the click. A `DynamicsCompressor` limiter was tried first and dropped: on 30 ms clicks Chrome's
  compressor cut about 9 dB even far below its threshold. The sheet editor's click is unchanged, to keep its balance
  against the drums.

- **Open hi-hat a little quieter** (owner, 19 Dec 2026): `SAMPLE_MIX.hihatOpen` 0.28 → 0.23 (about −1.7 dB); the
  synthesised fallback voice is scaled the same (peak 2.2 → 1.8, noise 0.2 → 0.16).
- **The kit balanced by loudness, and about 2 dB louder** (owner, 19 Dec 2026: first "everything one step louder
  except crash 1", then "balance it so that no sound drowns another"). Measured offline — each recorded sample
  alone at normal velocity, and the loudest chords, through a copy of the drum bus (`e2e/.screenshots/voices.mjs`,
  `chord2.mjs`, git-ignored): simply raising every `SAMPLE_MIX` level ×1.25 changed nothing audible, the bus
  compressor (−14 dB, 4:1) gave it all back (+0.3 dB), and the loudest chords (accented kick and snare with a
  cymbal) already sat at −0.3 dBFS, so there was no headroom to turn up. Before, over the first 300 ms, tom 2 and
  the floor tom were 3–3.5 dB louder than the snare, the crash 1.3 dB louder than the snare and, ringing 2.6 s,
  3.5 dB louder over a second; the ride was 10 dB under the snare, its bell only 2.4 dB under. Now: kick 1 dB over
  the snare; tom 1, tom 2 and the floor tom about 1 dB under it; the crashes 2.3 dB under it at the hit and level
  with it over a second; the ride 8 dB under, its bell 4.5 dB over the ride; closed hi-hat 10 dB under the snare,
  open 1 dB over closed (the owner had asked for a little less open hi-hat), pedal 10.5 dB under; cross stick 6 dB
  under. A limiter (−2 dB, 20:1, 1 ms attack) follows the bus gain (now 1.0): the kit plays about 2.3 dB louder
  than before and the loudest chords peak at −0.1 to −0.4 dBFS instead of clipping (at −1 dB they clipped). The
  metronome's own click is a separate path and unchanged; the editor's click is now 2 dB under the drums where it
  was level.
- **Crash 1 quieter** (owner, 19 Dec 2026): `SAMPLE_MIX.crash` 0.33 → 0.25 (−2.4 dB). Measured through the bus
  (`voices.mjs`): peak −6.7 → −9.0 dBFS; over the first 300 ms 4.7 dB under the snare (was 2.3), over a second
  2.6 dB under it (was level). Crash 2 was not asked about and stays at 0.38 (2 dB under the snare at the hit).

## Import audio (Dec 2026)

**Signal processing, not a model.** The owner asked for a feature that is pure code logic: no AI per session, no
server, statically part of the app. The transcription is classic DSP in TypeScript (spectrogram, HPSS, onset curves,
autocorrelation tempo, template decomposition) running in a Web Worker. Same input, same output.
_Alternatives:_ an ONNX drum-transcription model in the browser (better on real mixes, but a model file, a licence to
check and not "pure logic"); a server with source separation (Demucs) — no backend on GitHub Pages.

**No YouTube or URL import.** Downloading audio from YouTube breaks its terms of service and needs a server; the owner
dropped every YouTube-related idea (link import, embedded player, tab-audio capture). Only files the user has.

**The audio is never stored or uploaded.** It is decoded, cut, analysed in memory and dropped when the dialog closes;
only the sheet is saved. No schema change: a draft is an ordinary sheet titled "‹file› (draft)".

**Templates come from the app's own synth voices.** `src/transcribe/synth.ts` is an offline copy of the recipes in
`src/audio/drums.ts` (seeded noise, RBJ biquads), so the templates ship as code, not as audio, and the same renderer
makes the test recordings. The private SampleFocus samples are not used (licence: in-app playback only).

**2-D templates at onsets instead of NMF over the whole spectrogram.** A first version factorised the full
spectrogram with 1-D templates (semi-adaptive NMF): a kick's falling pitch was split between the kick and the floor
tom and hi-hats were lost. Decomposing each onset's first ~70 ms (bands × 6 frames, each template also one frame
early and late) fixed both. On the four samples the first NMF version scored F 0.27–0.53; the
onset-template version, with the fixes below, scores 0.92–0.98.

**One tempo per sheet.** A sheet has one BPM, so the beat grid is fitted as a whole and may only drift by less than
half a 1/16 per eight beats; a dynamic-programming tracker (Ellis 2007) slipped onto the off-beats in the syncopated
bars of "Funk groove & break". The review offers ×2 / ÷2 and a typed BPM for octave mistakes.

**Toms and cymbals must stand out more** (3× and 2.5× the sensitivity): a bass note looks a lot like a floor tom
and noise a lot like a ride. A drum that is under 30–45 % of the loudest drum at the same onset is treated as bleed.

**Limits accepted for now:** 4/4, 3/4, 2/4 only (6/8 needs an eighth-note beat unit), straight 1/16 grid (no
triplets/swing), up to 120 s per analysis and 64 bars per draft (lifted to ten minutes and 256 bars on 19 Dec 2026, see below), hi-hat pedal / cross stick / crash 2 / ride bell
not written (pedal) or folded into snare / crash / ride.

**Dialog grew an optional third action** (`altLabel`/`onAlt`/`altDisabled`) and `confirmDisabled`/`hideConfirm`, so
the review can offer Cancel · Save to Sheets · Save & open; every existing dialog renders as before.

## Import audio measured on real recordings (17 Dec 2026)

**MDB Drums is the reference set** (23 MedleyDB recordings with drum, beat and downbeat annotations; drum track and
full mix; CC BY-NC-SA 4.0, so it is cloned locally, never committed). GMD, E-GMD and ENST-Drums were not reachable
from the build environment (their hosts are blocked there; ENST also needs a signed licence) and can be added to
`scripts/eval/` later. The owner's goal is chart songs (K-pop, V-pop, US-UK), so the **full mix, pop/rock** row is
the one that matters; jazz is reported apart.

**First measurement was much worse than on the synth kit**: F 0.37 on full mixes, 0.49 on drum tracks (kick 0.32:
real kicks are lower than the synth kick and were read as floor tom; snare precision 0.26: guitar and keys onsets were
written as snare). Changes, each kept only if it helped on MDB without breaking the synth tests:

| Change                                                                                                                    | Full mix | Drums only |
| ------------------------------------------------------------------------------------------------------------------------- | -------- | ---------- |
| first version                                                                                                             | 0.37     | 0.49       |
| retuned / damped kick, snare, hi-hat templates                                                                            | 0.41     | 0.68       |
| "not a drum" templates (a held note in a few bands)                                                                       | 0.58     | 0.73       |
| (same, limited to < 3 kHz — reverted: cymbal false hits rose)                                                             | 0.55     | 0.73       |
| toms ×4 sensitivity, 60 % bleed share                                                                                     | 0.59     | 0.76       |
| snare must be ≥ 35 % of a kick at the same onset                                                                          | 0.59     | 0.79       |
| bleed checked against named drums only (keeps ghost notes next to hi-hats), toms back to ×3                               | 0.66     | 0.80       |
| second pass with kick / snare / hi-hat templates learned from the recording                                               | 0.66     | 0.82       |
| default sensitivity 0.1 → 0.2 (the sweep peaks at 0.2–0.3); 50 instead of 80 solver iterations (same score, ~40 % faster) | 0.66     | 0.82       |

The synth-kit tests were loosened to match (clean ≥ 0.82, kick ≥ 0.95, snare ≥ 0.88; with band ≥ 0.78): the toms
and soft ride notes of "Kit showcase" are partly missed now, the price of fewer false toms on real kits.

**What is left is mostly the mix, not the method.** Drum tracks score 0.82 (kick 0.97, snare 0.84), the same
songs as full mixes 0.66 (snare 0.55). Removing the other instruments first (drum source separation) is the one change
that would close most of that gap — but every method that does it well is a trained model (e.g. Demucs), which the
"pure logic" rule excludes for now. Cymbals and toms are nearly never found on real kits (cymbal energy is taken by
snare and hi-hat templates); a longer, separate check of how long a high-band sound rings is the next idea there.

## Import audio, second tuning round (17 Dec 2026)

The owner chose "pure DSP first, then decide on a model". To avoid tuning to the test, the 15 pop/rock tracks were
split: 8 for tuning (alternate tracks in name order, `--set dev`), 7 held out (`--set test`). New measures: beat F
and downbeat F (every bar start of the grid against the annotated downbeats, ±70 ms) — the earlier "bar 1 right"
only looked at the first bar.

| Change (full mix / drums only, pop/rock)                                                       | Hits F          | Snare F         | Downbeat F      |
| ---------------------------------------------------------------------------------------------- | --------------- | --------------- | --------------- |
| start of this round                                                                            | 0.66 / 0.82     | 0.55 / 0.84     | 0.56 / 0.66     |
| "noise spread": a snare (1–6 kHz) or hi-hat (5–11 kHz) rise covering few bands counts for less | +0.01 dev       |                 |                 |
| repetition prior on kick / snare / hi-hat steps (×0.85 … ×1.6 by how many bars share the step) |                 | 0.61 / 0.84     |                 |
| harmonic change at the beat added to the bar-1 guess (weight 1; 3 hurt drum tracks)            |                 |                 | 0.63 / 0.66     |
| **end of this round**                                                                          | **0.67 / 0.82** | **0.61 / 0.84** | **0.63 / 0.66** |

Held out vs tuning half (full mix): hits F 0.68 vs 0.66 — no sign of fitting the tuning half.

Tried and dropped: per-drum loudness scales (more false kicks and snares in mixes: 0.65 → 0.62), percussive
(HPSS) patches instead of raw ones (cymbal recall up, snare down: 0.62), harmonic-series note templates for every
semitone E1–E5 (no gain, ~40 % slower), a stronger repetition prior (×0.4 … ×1.8: same score on MDB but it erased
fills and ghost notes on the synth kit's "Kit showcase"), and a crash detector from high-band rise, sustain and
centroid (no feature separates MDB's crashes from hi-hats).

**Where pure DSP stands**: about 0.67 on full mixes, against about 0.87 published for a trained model (ADTOF) on
MDB Drums. Kick is solid, snare and hi-hat are right about two times in three, toms and cymbals are not found, and
bar starts are right about two times in three. The next step, by the owner's plan, is to decide on a model.

## Import audio: a drum model in the browser (19 Dec 2026)

**Why a model.** Two DSP tuning rounds stopped at F 0.67 on full mixes (snare 0.61, toms and cymbals near 0): telling
a snare from a guitar chop or a ride from a noisy mix needs learned features. Requirements kept: free to run (no API,
no tokens, no server), static site, the audio never leaves the device.

**Which model.** ADTOF Frame_RNN (Zehren et al. 2023): trained on 359 h of real music, 5 classes (kick, snare, toms,
hi-hat, cymbals), ~450 000 weights (1.8 MB), works on full mixes directly (no source separation). Rejected: Demucs +
DSP (80–170 MB, minutes on a phone, weights licence unclear), Beat This! (beats only; weights hosted where this
build environment could not fetch them), paid APIs (cost per use). Licence CC BY-NC-SA 4.0: fine for a free app,
credited in the README and next to the file; if tap&tap ever becomes commercial the model must go (the DSP fallback
keeps the feature working).

**No ML library.** The network is small and fixed, so it is written out: `frameRnn.ts` (plain TypeScript, the
reference and fallback) and `kernels.c` → WebAssembly SIMD (matrix multiply, 3 × 3 conv + ReLU + batch norm, max
pool with TensorFlow "same" padding, Keras GRU with reset-after; 13 KB, base64 in `kernelsWasm.ts`, rebuilt with
`npm run model:kernels`). ONNX Runtime Web would add ~10 MB of runtime for the same result. The two engines agree to
~1e-6; the output matches ADTOF's own transcription of its test file (kick 63/63, snare 35/35, cymbals 12/12).
Weights are read from the official TensorFlow checkpoint with numpy only (`scripts/models/adtof_convert.py`).

**Input exactly as in training.** madmom's processing is reproduced (A4-aligned log filterbank with unique bins,
symmetric Hann window, frame i centred on sample 441·i, log10(1 + x)); the ADTOF-pytorch port's simplified features
and zero-padded pooling were not copied.

**Speed.** JS engine: 120 s in ~16 s; WebAssembly SIMD: ~1.9 s single-threaded; split over min(4, cores) Workers,
each slice with 400 frames (4 s) of overlap as the authors do for long tracks (onsets identical but for a few ±10 ms
ties). Each Worker also does its share of the harmonic/percussive split used for the bar-1 guess. Measured in
Chromium (production build, 2 cores): 2.7 s for 120 s, against 7.4 s for the DSP detector. _Superseded by the
three-step split below (19 Dec 2026)._

**Post-processing choices** (MDB dev half, confirmed on the held-out half): ADTOF's own thresholds kept (scaling
any other class did not help); toms need 1.5× (toms F 0.46 → 0.63 on the held-out half); the repetition prior kept.
Bar 1: the "first clear hit" nudge now counts back along the grid when the song starts before the first tracked beat
(it went to the wrong phase before) — downbeat F 0.73 → 0.86 with the model, 0.63 → 0.69 with DSP.

**Default, not an option.** The model is both more accurate and faster, so there is no switch: it is always tried
first, and the DSP detector runs only if the model can't be loaded or run (a note in the review says so).

## Import audio: faster, and the written lanes told apart (19 Dec 2026)

Owner: "make it as accurate and as quick as it can be". Measured first (Node, single thread, 125 s of music):
features 1.0 s, network 2.8 s (78 % of it the convolutions), harmonic/percussive split 0.76 s, beat grid 0.2 s; in
the browser 4 Workers took 1.6–1.9 s for 120 s, with a 0.3 s stall after the network and 0.2 s of finishing.

**Where the time went, and what changed.**

- **FFT with tables** (bit-reversal and twiddles precomputed, the first two stages without multiplies): 1.55× on the
  transform, identical output to 1e-12. **Median filters as sorted windows** (the time median slides along each
  band by insertion and removal, the frequency median is insertion-sorted) instead of a sort per cell: 3× on the
  split, identical to 2e-6. Both also serve the DSP fallback.
- **Beat grid fitted coarse-to-fine** (phase at whole frames for every period, then quarter frames around the best
  three): 4× on the fit, same result on every MDB track.
- **The network in three steps across Workers.** The convolutional part is local (4 frames of context) and exact on
  any slice, while the recurrent part has a long memory: 400 frames of overlap still moved 1 % of the onsets against
  a single run, and 800 moved 0.8 %. So each Worker now convolves exactly its slice (step 1, the costly part, no
  overlap), keeps the projection, and sends its first and last 800 rows back; then it runs the recurrence over its
  slice between its neighbours' rows (step 2: 8 s of warm-up either side at a tenth of the cost of convolving them);
  the first Worker, already loaded, does the finishing step (step 3) instead of a fresh one. With no overlap to pay
  for, a slice can be as short as 10 s: up to min(8, cores) Workers. The Workers start while the part is resampled,
  and the model's download starts when a file is chosen. `model.test.ts` checks the split is exact with full
  warm-up and close with 1 s of it.
- **The bar means what it shows**: the slices report features 22 %, convolutions 68 %, split 10 %; the whole 90 %
  for the slices, 10 % for the finish. (Before, the bar sat at 90 % through the split and the finish.)

Measured in Chromium, production build, 120 s of music (Disco), from the first frame of the progress card:

| Workers   | before    | after      |
| --------- | --------- | ---------- |
| 2 (cores) | ~3 s      | 1.9 s      |
| 4         | 1.6–1.9 s | 1.15–1.2 s |
| 8         | –         | 0.95–1.0 s |

The convolutions (now ~60 % of a Worker's time) are the remaining cost; a faster `kernels.c` (direct convolution
with register blocking instead of im2col + GEMM) is the next step, and needs a wasm32 clang, which this machine
does not have.

**The lanes the model does not name.** The model says hi-hat, cymbal, tom; which hi-hat, cymbal and tom the app
decided by rules never measured. A fourth level in `scripts/eval` now scores, on the matched onsets, what MDB
annotates finer (CHH/OHH, CRC/RDC/…, HIT/MHT/HFT/LFT) against what is written. Pop/rock, full mixes (drum-only in
brackets), chosen on the dev half and confirmed on the other:

- **Open hi-hat**: was "the top band 50–90 ms later keeps 30 % of its peak" → 75 % right (89 %), a quarter of the
  closed hats written open. Now 100–160 ms later and 50 %: **96 % (98 %)**. The rest of the mix sustains in those
  bands, hence the later window.
- **Crash vs ride**: was "two more cymbals within two beats → ride" → 76 % (77 %), two crashes in three written as
  ride (rock crashes come every bar). Now a cymbal whose top band keeps 65 % of its peak 100–160 ms later rings:
  crash; else fewer than four strong cymbals within two beats: crash; else ride: **97 % (97 %)**.
- **Which tom**: was 38 % (11 %): floor toms written as tom 1 or tom 2, because a few kicks and low snares the
  model took for toms (strength under the review's tom bar, so never written) split the pitch groups, and a lone
  group went to tom 1 above a 110 Hz centroid (every floor tom in MDB measures 108–231 Hz). Now the groups come
  from the toms the review would write, a group needs a quarter of them, and a lone group is the floor tom below
  240 Hz: **100 % (95 %)**. Three tracks have toms; the thresholds are a judgement, not a fit.
- Bar 1 "ok" counts a start a whole number of bars before the first annotated downbeat (a pickup bar): Britpop
  starts two beats before its first downbeat and was scored wrong for writing them. 80 % → 87 %.

Hits, tempo and beats are unchanged (F 0.93, beat F 0.97, downbeat F 0.86 on pop/rock full mixes): those are the
model's and the grid's, and were not touched.

## Import audio gets its own tab (19 Dec 2026)

**A third tab instead of a dialog in Sheets** (owner). The nav reads Metronome · Sheets · Import audio (`PAGES` in
`src/data/types.ts`, icon `wave`); the page track is `--pages` wide, so a fourth page only needs its slot. The Import
audio button left the Sheets header.

- **The page:** the header (title + the intro that used to open the dialog), then one glass card with the steps; the
  actions sit under the card: _Choose another file_ + _Analyse_ while choosing the part, _Cancel_ while listening,
  _Back_ (to the part) + _Save to Sheets_ + _Save & open_ on the review. Enter in From / To analyses.
- **Saving moves to App** (`saveAudio`): the draft goes first in the list under a unique name (`uniqueTitle`, now
  exported from `SheetLibrary`), then the Sheets tab opens, with the "Saved to Sheets" toast (a `notice` prop of
  `SheetLibrary`) or the draft's editor for _Save & open_. An editor that was open on Sheets is closed for a plain
  save; its edits are already in the list that is written. The Import audio page then starts over (the audio is
  dropped), as closing the dialog did.
- **Switching tabs keeps the import where it was**, including a running analysis: the audio stays in memory only, never
  stored. Leaving the tab is not "Cancel".
- **Narrow screens (≤ 640 px):** the nav did not fit at phone width even with two tabs (the tools were off screen); with
  three, focusing the third tab scrolled the whole app sideways. The tabs now get their own row under the logo and the
  tools, and `.tt-app` uses `overflow: clip` (a `hidden` box can still be scrolled by focus).
- Tour: "Two pages" became "Three pages", plus one step on the Import audio page (the file button).
- **The page fits the window, like the metronome's** (owner, 19 Dec 2026: the review step scrolled on a 1490×824
  window, its card being one 720 px column of six fields). The block (header + card) now sits in the middle of the
  page (`.app-audio`: full height, `align-content: safe center`, so a window too short still scrolls from the top);
  the card is as wide as the metronome's, up to 1100 px, and from 680 px of card width the review runs in two
  columns (`.app-aimp__col`: tempo, bar 1, sensitivity | drums to write, the count, the notes; a rule between them
  as in the metronome card). From / To stay a 560 px pair so they do not stretch across the wide card. Measured in
  the browser with a 117 s recording (git-ignored `e2e/.screenshots/aimp-fit.mjs`): no overflow at any step at
  1490×824, 1280×720, 1920×1080, 1024×768 (two columns) and 820×1180 (one column).
- **A warning before the file is chosen** (owner, 19 Dec 2026): a callout (`.app-aimp__warn`, the `alert` icon on the
  accent tone, `role="note"`) on the first step says to use audio where the drums are loud and clear (a drum cover,
  a practice recording, a drums-only track), and that the sheet is a reference, never an exact transcription of the
  song, to be listened back and fixed in the editor. The intro used to say the first half in passing ("it works
  best when the drums are loud and clear; in a busy mix expect more to fix"); the owner found the two texts
  repeating each other, so the intro is now the one sentence on what the page does and the callout carries the
  advice. The page still fits the window at 1490×824; on a phone the callout wraps to seven lines.

## Playback keeps up on long sheets; the tempo's octave; what two hands can play (19 Dec 2026)

- **Playhead and kit late on an imported draft** (reported: after Save & open, the staff cursor and the drum kit ran
  behind the sound). Measured with a Playwright probe (the audio time of each step against the audio clock when the
  DOM changed; `e2e/.screenshots/lag.mjs`, git-ignored): with all three sections shown, every lane of the pads is one
  row over every bar of the sheet, so each step redrew all ~7,500 pads of a 47-bar draft — 300 ms tasks in the dev
  build, staff lag median 73 ms (p90 133, max 206) and the sound itself scheduled late (lead down to −8 ms); 34 ms
  median in the production build. Fix: `PadRow` renders a memoised `PadBar` per bar (and `HeadBar` for the counts),
  which gets `playhead` / `cursor` only when they fall inside it, so a step redraws two bars per lane. After: dev
  34 ms median (p90 46, max 65, one long task of 56 ms); production 16 ms median (p90 26, max 35); the 16-bar default
  sheet in production 15 ms. The ~15 ms left is one React commit and layout per step.

- **Fast songs read at half their tempo** (reported: at 166 BPM, double kicks and double snares came out spread apart
  and short of notes). Autocorrelation scored 83 BPM over 166 (a groove repeats every beat and every two beats alike,
  and the prior around 120 BPM sits between them), so the 1/16 grid was really a 1/8 grid: 16th-note doubles were
  written an 8th apart, or merged onto one step. `resolveOctave` (analyzeModel.ts): when the double of the chosen
  tempo is among the candidates and, at that double, most snare onsets (ADTOF-level, weighted) have another two
  beats later and next to none one beat later — a backbeat — the double is taken. Only the double, never the half: a
  half-time groove (snare on 3) read at half tempo would look like a backbeat and must stay. A slow song whose snare
  really plays every beat is now written at the double with a backbeat: the same music, the usual notation.
  Synthetic check (166 BPM, 8 bars, double kicks on 1 and 3, double snares on 4, over a band): 83 → 166 BPM, kick
  40/40 and snare 32/32 on their steps. MDB pop / rock, full mix: tempo right 87 % → 93 %, beat F 0.95 → 0.97,
  downbeat F 0.84 → 0.86, onset F unchanged (0.93).

- **What two hands can play** (reported: snare + crash + hi-hat on one step, open and closed hi-hat together, ride and
  ride bell together are impossible). `playable` (quantize.ts), applied on every review change: on one step at most
  one of hi-hat / ride / crash is written — the crash first, else the stronger (the hand that keeps time is the one
  that moves to the crash, and a hi-hat or ride "hit" under a crash is the crash's wash) — then at most two
  hand-struck notes in all (snare, toms, the cymbal), the strongest; the kick is a foot and always stays. Open and
  closed hi-hat cannot coincide by construction (one hi-hat lane, one mark per step), and ride bell, crash 2, cross
  stick and the hi-hat pedal are not written at all (folded into ride, crash, snare, nothing). Dropped notes are also
  left out of the evaluation's written hits. MDB onset F unchanged at 0.93: what was dropped was wrong or
  unannotated.

## Whole songs: ten minutes and 256 bars (19 Dec 2026)

The owner asked whether the 120 s limit could go. What it protected, measured before lifting it:

- **Time and memory grow linearly** with the length (every stage is linear in frames, the grid fit included). Ten
  minutes of music (a synthetic 238-bar funk loop over a band; production build, 8 cores): analysed in 4.1 s, 5,500
  notes in 239 bars. While it works the browser holds the mono samples (176 KB a second, 106 MB for ten minutes) and
  the model's spectrogram with its percussive part (70 KB a second); the decoded file itself (the browser's
  AudioBuffer, 212 MB for a ten-minute stereo MP3) was already held whole, limit or not. The DSP fallback keeps two
  finer spectrograms (0.35 MB a second each): heavy for ten minutes, but it only runs when the model cannot.
- **The one-tempo grid on long sections.** `fitGrid` searched the beat period in steps of 0.05 %; on ten minutes at
  240 BPM the best such period leaves the last beats a whole 1/16 off (synthetic onset curve, git-ignored
  `e2e/.screenshots/longgrid.ts`: beat error 6.2 frames in the middle, 25 at the end). The three best (period, phase)
  pairs are now refined in period steps of 0.005 % as well (0.03 s more on ten minutes): 0.10 / 0.07 frames. 70, 120
  and 180 BPM were within 0.3 frames before and after (the drift windows absorb what the period search leaves).
- **The editor with a whole song.** The pads strip (all three sections shown) was one row of every bar: a 256-bar
  sheet would be 40,000 pads. It now shows a page of 32 bars that follows the cursor and the playhead, as the staff
  already did. With the memoised pad bars (above), playing a 239-bar draft costs no long task: staff cursor 13 ms
  behind the sound, kit 14 ms (production build).
- So `MAX_SECTION` is 600 s and `MAX_BARS` 256 (ten minutes at 100 BPM; a six-minute song at 166 BPM); the part
  proposed after decoding is the whole file, up to the limit, instead of its first 60 s. The two constants remain
  as the guard for memory on small devices and can be raised again.

## The folded pads' rail sits under the drum kit (19 Dec 2026)

Each section folds toward its own edge and leaves a rail there: staff to the left, drum kit to the right, pads
downward. The pads' rail was a sticky strip across the whole bottom of the page, even with the staff on the left
and the kit on the right; the owner wanted it under the drum kit, as wide as the kit. Now, when the kit is shown
(staff + kit, or the kit alone), the kit card and the rail share one column of the pinned height
(`.tt-editor__kitcol`: the kit, a 12 px gap, the 44 px rail; sticky as the kit card was), so the kit card is 56 px
shorter than the column and the staff's minimum height and the splitter are the full pinned height again. With no
kit on screen (staff alone, or nothing) the strip across the bottom stays: there is nothing to line up under. The
rail's height is written `44px / var(--u)` because rails are drawn at the UI scale (`zoom`), like the pinned rails'
offsets. Checked in the browser at 1760×1030 (UI scale 1.14) and 1280×760 (0.85): the rail's edges match the kit
card's, it stays put while the staff scrolls, clicking it brings the pads back (git-ignored
`e2e/.screenshots/railkit.mjs`; it clicks through the DOM, because Playwright's own click scrolls a button near the
bottom edge into view and drags the page track sideways, which a user's click never does).

## Version and update history from git (19 Dec 2026)

**The footer's version moves by itself** (owner: "auto-update the version"). It is `v<major>.<minor>.<commits on
HEAD>`, made in `vite.config.ts` (`src/lib/appVersion.ts`); `package.json` only holds major.minor. The tooltip line
under it carries the build date (it carried the short commit too until the owner asked, 19 Dec 2026, to show the
date only: the commit looked like something leaking). The date is the build machine's own, not UTC's: a build at
half past midnight here read "19 Dec" under a history whose newest day was 20 Dec (the days are the commits' own).
The dev server shows `-dev`. Without git, or in a shallow clone, the number is `package.json`'s own; the Pages
workflow checks out with `fetch-depth: 0`.
_Alternatives:_ bumping `package.json` in CI and committing it back (needs write access from the workflow, and a
commit per deploy); git tags per release (a manual step again).

**Hovering the version shows its updates** (owner), briefly (owner: "keep it short"):

- The history is `virtual:changelog`, generated from `git log` at build time and loaded on the first hover (its own
  chunk). One entry per commit people would notice: `docs`, `chore`, `test`, `ci`, `build`, `refactor`, `style`
  commits and merges are left out (they still count for the numbers). Each entry is the commit subject made one line:
  no `feat(scope):` prefix, no `(…)` asides, nothing after the first `;` (`brief`).
- The card above the version: the version and its build date, then "Latest updates · ‹day›": the newest day's
  entries (at most five). Commits are not releases, so the card speaks of the latest updates rather than of "this
  version". "View full update history" opens a dialog grouped by day. Each entry carries, at the right of its
  line, the first version that has it: its commit's own number (every commit counted, as the footer counts them)
  under the major.minor package.json held at that commit. So the footer's version tells which entries a build
  holds, and it may run ahead of the newest entry by the commits not worth a line. The tags were dropped on
  19 Dec 2026 when `v0.1.38` stood under a footer reading `v0.2.41` (the 0.2 bump sat among hidden commits after
  the last entry, so even the major.minor disagreed) and asked back the next day; the bump is now the first
  commit of the batch it names, so a batch shares its major.minor. Nothing in git marks a deploy, so the tag is
  not "the deploy that brought it" (tagging each deploy from the Pages workflow would give that; not done, it needs
  write access for the workflow). The day is the author date, the day the change was made, which a rebase keeps
  (the committer date moved a whole day's entries to the day the branches were cleaned).
- Hover or keyboard focus opens it, a tap or click too; it closes on leaving (after 250 ms, so the pointer can reach
  the button), on Escape or a click elsewhere. On screens up to 640 px the card spans the footer.
- The entries are in English (they are commit subjects); the labels around them are translated.
- **Only updates worth a line** (owner, 19 Dec 2026: "crash quieter, small edits, stray commits do not belong in the
  history; make the full history easier to read"). From now on a commit carries a git trailer when it is not an
  update: `Changelog: skip` leaves it out of the history (it still counts for the version number), and
  `Changelog: <text>` makes that text its line instead of the subject (`git log` prints the trailer through
  `%(trailers:key=Changelog,valueonly)` in `LOG_FORMAT`; git only reads trailers from the message's last paragraph,
  so the line goes in the same block as `Co-Authored-By`, not in a paragraph of its own). The commits already on
  GitHub that the owner would not mention are listed by subject in `MINOR` (engineering notes, small tweaks, the
  steps of Import audio), and the first day's build steps show as one line, "First version: metronome and drum
  sheets" (`TITLES`); both lists are for those commits only, since their subjects cannot be reworded without a
  force push. The commits not yet pushed were rewritten with trailers instead (owner, 20 Dec 2026: "clean commits
  on every branch"): follow-ups squashed into the commit they fix, every commit carrying `Changelog: skip` or its
  line. The dialog: a section per day with a ruled heading, one dotted line per update at 14 px; 560 px wide.
- **A feature is one line** (owner, same day: "people meet a new feature finished, they do not know the fixes made
  while building it; the history sums up what is finished and deployed, not each step"). The history speaks of
  what the live site gains: a feature built over several commits before it is published has one line, carried by
  the commit that completed it (`Changelog: <line>`), and its other commits are skipped (`Changelog: skip`, or
  `MINOR` for those already on GitHub). A change to something people already use gets a line of its own only if
  they would notice it. So the 19 Dec batch (everything since the 1 Dec publish, deployed together) reads: version
  and update history in the footer; the drum kit plays recorded samples, balanced by loudness; Import audio: a
  recording becomes a draft sheet to edit; playhead and drum kit keep up with the sound on long sheets; metronome:
  common tempos at one tap, louder clicks and count. Five lines where the commits were thirty.
- **Which number moves** (owner, 20 Dec 2026: "what counts as 0.2, 0.3? when is it 1.0?"). The third number is the
  commit count and moves by itself. major.minor is a `chore: version X.Y` commit at the start of the batch it
  names: a minor for a batch of features people see deployed together (0.1 the first publish, 0.2 the 19 Dec
  batch); fixes and tuning move only the count. 1.0 waits until the app keeps its promise without a warning:
  Import audio proven on the owner's own recordings without big changes, no known large bug, the saved sheets and
  the JSON export no longer changing shape. Asked whether Import audio, a new feature, should not make 1.0 at once,
  the owner kept 0.2: it still calls itself a draft. After 1.0: features 1.1, 1.2; fixes the count; a change that
  breaks saved data or the export, 2.0 with a migration.

## A page's description: one sentence per line (20 Dec 2026)

The line or two under a page's title ("Pick a tempo and time signature, then press Play (or Space). Changes while
playing start on the next bar.") wrapped as a paragraph, with `text-wrap: balance` making the two lines the same
length: a break fell in the middle of a sentence ("...listens for the beat and the drums / and writes them as a
draft sheet you can edit."). The owner: "don't break lines like that; one sentence, one line". `PageHeader` now
splits a string description into sentences (at `.`, `!` or `?` followed by a space and a capital, so "v1.2" or
"e.g. x" inside a sentence does not split) and puts each in a block of its own; the description's width went from
62ch to 80ch so the longest sentence (the Import audio intro, 88 characters) fits on one line at any desktop or
tablet width. On a phone a long sentence still wraps on its own, which is the only place it can. The balance rule
stays for the empty-library text, which is a paragraph.

## Code structure

- `src/audio/` splits the bundle's audio into context + warm-up, clock, click sets, voice counts (URL-loaded with
  onset compensation and loudness normalisation) and drum voices/samples. Modules register their warm-up work with `onAudioWarm` so the first tap
  or key decodes samples and voices exactly as before.
- `src/i18n/` holds every string of the bundle in two typed tables (`en`, `vi`); `vi` is checked against the shape of
  `en` by TypeScript so no key can be missing.
- `bundle.css` is kept verbatim as `src/styles/components.css` (the hand-off asks for 1:1 visuals); `tokens.css` is
  generated and byte-for-byte equal to the demo's theme CSS; the demo's page extras became `src/styles/app.css` with the
  `demo-*` classes renamed to `app-*`.
- ESLint runs `eslint-plugin-react-hooks` 7 with its React-Compiler rules (`refs`, `set-state-in-effect`, `immutability`,
  `purity`) switched off: the reference keeps live values in refs during render (`api.current = …`) and sets state from
  audio-clock callbacks, and the port follows it 1:1 rather than restructuring working timing code.

## Verification

- Visual comparison (`node scripts/shots.mjs`): app vs demo at 1440×900 and 1280×720, Practice room and Espresso, for
  the metronome, the sheet list and the editor. At the time of the port no differences were found beyond the intended
  footer change (LinkedIn → GitHub + Report a bug). Intended differences added since (see "Changes requested after the
  port"): the sheet list shows four default sheets, two lines per row in list view and no tile morph on arrival; the
  drum kit view is shifted 8 px and its hint moves under the head in a narrow panel; the hidden score is smaller and
  fades faster. One dev-only difference was fixed: React StrictMode replayed the editor's save effect and
  showed the "Saved" toast on open; the first-document guard now compares the document object itself.
- Unit tests: 50 (migration, DB seeding incl. retired samples, sheet file, lanes, clock scheduling incl. hidden tab
  and stalls, voice onset and gain, components).
- e2e: 6 Playwright flows (metronome play/stop + tempo keys + settings keys, hidden-tab timing, create/edit/record/play
  a sheet + undo + autosave across reload, export → import round trip, theme + language switch + persistence, footer).
- Differences that could not be matched: none known beyond the intended ones above. Not re-checked by hand on real
  tablets (pointer: coarse paths are ported as-is).

## Open points for later

- Switch the Pages workflow trigger to `push` on `main` once the first manual deploy is confirmed (`PUBLISH.md`).
