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
