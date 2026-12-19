import { brief, byDay, parseLog } from './changelog';

let n = 0;
/* one git log record; the hash is the record's number ("1" is the first commit); `trailer` is what git prints for
   the Changelog trailer (its value and a newline, or nothing) */
const rec = (parents: string, date: string, subject: string, trailer = ''): string =>
  [String(++n), parents, date, subject, trailer ? trailer + '\n' : ''].join('\x1f') + '\x1e';

describe('changelog from git log', () => {
  const raw =
    rec('', '2026-11-28', 'feat: first version') +
    '\n' +
    rec('a1', '2026-11-29', 'docs: readme') +
    '\n' +
    rec('b2', '2026-11-29', 'fix(keys): ↑ ↓ always change the tempo') +
    '\n' +
    rec('c3 d4', '2026-11-30', 'Merge pull request #1 from someone/branch') +
    '\n' +
    rec('e5', '2026-11-30', 'Import audio: a drum model in the browser') +
    '\n' +
    rec('f6', '2026-11-30', 'chore(deps)!: bump') +
    '\n' +
    rec('g7', '2026-11-30', 'feat(metronome)!: drop the old sound');

  it('keeps what people use, newest first, each with its day, its version and the commit as its id', () => {
    expect(parseLog(raw, '0.1.0')).toEqual([
      { id: '7', v: 'v0.1.7', date: '2026-11-30', title: 'Drop the old sound' },
      { id: '5', v: 'v0.1.5', date: '2026-11-30', title: 'Import audio: a drum model in the browser' },
      { id: '3', v: 'v0.1.3', date: '2026-11-29', title: '↑ ↓ always change the tempo' },
      { id: '1', v: 'v0.1.1', date: '2026-11-28', title: 'First version' },
    ]);
  });

  it('numbers every commit, hidden ones too, under the major.minor package.json held at that commit', () => {
    expect(parseLog(raw, '0.2.0', { '1': '0.1.0', '5': '0.2.0' }).map((e) => e.v)).toEqual([
      'v0.2.7',
      'v0.2.5',
      'v0.1.3',
      'v0.1.1',
    ]);
  });

  it('makes each update one short line', () => {
    expect(
      brief(
        'Import audio: ADTOF drum model in the browser (WebAssembly SIMD, parallel Workers), DSP as offline fallback',
      ),
    ).toBe('Import audio: ADTOF drum model in the browser, DSP as offline fallback');
    expect(
      brief('fix: Enter confirms a dialog; library view and language remembered; no 404 on the public build'),
    ).toBe('Enter confirms a dialog');
    expect(brief('feat(metronome): spoken count rebuilt with Piper "Kristin"')).toBe(
      'Spoken count rebuilt with Piper "Kristin"',
    );
  });

  it('leaves out the engineering notes and small tweaks already committed', () => {
    const raw =
      'h1\x1fa\x1f2026-12-19\x1fImport audio: measure on MDB Drums and tune the detector for real recordings\x1f\x1e' +
      'h2\x1fb\x1f2026-12-01\x1ffix(metronome): typing a tempo moves nothing\x1f\x1e' +
      'h3\x1fc\x1f2026-12-19\x1ffeat: a real update\x1f\x1e';
    expect(parseLog(raw).map((e) => e.title)).toEqual(['A real update']);
  });

  it('obeys the Changelog trailer: "skip" hides a commit, any other text is its line', () => {
    const raw =
      rec('a', '2026-12-20', 'feat(sounds): ride bell a little louder', 'skip') +
      rec(
        'b',
        '2026-12-20',
        'feat(import): resample on the worker; cache the spectrogram',
        'Import audio twice as fast',
      ) +
      rec('c', '2026-12-20', 'fix(editor): a stray pixel', 'Skip') +
      rec('d', '2026-12-20', 'feat: shown as usual');
    expect(parseLog(raw).map((e) => e.title)).toEqual(['Shown as usual', 'Import audio twice as fast']);
  });

  it('names the first version', () => {
    const raw = rec('', '2026-11-28', 'feat: port every component to TSX and wire the app');
    expect(parseLog(raw).map((e) => e.title)).toEqual(['First version: metronome and drum sheets']);
  });

  it('shows a feature built over several commits as the one line of the commit that completed it', () => {
    const raw =
      rec('', '2026-12-19', 'Import audio: transcribe a recording into a draft sheet (DSP in a Web Worker)') +
      rec('a', '2026-12-19', 'feat(audio): Import audio is its own tab beside Metronome and Sheets') +
      rec('b', '2026-12-19', 'feat(import): write only what two hands can play', 'skip') +
      rec(
        'c',
        '2026-12-19',
        'feat(import): whole songs, up to ten minutes and 256 bars',
        'Import audio: a recording becomes a draft sheet to edit',
      );
    expect(parseLog(raw).map((e) => e.title)).toEqual(['Import audio: a recording becomes a draft sheet to edit']);
  });

  it('is empty without git output', () => {
    expect(parseLog('')).toEqual([]);
  });

  it('groups by day', () => {
    const days = byDay(parseLog(raw));
    expect(days.map((d) => [d.date, d.items.length])).toEqual([
      ['2026-11-30', 2],
      ['2026-11-29', 1],
      ['2026-11-28', 1],
    ]);
  });

  it('gathers a day whose entries a rebase left apart, newest day first', () => {
    const raw =
      rec('', '2026-12-19', 'feat: one') +
      rec('a', '2026-12-20', 'feat: two') +
      rec('b', '2026-12-19', 'feat: three') +
      rec('c', '2026-12-18', 'feat: four');
    const days = byDay(parseLog(raw));
    expect(days.map((d) => [d.date, d.items.map((e) => e.title)])).toEqual([
      ['2026-12-20', ['Two']],
      ['2026-12-19', ['Three', 'One']],
      ['2026-12-18', ['Four']],
    ]);
  });
});
