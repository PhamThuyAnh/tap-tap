# tap&tap — build plan

Port of the design hand-off (`tap-tap-design-handoff/design-handoff/`) into a production Vite + React 18 + TypeScript app.
The reference bundle (`design-system/components/bundle.js` + `bundle.css`) is the spec in code form: ported component by
component, class names and CSS kept 1:1. Each phase ended with lint + typecheck + tests green. Status: **all phases done**;
nothing pushed or deployed (see `PUBLISH.md`).

## Phase 0 — scaffold

- [x] Default branch `main`, `origin` = https://github.com/PhamThuyAnh/tap-tap.git (never pushed from here)
- [x] Vite 7 + React 18 + TypeScript strict, ESLint (flat) + Prettier, Vitest + Testing Library, Playwright
- [x] `vite.config.ts`: `base: '/tap-tap/'`, build-time version/date, private-samples plugin
- [x] `scripts/gen-tokens.mjs` → `src/styles/tokens.css` (byte-for-byte the demo's theme CSS, plus the self-hosted font names)
- [x] `scripts/extract-sounds.mjs` → `sounds-private/*.mp3` (git-ignored); `scripts/make-voice.mjs` → `public/sounds/voice/*.mp3` (Piper, Kristin)
- [x] `PLAN.md`, `.gitignore` (samples and the reference demo stay private)

## Phase 1 — foundations (non-UI code out of the bundle)

- [x] `src/lib/` — cx, DOM helpers (isTyping, platform keys, media queries), portal, tooltips (`installTips`)
- [x] `src/hooks/` — useControlled, usePlaybackClaim, useTempoPress
- [x] `src/audio/` — context + warm-up, look-ahead clock, click sets/tone, voice counts (URL-loaded, onset compensation, loudness-normalised),
      drum voices + samples (manifest-loaded, synth fallback), drum listener
- [x] `src/data/` — types, lanes/kit/articulations, meter grid, resolvePattern, sheet file (export/import), presets (4 sample sheets),
      Dexie DB with `schemaVersion` + `migrateSheet()` + first-run seeding (+ demo localStorage import)
- [x] `src/i18n/` — EN + VI strings (music terms stay English)
- [x] Unit tests: migrate, DB seeding, sheet file round trip, resolvePattern/countLabel/meterGrid, clock scheduling, voice lead and gain

## Phase 2 — components (`src/components/<Name>/`)

- [x] Primitives: Icon, Wordmark, Button, IconButton, SegmentedControl, Switch, Badge, TextField, Dialog, Toast, KeyHint, ShortcutBar
- [x] Shell: NavBar (+LookMenu), Backdrop + CursorTrail (hidden score), PageHeader, AppFooter, Tour, AppShell
- [x] Metronome: PlayButton, BeatIndicator, MetronomeArt, Metronome
- [x] Sheets: SheetCard (+MiniPattern), SheetLibrary (+morph animation)
- [x] Editor: DrumPadGrid, NoteMenu, DrumStaff, DrumKit, SheetEditor
- [x] Component tests: Button, SegmentedControl, Dialog, DrumPadGrid editing, Metronome shortcuts, AppFooter

## Phase 3 — app

- [x] `src/app/` — App (page wiring as in the demo), prefs (theme, keycaps, editor layout), sheets store (Dexie),
      shortcuts dialog, footer (GitHub + Report a bug, no LinkedIn)
- [x] Fonts self-hosted via `@fontsource` (Bricolage Grotesque, Lexend, Nunito Sans, JetBrains Mono, Noto Music); Lufga/Avenir only as names in the stacks
- [x] Samples: load `sounds/drums/manifest.json` when present, else synth

## Phase 4 — verification

- [x] `npm run lint`, `npm run typecheck`, `npm test` green (46 unit tests)
- [x] Playwright e2e (6): metronome play/stop + tempo keys · hidden-tab timing · create/edit/record/play a sheet · export → import round trip · theme + language switch · footer links
- [x] Visual comparison against `reference/taptap-demo.html` at 1440×900 and 1280×720, light + Espresso (`node scripts/shots.mjs`); one dev-only toast fixed, no remaining differences
- [x] `npm run build && npm run preview` serves under `/tap-tap/`; no console errors; LinkedIn appears nowhere

## Phase 5 — publishing prep (nothing pushed or deployed)

- [x] `.github/workflows/pages.yml` — install → lint → typecheck → unit tests → build → upload Pages artifact → deploy; `workflow_dispatch` only
- [x] `PUBLISH.md`, `README.md`, `DECISIONS.md`

## Phase 6 — import audio (Dec 2026)

- [x] `src/transcribe/` — FFT + log-frequency spectrogram, median-filter HPSS, onset curves and peak picking, tempo by
      autocorrelation with a prior, one-tempo 1/16 grid fit with bounded drift, 2-D template decomposition of each
      onset (templates rendered from the app's synth voices by `synth.ts`), bleed suppression, open hi-hat check,
      quantiser to `SheetData` (tempo ×2/÷2/typed, bar-1 shift, sensitivity, lanes, accents/ghosts), band-energy baseline
- [x] Web Worker + client (decode, cut, down-mix/resample with `OfflineAudioContext`, progress, cancel)
- [x] `AudioImport` dialog (file → part + time signature → progress → review) with **Save to Sheets** and
      **Save & open**; `Dialog` gained an optional third action and disabled/hidden confirm; `wave` icon; EN + VI strings
- [x] Unit tests: DSP and rhythm (FFT, bands, HPSS, click-track tempo, sample tempos), quantiser (14 cases),
      end-to-end transcription of the four samples clean and over a backing band vs the baseline, determinism,
      silence; component tests of the dialog and the library; Playwright: import a WAV, save, reload, save & open, cancel
- [ ] Later: 6/8 and triplet grids, a waveform with draggable part markers, a "low confidence" highlight in the editor

## Phase 7 — measured on real recordings (Dec 2026)

- [x] `scripts/eval/` — WAV reader + resampler for Node, MDB Drums loader, onset scoring (±50 ms per class, ignore
      list for hi-hat pedal / tambourine), tempo and bar-1 checks, sensitivity sweep, Markdown + JSON report
      (`npm run eval:transcribe -- --mdb "<path>/MDB Drums" [--set pop] [--mix full_mix|drum_only]`)
- [x] Detector changes from the measurements (see DECISIONS.md): template variants, "not a drum" templates, bleed
      rules, second pass with learned templates, default sensitivity 0.2 — full mix pop/rock 0.37 → 0.66, drums only
      0.49 → 0.82
- [ ] GMD / E-GMD / ENST-Drums loaders (hosts blocked in the build environment)
- [ ] A personal test set of chart songs: sheets written by ear in tap&tap + bar-1 time, scored at sheet level
- [ ] Cymbals and toms on real kits; play the original audio with the sheet for checking by ear

## Phase 8 — second tuning round, pure DSP (Dec 2026)

- [x] Dev / held-out split of the MDB pop/rock tracks; beat F and downbeat F in the report
- [x] Noise-spread check for snare and hi-hat, repetition prior (kick / snare / hi-hat), harmonic change in the
      bar-1 guess — full mix 0.66 → 0.67 (snare 0.55 → 0.61, downbeat F 0.56 → 0.63)
- [x] Decide on a model (drum separation or a transcription model in the browser) — the DSP route is at its ceiling
      (see Phase 9)

## Phase 9 — drum model in the browser (Dec 2026)

- [x] ADTOF Frame_RNN weights converted from the official checkpoint with numpy only (`scripts/models/adtof_convert.py`)
- [x] madmom-exact input features, the network in TypeScript (reference) and WebAssembly SIMD (`kernels.c`), the
      authors' peak picking; output checked against ADTOF's own transcription of a test file
- [x] Split over up to four Workers with 4 s overlap; DSP detector kept as the offline fallback, with a note
- [x] MDB pop/rock full mix 0.67 → 0.93, downbeat F 0.63 → 0.86; 120 s in 2.7 s instead of 7.4 s (2 cores)
- [ ] Play the original audio in sync with the draft (slow down, loop) — later
- [ ] Optional: tom pitch and crash/ride from the model itself (needs a model with more classes)
