/* The update history behind the footer's version, made at build time from git (vite.config.ts, `virtual:changelog`):
   one entry per commit that changes what people use and is worth a line. Left out, though they still count towards
   the version numbers: commits only for developers (docs, chore, tests, CI, build, refactoring, code style), merges,
   commits with a `Changelog: skip` trailer (small tweaks, the steps of a feature before it is published), and the
   past commits in MINOR below. A `Changelog: <text>` trailer gives the entry's line instead of the subject (a
   feature built over several commits has its one line on the commit that completed it). An entry carries the
   first version that has it, so the footer's version tells which entries a build holds; it may run ahead of the
   newest entry by the commits not worth a line. */

import { appVersion } from './appVersion';

export interface ChangeEntry {
  /** the commit's hash (a key, not shown) */
  id: string;
  /** the first version that has the change, e.g. "v0.2.35" (see parseLog) */
  v: string;
  /** YYYY-MM-DD */
  date: string;
  /** the commit's subject, brief (see `brief`) */
  title: string;
}

/** Hash, parents, author date (the day the change was made; a rebase keeps it, unlike the committer date), subject,
    `Changelog:` trailer values; fields and records split by 0x1f / 0x1e. */
export const LOG_FORMAT = '%H%x1f%P%x1f%as%x1f%s%x1f%(trailers:key=Changelog,valueonly)%x1e';
const HIDDEN = /^(docs|chore|ci|build|test|tests|refactor|style)(\(.*?\))?!?:/i;
const PREFIX = /^[a-z]+(\(.*?\))?!?:\s*/i;
/* Commits already on GitHub before the `Changelog:` trailer that are not worth a line: engineering notes, small
   tweaks, and the steps of a feature that people first meet finished (the owner: "a new feature is one line; the
   history sums up what is finished and deployed, not each fix on the way"). Matched on the subject as committed;
   rewording them would mean a force push. Commits made since carry the trailer instead. */
const MINOR = new Set([
  'Import audio: measure on MDB Drums and tune the detector for real recordings',
  'Import audio: noise-spread check, repetition prior, harmonic downbeat cue; dev/held-out evaluation',
  'feat: foundations — audio engine, data layer, i18n and unit tests',
  /* Import audio, built over several commits and published as one feature (its line is on the commit that
     completed it, through its trailer) */
  'Import audio: transcribe a recording into a draft sheet (DSP in a Web Worker)',
  'Import audio: ADTOF drum model in the browser (WebAssembly SIMD, parallel Workers), DSP as offline fallback',
  'feat(audio): Import audio is its own tab beside Metronome and Sheets',
  'feat(audio): import audio faster, with the right hi-hat, cymbal and tom lanes',
  'feat(shell): no tile morph on arriving at Sheets; smaller, quicker hidden score',
  'feat(library): two-line rows in list view',
  'fix(metronome): typing a tempo moves nothing',
  'feat(editor): centre the score in reading mode',
  'fix: Enter confirms a dialog; library view and language remembered; no 404 on the public build',
  'fix(keys): ↑ ↓ always change the tempo; clicks on segments and pads do not keep focus',
]);
/* The line shown for a past commit whose subject is not the update people meet: the first version's last build
   step stands for the whole first version. */
const TITLES: Readonly<Record<string, string>> = {
  'feat: port every component to TSX and wire the app': 'First version: metronome and drum sheets',
};

/** One short line from a commit subject: no "feat(scope):" prefix, no "(…)" asides, nothing after the first ";". */
export function brief(subject: string): string {
  const t = subject
    .replace(PREFIX, '')
    .replace(/\s*\([^()]*\)/g, '')
    .split(/\s*;\s*/)[0]!
    .replace(/[\s,.:;]+$/, '')
    .trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Entries, newest first, from `git log --reverse --format=LOG_FORMAT` (oldest commit first: its number is 1).
    An entry's version is the first one that has the change: the commit's own number, every commit counted as the
    footer counts them, under the major.minor package.json held at that commit (`versions` maps the hash of each
    commit that changed package.json to the version it set; `pkg` stands before the first such commit). */
export function parseLog(raw: string, pkg = '0.0.0', versions: Readonly<Record<string, string>> = {}): ChangeEntry[] {
  const out: ChangeEntry[] = [];
  let current = pkg;
  raw
    .split('\x1e')
    .map((r) => r.replace(/^\s+/, ''))
    .filter(Boolean)
    .forEach((rec, i) => {
      const [hash = '', parents = '', date = '', subject = '', trailer = ''] = rec.split('\x1f');
      current = versions[hash] ?? current;
      const note = trailer.trim().split('\n')[0]!.trim();
      if (parents.trim().split(/\s+/).length > 1 || HIDDEN.test(subject) || MINOR.has(subject) || /^skip$/i.test(note))
        return;
      const title = TITLES[subject] ?? (note || brief(subject));
      if (title) out.push({ id: hash, v: appVersion({ pkg: current, commits: i + 1 }), date, title });
    });
  return out.reverse();
}

/** Entries grouped by day, newest day first; the order of `entries` is kept inside a day. Days are gathered, not
    cut where the date changes: a rebase can leave the author dates out of order, and a day must not show twice. */
export function byDay(entries: readonly ChangeEntry[]): { date: string; items: ChangeEntry[] }[] {
  const days = new Map<string, ChangeEntry[]>();
  for (const e of entries) {
    const items = days.get(e.date);
    if (items) items.push(e);
    else days.set(e.date, [e]);
  }
  return [...days].sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0)).map(([date, items]) => ({ date, items }));
}
