# Build tap&tap from the design hand-off (autonomously, publish later)

You are working in the current folder, which is my local clone target for **https://github.com/PhamThuyAnh/tap-tap** (repo already created on GitHub, I am already authenticated with git). Talk to me in **Vietnamese**; write code, commits and docs in English.

**Work fully autonomously from start to finish. Do not stop to ask me anything or wait for confirmation.** When something is unclear, choose the option closest to the design hand-off, record it in `DECISIONS.md` (what, why, alternatives) and keep going. The only thing you must NOT do yet is publish (see section 5).

## 1. What to read first (source of truth)

The design lives in `./design-handoff/` (unzipped next to this file):

- `design-system/README.md` — every visual and behaviour rule (themes, type, spacing, motion, audio, keyboard, data). Read it fully before coding.
- `design-system/tokens.json` and `design-system/design-system.json` — design tokens and the component list.
- `design-system/components/<Name>/README.md` — per-component behaviour; `components/index.d.ts` — props.
- `design-system/components/bundle.js` + `bundle.css` — the **working reference implementation** (React 18, plain JS, exposes `window.TapTap`). Treat it as the spec in code form: port it, do not redesign it.
- `reference/taptap-demo.html` — the full working app built from that bundle: page wiring, the 7 sample sheets, recorded drum samples (`setDrumSamples` data URIs), localStorage keys. Open it in a browser and compare against it constantly.

These local files are everything you need; do not try to open any claude.ai links.

## 2. What to build

A production version of the demo: same look, same behaviour, same texts (EN + VI, music terms stay English), all six themes, metronome + sheets (library, editor with staff / drum kit / pads, recording, playback, print, export/import `.taptap.json`).

Stack:
- Vite + React 18 + **TypeScript strict**; ESLint + Prettier.
- Port component by component into `src/components/<Name>/` (TSX), keeping the class names and the CSS from `bundle.css` so visuals match 1:1. Generate CSS variables from `tokens.json`.
- Split non-UI code out of the bundle: `src/audio/` (audio clock with look-ahead scheduling, click sets, drum voices + samples, voice counts and their onset compensation), `src/data/` (sheets, presets, import/export, schema), `src/i18n/` (EN/VI strings), `src/hooks/`.
- Storage: **IndexedDB via Dexie** instead of the demo's localStorage, with a `schemaVersion` and a migration function (plus a unit test for it). On first run, seed the sample sheets once, never overwriting user sheets (same rule as the demo).
- Fonts: self-host with `@fontsource` — Bricolage Grotesque, Lexend, Nunito Sans, JetBrains Mono, Noto Music. Do **not** ship Lufga or Avenir (licensed); keep them only as the first names in the font stacks.
- Audio files: move every base64 data URI out of the code into real files under `public/sounds/` (drum samples from the demo, the spoken counts `VOICE_COUNTS` from the bundle) and load them by URL.
- Tests: Vitest + Testing Library for logic and components; Playwright e2e for the main flows (metronome play/stop and tempo keys, create/edit/play a sheet, export → import round trip, theme + language switch).

## 3. Changes from the design

- **Remove LinkedIn everywhere** (footer link, README, meta tags). The footer keeps: "© 2026 Made by Asher Phạm", the storage note, the version, a **GitHub** link to https://github.com/PhamThuyAnh/tap-tap and a **Report a bug** link to https://github.com/PhamThuyAnh/tap-tap/issues.
- Replace any placeholder `github.com/` link with the repo URL above.

## 4. Licences — decide safely, don't ask

- **Drum samples** (SampleFocus, standard licence): they may be used inside the app but must not be offered as downloadable files, and a public repo would make them downloadable. So: extract them to `sounds-private/` (listed in `.gitignore`, never committed); the app loads them when present (local dev) and falls back to the built-in synth drum voices when they are missing (the public build). Explain this in `DECISIONS.md` so I can change it later.
- **Counting voice** (Piper TTS, "Lessac" voice from the Blizzard 2013 dataset): credit it in the README with a note that its dataset licence must be checked before any commercial use.

## 5. Prepare publishing, but do not publish yet

- **Do not push to GitHub, do not enable GitHub Pages, do not deploy.** Commit locally only.
- Prepare everything so publishing later is one step: a GitHub Actions workflow for **GitHub Pages** (install → lint → typecheck → unit tests → build → upload Pages artifact → deploy), triggered **only manually** (`workflow_dispatch`) for now; Vite `base: '/tap-tap/'`; `npm run build && npm run preview` must work locally under `/tap-tap/`.
- Write `PUBLISH.md` with the exact steps I will run later: push to `main`, enable Pages (`gh api -X POST repos/PhamThuyAnh/tap-tap/pages -f build_type=workflow`, or Settings → Pages → Source: GitHub Actions), switch the workflow trigger to `push` on `main`, run it, and the expected URL https://phamthuyanh.github.io/tap-tap/.
- README: what the app is, live link, features, keyboard shortcuts, local dev commands, data stays in the browser (no sign-in), credits and licence notes.

## 6. How to work

1. Check `git status` / `git remote -v`; if there is no `origin`, add `https://github.com/PhamThuyAnh/tap-tap.git` (adding the remote is fine — just don't push). Default branch `main`.
2. Write your plan (phases + files) to `PLAN.md` and start immediately — no waiting.
3. Work phase by phase with small Conventional Commit messages (local commits only). Keep `PLAN.md` ticked as you go.
4. After each phase, run lint, typecheck and tests, and compare the app with `reference/taptap-demo.html` at 1440×900 and 1280×720 in the light and one dark theme (use Playwright screenshots); fix differences, and list the ones you could not match in `DECISIONS.md`.
5. If a step fails, fix it and continue; don't stop for help. Never delete or overwrite files outside this project, never force-push, never rewrite history.
6. At the end, give me a short summary in Vietnamese: what was built, how to run it locally, test results, open decisions, and that it is ready to publish via `PUBLISH.md`.

Done means: running locally (`npm run dev` and the `/tap-tap/` preview build) the app matches the demo, all keyboard shortcuts work, sample sheets play with correct timing (also in a background tab), lint/typecheck/tests all pass, no console errors, LinkedIn appears nowhere — and nothing has been pushed or deployed.
