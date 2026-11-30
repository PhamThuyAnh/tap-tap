---
name: verify
description: How to build, launch and drive tap&tap to verify a change at runtime (Vite dev server + headless Chromium via Playwright). Use when verifying a diff in this repo.
---

# Verifying tap&tap at runtime

## Launch

```bash
npm run dev                # http://localhost:5173/tap-tap/  (background; HMR, so no restart after edits)
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:5173/tap-tap/   # 200 when up
```

A production build is served with `npm run build && npm run preview` (port 4180 in this repo's config).

## Drive (headless Chromium)

Playwright is a dev dependency; `@playwright/test` resolves only from inside the project, so put ad-hoc scripts under
`e2e/.screenshots/` (git-ignored) and run them with `node e2e/.screenshots/<name>.mjs`. Launch Chromium with
`--autoplay-policy=no-user-gesture-required` when sound matters.

Selectors that matter:

- Pages: `[data-page="sheets"]`, `[data-page="metronome"]`; a sheet card: `.tt-scard__link >> nth=N` (four default
  sheets: 0 = 16 bars, 1 = 28 bars, 2 and 3 = 2 bars).
- Metronome: `.tt-metro`, play `.tt-play`, BPM button `.tt-metro__bpmbtn` (becomes an input), sound labels by text
  (`Click`, `Woodblock`, `Voice` / `Giọng đếm`), keys Space, ← →, Q W E R, A S D F, T.
- Editor: `.tt-editor`, staff `.tt-editor__staff`, reading mode toggle `getByText('Reading mode')`, reading container
  `.tt-editor__read`, each staff line `.tt-staff__svg`, playhead `.st-now`, pads `.tt-pad`, kit `.tt-kit`.
- The scrolling page container is `#tt-page-sheets` (not the window).

Audio cannot be heard headless: wrap `AudioBufferSourceNode.prototype.start` / `OscillatorNode.prototype.start` in an
`addInitScript` to log what is scheduled and how far ahead (`when - ctx.currentTime`). `scripts/audio-lead.mjs` does
this with stress modes (`mouse,resize,tabs`).

Screenshots of app vs reference demo: `node scripts/shots.mjs` (needs the dev server; env `APP_URL`, `ONLY`, `PAGES`).

## Gotchas

- Bash commands over ~8 KB are truncated on this Windows shell: write long scripts to a file first.
- Theme/keycap prefs live in localStorage `taptap.prefs.v1`; sheets in IndexedDB `taptap` — a fresh context starts
  with the four default sheets.
- Reading mode uses the bars-per-line chosen in editing mode (or the last Auto result), so set it before toggling.
