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
component docs, the reference bundle with the Piper voice clips) is committed as project documentation.
_Alternative:_ committing a copy of the demo with the samples stripped — possible later with a small script.

## Licences

**Drum samples live in `sounds-private/` (git-ignored) and are loaded when present.** `npm run sounds` extracts the 12
SampleFocus one-shots from the demo into that folder. A small Vite plugin (`vite.config.ts`) serves the folder under
`/tap-tap/sounds/drums/` in dev and copies it into `dist/` on a local build. The app fetches
`sounds/drums/manifest.json` at start-up; when it is missing (the public GitHub Actions build) every piece keeps its
synthesised Web Audio voice. The audio code is unchanged otherwise (`setDrumSamples`, `SAMPLE_MIX`, hi-hat choke).
_Alternatives:_ a private npm package or a separate asset host for the samples; committing them to a private repo.
Either can be plugged in by pointing `loadPrivateSamples` at another URL.

**Counting voice (Piper TTS "Lessac", Blizzard 2013 dataset)** is shipped under `public/sounds/voice/` and credited in
the README with the note that the dataset licence must be checked before commercial use.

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

- **Language is not persisted**: the first visit follows the browser, the EN/VI switch changes it for the session.
  The hand-off only promises to remember the theme and the keycap switch.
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

## Code structure

- `src/audio/` splits the bundle's audio into context + warm-up, clock, click sets, voice counts (URL-loaded with
  onset compensation) and drum voices/samples. Modules register their warm-up work with `onAudioWarm` so the first tap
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
  and stalls, voice onset, components).
- e2e: 6 Playwright flows (metronome play/stop + tempo keys + settings keys, hidden-tab timing, create/edit/record/play
  a sheet + undo + autosave across reload, export → import round trip, theme + language switch + persistence, footer).
- Differences that could not be matched: none known beyond the intended ones above. Not re-checked by hand on real
  tablets (pointer: coarse paths are ported as-is).

## Open points for later

- Decide where the drum samples should live for the public site (see Licences); until then the public build is synth-only.
- Switch the Pages workflow trigger to `push` on `main` once the first manual deploy is confirmed (`PUBLISH.md`).
- Persisting the language choice would be a one-line change in `src/app/prefs.ts` if wanted.
