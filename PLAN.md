# tap&tap — build plan

Port of the design hand-off (`tap-tap-design-handoff/design-handoff/`) into a production Vite + React 18 + TypeScript app.
The reference bundle (`design-system/components/bundle.js` + `bundle.css`) is the spec in code form: ported component by
component, class names and CSS kept 1:1. Ticked as phases land; each phase ends with lint + typecheck + tests green.

## Phase 0 — scaffold
- [x] Default branch `main`, `origin` = https://github.com/PhamThuyAnh/tap-tap.git (never pushed from here)
- [x] Vite 7 + React 18 + TypeScript strict, ESLint (flat) + Prettier, Vitest + Testing Library, Playwright
- [x] `vite.config.ts`: `base: '/tap-tap/'`, build-time version/date, private-samples plugin
- [x] `scripts/gen-tokens.mjs` → `src/styles/tokens.css` (byte-for-byte the demo's theme CSS)
- [x] `scripts/extract-sounds.mjs` → `public/sounds/voice/*.mp3` (shipped) and `sounds-private/*.mp3` (git-ignored)
- [x] `PLAN.md`, `.gitignore` (samples and the reference demo stay private)

## Phase 1 — foundations (non-UI code out of the bundle)
- [ ] `src/lib/` — cx, DOM helpers (isTyping, portal, platform keys), tooltips (`installTips`)
- [ ] `src/hooks/` — useControlled, usePlaybackClaim, useTempoPress
- [ ] `src/audio/` — context + warm-up, look-ahead clock, click sets/tone, voice counts (URL-loaded, onset compensation),
      drum voices + samples (manifest-loaded, synth fallback), drum listener
- [ ] `src/data/` — types, lanes/kit/articulations, meter grid, resolvePattern, sheet file (export/import), presets (7 sample sheets),
      Dexie DB with `schemaVersion` + `migrate()` + first-run seeding
- [ ] `src/i18n/` — EN + VI strings (music terms stay English)
- [ ] Unit tests: migrate, sheet file round trip, resolvePattern/countLabel/meterGrid, clock scheduling, voice lead

## Phase 2 — components (`src/components/<Name>/`)
- [ ] Primitives: Icon, Wordmark, Button, IconButton, SegmentedControl, Switch, Badge, TextField, Dialog, Toast, KeyHint, ShortcutBar
- [ ] Shell: NavBar (+LookMenu), Backdrop + CursorTrail (hidden score), PageHeader, AppFooter, Tour, AppShell
- [ ] Metronome: PlayButton, BeatIndicator, MetronomeArt, Metronome
- [ ] Sheets: SheetCard (+MiniPattern), SheetLibrary (+morph animation)
- [ ] Editor: DrumPadGrid, NoteMenu, DrumStaff, DrumKit, SheetEditor
- [ ] Component tests: Button, SegmentedControl, Dialog, Metronome shortcuts, DrumPadGrid editing

## Phase 3 — app
- [ ] `src/app/` — App (page wiring as in the demo), prefs (theme, keycaps, editor layout), sheets store (Dexie live query),
      shortcuts dialog, footer (GitHub + Report a bug, no LinkedIn)
- [ ] Fonts self-hosted via `@fontsource` (Bricolage Grotesque, Lexend, Nunito Sans, JetBrains Mono, Noto Music); Lufga/Avenir only as names in the stacks
- [ ] Samples: load `sounds/drums/manifest.json` when present, else synth

## Phase 4 — verification
- [ ] `npm run lint`, `npm run typecheck`, `npm test` green
- [ ] Playwright e2e: metronome play/stop + tempo keys · create/edit/play a sheet · export → import round trip · theme + language switch
- [ ] Visual comparison against `reference/taptap-demo.html` at 1440×900 and 1280×720, light + Espresso; differences fixed or listed in `DECISIONS.md`
- [ ] `npm run build && npm run preview` serves under `/tap-tap/`; no console errors; LinkedIn appears nowhere

## Phase 5 — publishing prep (nothing pushed or deployed)
- [ ] `.github/workflows/pages.yml` — install → lint → typecheck → unit tests → build → upload Pages artifact → deploy; `workflow_dispatch` only
- [ ] `PUBLISH.md`, `README.md`, `DECISIONS.md`
