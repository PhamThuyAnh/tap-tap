# Publishing tap&tap to GitHub Pages

Published on 1 Dec 2026: the repository is public and the site is live at **https://phamthuyanh.github.io/tap-tap/**
(Pages source: GitHub Actions). The steps below are what was done, kept for a redeploy or a fork. Note: GitHub Pages
on a private repository needs a paid plan; on the Free plan the repository has to be public.

## 0. Check the local state

```bash
git status                 # clean, on main
git log --oneline | head   # the local commits
npm run check              # lint + typecheck + unit tests
npm run build && npm run preview   # serves dist/ under http://localhost:4173/tap-tap/
```

## 1. Push `main`

```bash
git push -u origin main
```

## 2. Enable GitHub Pages with the "GitHub Actions" source

Either with the GitHub CLI:

```bash
gh api -X POST repos/PhamThuyAnh/tap-tap/pages -f build_type=workflow
```

or in the browser: repository **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## 3. Run the workflow once by hand

The workflow `.github/workflows/pages.yml` is `workflow_dispatch` only, so the first deploy is manual:

```bash
gh workflow run "Deploy to GitHub Pages" --ref main
gh run watch
```

or **Actions → Deploy to GitHub Pages → Run workflow** (branch `main`).

It installs, lints, typechecks, runs the unit tests, builds with `base: '/tap-tap/'`, uploads `dist/` as the Pages
artifact and deploys it.

## 4. Switch the trigger to every push on `main` (optional)

Replace the `on:` block at the top of `.github/workflows/pages.yml` with:

```yaml
on:
  push:
    branches: [main]
  workflow_dispatch:
```

Commit and push; from then on every push to `main` deploys.

## 5. Expected result

- URL: https://phamthuyanh.github.io/tap-tap/
- The public build has **no recorded drum samples** (they are licensed for in-app use and stay out of the repo, see
  `DECISIONS.md`); the kit plays its synthesised voices. The spoken counts (Piper TTS) are included.
- The GitHub and Report a bug links in the footer point at this repository.

## Notes

- **Version and update history are automatic.** The footer shows `v<major>.<minor>.<commits>`: `package.json` keeps
  major.minor, the patch number is the number of commits on the built `HEAD` (`src/lib/appVersion.ts`). Hovering it
  shows the latest updates; "View full update history" lists them all. Both come from `git log` at build time: the
  subjects of the commits people would notice, shortened to one line (`src/lib/changelog.ts`; `docs`, `chore`,
  `test`, `ci`, `build`, `refactor` and `style` commits are left out). So write commit subjects for people, and the
  workflow checks out the whole history (`fetch-depth: 0`); a shallow clone falls back to `package.json`'s version
  and an empty history. The dev server adds `-dev` to the number.

- `vite.config.ts` sets `base: '/tap-tap/'`; the Pages site is served from that path. If the repository is ever
  renamed, change `base` and the URLs in `package.json`, `README.md` and `src/app/App.tsx` (`GITHUB_REPO`).
- The e2e suite (`npm run e2e`) is not part of the Pages workflow (it needs a browser download); run it locally
  before publishing.
- `npm run sounds` re-extracts the drum samples from the design hand-off into `public/sounds/drums/` (committed, so
  the public site plays the same kit as the web demo).
