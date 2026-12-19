import { type Analysis } from './analyze';
import { type DrumClass, type DrumHit } from './detect';
import { beatGrid, defaultReview, gridBpm, guessDownbeat, MAX_BARS, toSheet, type ReviewOptions } from './quantize';

/* 120 BPM: a beat every 0.5 s from t = 1, a 1/16 every 0.125 s */
const beats = Array.from({ length: 16 }, (_, i) => 1 + i * 0.5);
const step = (s: number): number => 1 + s * 0.125;
const hit = (s: number, cls: DrumClass, extra: Partial<DrumHit> = {}): DrumHit => ({
  t: step(s),
  cls,
  strength: 1,
  level: 1,
  ...extra,
});
const analysis = (hits: DrumHit[], b = beats): Analysis => ({
  duration: 9,
  bpm: 120,
  candidates: [120],
  beats: b,
  hits: hits.sort((x, y) => x.t - y.t),
});
const rock = (): DrumHit[] => [
  hit(0, 'kick'),
  hit(8, 'kick'),
  hit(4, 'snare'),
  hit(12, 'snare'),
  ...[0, 2, 4, 6, 8, 10, 12, 14].map((s) => hit(s, 'hihat', { strength: 0.6, level: 0.6 })),
  hit(16, 'kick'),
  hit(24, 'kick'),
  hit(20, 'snare'),
  hit(28, 'snare'),
];
const review = (o: Partial<ReviewOptions> = {}): ReviewOptions => ({ ...defaultReview(), ...o });

describe('toSheet', () => {
  it('writes each hit on its 1/16 step from bar 1', () => {
    const { doc } = toSheet(analysis(rock()), review(), 'Groove');
    expect(doc.title).toBe('Groove');
    expect(doc.bpm).toBe(120);
    expect(doc.meter).toBe('4/4');
    expect(doc.bars).toBe(2);
    expect(doc.pattern.kick).toEqual([0, 8, 16, 24]);
    expect(doc.pattern.snare).toEqual([4, 12, 20, 28]);
    expect(doc.pattern.hihat).toEqual([0, 2, 4, 6, 8, 10, 12, 14]);
  });
  it('snaps a hit that is a little early or late to the nearest step', () => {
    const { doc } = toSheet(
      analysis([hit(0, 'kick'), { ...hit(5, 'snare'), t: step(5) - 0.05 }, { ...hit(9, 'snare'), t: step(9) + 0.05 }]),
      review(),
      'x',
    );
    expect(doc.pattern.snare).toEqual([5, 9]);
  });
  it('keeps the louder of two hits on the same lane and step', () => {
    const { doc } = toSheet(
      analysis([
        hit(0, 'kick'),
        hit(4, 'snare', { level: 0.5 }),
        { ...hit(4, 'snare', { level: 1.2 }), t: step(4) + 0.02 },
      ]),
      review(),
      'x',
    );
    expect(doc.pattern.snare).toEqual([4]);
  });
  it('writes one of hi-hat, ride and crash on a step, the crash before a louder hi-hat or ride', () => {
    const { doc, counts } = toSheet(
      analysis([
        ...rock(),
        hit(0, 'crash', { strength: 0.9 }),
        hit(0, 'ride', { strength: 1.2 }),
        hit(8, 'ride', { strength: 1.2 }),
        hit(8, 'hihat', { strength: 0.8 }),
      ]),
      review(),
      'x',
    );
    expect(doc.pattern.crash).toEqual([0]);
    expect(doc.pattern.ride).toEqual([8]);
    expect(doc.pattern.hihat).not.toContain(0);
    expect(doc.pattern.hihat).not.toContain(8);
    expect(counts.hihat).toBe(6);
  });
  it('writes at most two hand-struck notes on a step, the strongest, and the kick besides', () => {
    const { doc } = toSheet(
      analysis([...rock(), hit(4, 'crash', { strength: 1.5 }), hit(4, 'tom1', { strength: 0.9 })]),
      review(),
      'x',
    );
    /* step 4: kick? no — snare (1), crash (1.5), tom1 (0.9), hi-hat (0.6): snare and crash stay */
    expect(doc.pattern.crash).toEqual([4]);
    expect(doc.pattern.snare).toContain(4);
    expect(doc.pattern.tom1 ?? []).not.toContain(4);
    expect(doc.pattern.hihat).not.toContain(4);
    /* step 0: kick and hi-hat, nothing dropped */
    expect(doc.pattern.kick).toContain(0);
    expect(doc.pattern.hihat).toContain(0);
  });
  it('leaves out hits under the sensitivity and lanes that are switched off', () => {
    const hits = [...rock(), hit(6, 'snare', { strength: 0.05 })];
    expect(toSheet(analysis(hits), review({ sensitivity: 0.1 }), 'x').doc.pattern.snare).not.toContain(6);
    expect(toSheet(analysis(hits), review({ sensitivity: 0.03 }), 'x').doc.pattern.snare).toContain(6);
    const off = toSheet(analysis(hits), review({ lanes: { ...defaultReview().lanes, hihat: false } }), 'x');
    expect(off.doc.pattern.hihat).toBeUndefined();
    expect(off.found.hihat).toBe(8);
    expect(off.counts.hihat).toBeUndefined();
  });
  it('asks toms and cymbals for a clearer hit than kick, snare and hi-hat', () => {
    const hits = [hit(0, 'kick'), hit(2, 'floor', { strength: 0.2 }), hit(4, 'floor', { strength: 0.9 })];
    expect(toSheet(analysis(hits), review({ sensitivity: 0.1 }), 'x').doc.pattern.floor).toEqual([4]);
  });
  it('marks open hi-hats, accents and ghost notes', () => {
    const hits = [
      hit(0, 'kick'),
      ...[0, 2, 4, 6, 8, 10].map((s) => hit(s, 'hihat', { open: s === 6 })),
      ...[2, 4, 6, 8, 10, 12].map((s) => hit(s + 16, 'snare', { level: s === 4 ? 2 : s === 10 ? 0.3 : 1 })),
    ];
    const { doc } = toSheet(analysis(hits), review(), 'x');
    expect(doc.marks['hihat:6']).toBe('open');
    expect(doc.marks['snare:20']).toBe('accent');
    expect(doc.marks['snare:26']).toBe('ghost');
    expect(Object.keys(doc.marks)).toHaveLength(3);
  });
  it('puts bar 1 on the downbeat and moves it with the shift', () => {
    /* a pickup snare on beat 4, then the groove from t = 1.5 (beat index 1) */
    const hits = rock().map((h) => ({ ...h, t: h.t + 0.5 }));
    const a = analysis([hit(-2, 'snare', { strength: 0.3 }), ...hits]);
    const r = toSheet(a, review(), 'x');
    expect(r.start).toBeCloseTo(1.5, 5);
    expect(r.doc.pattern.kick).toEqual([0, 8, 16, 24]);
    const moved = toSheet(a, review({ shift: 1 }), 'x');
    /* bar 1 moves one beat later, so the groove now starts on the last beat of the bar before */
    expect(moved.start).toBeCloseTo(0, 5);
    expect(moved.doc.pattern.kick![0]).toBe(12);
  });
  it('doubles and halves the tracked beat', () => {
    const a = analysis(rock());
    expect(toSheet(a, review({ factor: 2 }), 'x').doc.bpm).toBe(240);
    expect(toSheet(a, review({ factor: 2 }), 'x').doc.pattern.snare).toEqual([8, 24, 40, 56]);
    expect(toSheet(a, review({ factor: 0.5 }), 'x').doc.bpm).toBe(60);
    expect(toSheet(a, review({ factor: 0.5 }), 'x').doc.pattern.snare).toEqual([2, 6, 10, 14]);
  });
  it('uses a typed tempo as a straight grid', () => {
    const r = toSheet(analysis(rock()), review({ bpm: 120 }), 'x');
    expect(r.doc.bpm).toBe(120);
    expect(r.doc.pattern.kick).toEqual([0, 8, 16, 24]);
  });
  it('writes 3/4 bars', () => {
    const { doc } = toSheet(analysis(rock()), review({ meter: '3/4' }), 'x');
    expect(doc.meter).toBe('3/4');
    expect(doc.bars).toBe(3);
  });
  it('stops at the bar limit', () => {
    const long = Array.from({ length: (MAX_BARS + 10) * 4 }, (_, i) => 1 + i * 0.5);
    const hits = long.map((t) => ({ t, cls: 'kick' as const, strength: 1, level: 1 }));
    const { doc } = toSheet({ ...analysis(hits, long), duration: long.length * 0.5 + 2 }, review(), 'x');
    expect(doc.bars).toBe(MAX_BARS);
    expect(Math.max(...doc.pattern.kick!)).toBeLessThan(MAX_BARS * 16);
  });
  it('gives a one-bar empty sheet when nothing was found', () => {
    const { doc } = toSheet(analysis([]), review(), 'x');
    expect(doc.bars).toBe(1);
    expect(doc.pattern).toEqual({});
  });
});

describe('grid helpers', () => {
  it('extends the tracked beats to the end of the audio', () => {
    const g = beatGrid(analysis([], beats.slice(0, 4)), { factor: 1 });
    expect(g[g.length - 1]!).toBeGreaterThanOrEqual(9);
    expect(gridBpm(g)).toBeCloseTo(120, 5);
  });
  it('guesses the downbeat from kicks, crashes and snares', () => {
    const hits = [1, 3].flatMap((bar) => [
      { t: beats[(bar - 1) * 4 + 1]!, cls: 'kick' as const, strength: 1, level: 1 },
      { t: beats[(bar - 1) * 4 + 2]!, cls: 'snare' as const, strength: 1, level: 1 },
      { t: beats[(bar - 1) * 4 + 3]!, cls: 'kick' as const, strength: 1, level: 1 },
      { t: beats[(bar - 1) * 4 + 4]!, cls: 'snare' as const, strength: 1, level: 1 },
    ]);
    expect(guessDownbeat(hits, beats, 4)).toBe(1);
  });
});

describe('scoreOnsets', () => {
  it('matches each reference onset once, within the window, per class', async () => {
    const { scoreOnsets } = await import('./evaluate');
    const ref = [
      { t: 1, cls: 'KD' },
      { t: 2, cls: 'KD' },
      { t: 2, cls: 'SD' },
    ];
    const est = [
      { t: 1.03, cls: 'KD' },
      { t: 1.04, cls: 'KD' },
      { t: 2.2, cls: 'KD' },
      { t: 2.01, cls: 'SD' },
      { t: 3, cls: 'HH' },
    ];
    const s = scoreOnsets(ref, est, 0.05, [{ t: 3.01, cls: 'HH' }]);
    expect(s.classes.KD).toMatchObject({ tp: 1, fp: 2, fn: 1 });
    expect(s.classes.SD).toMatchObject({ tp: 1, fp: 0, fn: 0, f: 1 });
    expect(s.classes.HH).toMatchObject({ tp: 0, fp: 0, fn: 0 });
    expect(s.all).toMatchObject({ tp: 2, fp: 2, fn: 1 });
  });
});
