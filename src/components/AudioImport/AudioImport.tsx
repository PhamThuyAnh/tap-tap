import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { cx } from '@/lib/cx';
import { t } from '@/i18n';
import { BPM_MAX, BPM_MIN } from '@/data/lanes';
import { type Lang, type Meter, type SheetData } from '@/data/types';
import { type Analysis } from '@/transcribe/analyze';
import { canTranscribe, decodeFile, loadModel, MAX_SECTION, transcribe, type Job } from '@/transcribe/client';
import { DRUM_CLASSES, MIN_STRENGTH, type DrumClass } from '@/transcribe/detect';
import { defaultReview, IMPORT_METERS, toSheet, type ReviewOptions } from '@/transcribe/quantize';
import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';
import { PageHeader } from '../PageHeader/PageHeader';
import { IconButton } from '../IconButton/IconButton';
import { SegmentedControl } from '../SegmentedControl/SegmentedControl';
import { Switch } from '../Switch/Switch';
import { TextField } from '../TextField/TextField';

export interface AudioImportProps {
  lang?: Lang;
  /** The reviewed draft; `openAfter` when the user chose "Save & open". The page starts over afterwards. */
  onSave: (doc: SheetData, openAfter: boolean) => void;
  className?: string;
}

type Step = 'pick' | 'reading' | 'part' | 'analysing' | 'review';

/* the sensitivity slider (0 = fewest notes, 1 = most) ↔ the strength a hit needs */
const S_MAX = 0.6;
const toThreshold = (s: number): number => MIN_STRENGTH + (S_MAX - MIN_STRENGTH) * (1 - s) ** 2;
const fromThreshold = (th: number): number => 1 - Math.sqrt(Math.max(0, (th - MIN_STRENGTH) / (S_MAX - MIN_STRENGTH)));

/* drum names stay English in every language; crash and ride stand for both crashes and for ride + bell */
const LANE_NAME: Record<DrumClass, string> = {
  kick: 'Kick',
  snare: 'Snare',
  tom1: 'Tom 1',
  tom2: 'Tom 2',
  floor: 'Floor tom',
  hihat: 'Hi-hat',
  crash: 'Crash',
  ride: 'Ride',
};

const num = (s: string): number => (s.trim() === '' ? NaN : Number(s.replace(',', '.')));
const fmtTime = (sec: number): string => {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return m + ':' + (r < 10 ? '0' : '') + r.toFixed(2);
};

/** The "Import audio" page: pick a file, choose the part, analyse it in Workers, review the draft, save it to Sheets. */
export function AudioImport({ lang = 'en', onSave, className }: AudioImportProps) {
  const c = t(lang).audio;
  const [step, setStep] = useState<Step>('pick');
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [buf, setBuf] = useState<AudioBuffer | null>(null);
  const [from, setFrom] = useState('0');
  const [to, setTo] = useState('');
  const [meter, setMeter] = useState<Meter>('4/4');
  const [progress, setProgress] = useState<{ p: number; stage: string }>({ p: 0, stage: 'download' });
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [review, setReview] = useState<ReviewOptions>(defaultReview);
  const [bpmText, setBpmText] = useState('');
  const [offset, setOffset] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const job = useRef<Job | null>(null);
  const supported = useMemo(() => canTranscribe(), []);

  /* starting over (after a save, or "Choose another file") drops everything: the audio is never kept */
  function reset(): void {
    job.current?.cancel();
    job.current = null;
    setStep('pick');
    setError(null);
    setBuf(null);
    setAnalysis(null);
    setName('');
  }
  useEffect(() => () => job.current?.cancel(), []);

  function onFile(e: ChangeEvent<HTMLInputElement>): void {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setError(null);
    setStep('reading');
    setName(f.name.replace(/\.[^.]+$/, '') || f.name);
    /* the drum model (1.8 MB) starts downloading now, while the file is decoded and the part chosen */
    loadModel().catch(() => undefined);
    decodeFile(f).then(
      (b) => {
        setBuf(b);
        setFrom('0');
        setTo(String(Math.round(Math.min(b.duration, MAX_SECTION) * 10) / 10));
        setStep('part');
      },
      () => {
        setError(c.badFile);
        setStep('pick');
      },
    );
  }

  const f0 = num(from);
  const f1 = num(to);
  const dur = buf ? buf.duration : 0;
  const partError =
    !buf || !isFinite(f0) || !isFinite(f1) || f0 < 0 || f1 <= f0
      ? c.badRange
      : f1 - f0 > MAX_SECTION + 1e-6
        ? c.tooLong.replace('{n}', String(MAX_SECTION / 60))
        : null;

  async function analyse(): Promise<void> {
    if (!buf || partError) return;
    setError(null);
    setProgress({ p: 0, stage: 'download' });
    setStep('analysing');
    try {
      const start = Math.max(0, f0);
      const j = transcribe(buf, start, Math.min(f1, dur), (p, stage) => setProgress({ p, stage }));
      job.current = j;
      const a = await j.promise;
      job.current = null;
      if (!a.hits.length || !a.beats.length) {
        setError(c.noBeat);
        setStep('part');
        return;
      }
      setOffset(start);
      setAnalysis(a);
      setReview({ ...defaultReview(), meter });
      setBpmText('');
      setStep('review');
    } catch (err) {
      job.current = null;
      if (err instanceof Error && err.message === 'cancelled') return;
      setError(c.failed);
      setStep('part');
    }
  }

  const title = name + ' ' + c.draft;
  const result = useMemo(() => (analysis ? toSheet(analysis, review, title) : null), [analysis, review, title]);
  const notes = result ? Object.values(result.doc.pattern).reduce((s, x) => s + x.length, 0) : 0;
  const setR = (p: Partial<ReviewOptions>): void => setReview((r) => ({ ...r, ...p }));
  function factor(f: 2 | 0.5): void {
    const next = review.factor * f;
    setBpmText('');
    setR({ bpm: undefined, factor: next >= 2 ? 2 : next <= 0.5 ? 0.5 : 1 });
  }
  function typedBpm(v: string): void {
    setBpmText(v);
    const n = Math.round(num(v));
    if (n >= BPM_MIN && n <= BPM_MAX) setR({ bpm: n });
  }
  const noEnter = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter') e.stopPropagation();
  };

  function stop(): void {
    job.current?.cancel();
    job.current = null;
    setStep('part');
  }
  const save = (openAfter: boolean): void => {
    if (!result || !notes) return;
    onSave(result.doc, openAfter);
    reset();
  };
  /* Enter in From / To analyses, like the Analyse button */
  const enterAnalyses = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter' && !partError) {
      e.preventDefault();
      void analyse();
    }
  };

  const shown = DRUM_CLASSES.filter((k) => (result?.found[k] ?? 0) > 0 || !review.lanes[k]);
  let body;
  if (!supported) body = <p>{c.unsupported}</p>;
  else if (step === 'pick' || step === 'reading')
    body = (
      <div className="app-aimp__pick">
        <p className="app-aimp__warn" role="note" data-testid="audio-warn">
          <Icon name="alert" size={18} />
          <span>{c.warn}</span>
        </p>
        <p className="app-aimp__note">{c.privacy}</p>
        <Button
          variant="secondary"
          icon="upload"
          onClick={() => fileRef.current?.click()}
          disabled={step === 'reading'}
          className="app-aimp__file"
        >
          {step === 'reading' ? c.reading : c.pick}
        </Button>
        <span className="app-aimp__note">{c.types}</span>
        <input
          ref={fileRef}
          type="file"
          accept="audio/*,.mp3,.wav,.ogg,.oga,.m4a,.aac,.flac,.webm"
          className="tt-sr"
          tabIndex={-1}
          aria-hidden
          data-testid="audio-file"
          onChange={onFile}
        />
      </div>
    );
  else if (step === 'part')
    body = (
      <div className="app-aimp__part">
        <p className="app-aimp__file-name">{name}</p>
        <div className="app-aimp__row">
          <TextField
            label={c.from}
            inputMode="decimal"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            onKeyDown={enterAnalyses}
            error={partError || undefined}
          />
          <TextField
            label={c.to}
            inputMode="decimal"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            onKeyDown={enterAnalyses}
            hint={
              partError
                ? undefined
                : c.length.replace('{n}', (Math.min(f1, dur) - f0).toFixed(1)).replace('{d}', dur.toFixed(1))
            }
          />
        </div>
        <div className="app-aimp__field">
          <span className="app-aimp__label">{c.meter}</span>
          <SegmentedControl<Meter>
            label={c.meter}
            value={meter}
            onChange={setMeter}
            options={IMPORT_METERS.map((m) => ({ value: m, label: m }))}
          />
        </div>
        <p className="app-aimp__note">{c.privacy}</p>
      </div>
    );
  else if (step === 'analysing')
    body = (
      <div className="app-aimp__busy" role="status" aria-live="polite">
        <p>
          {c.analysing} {c.stage[progress.stage as keyof typeof c.stage] ?? ''}
        </p>
        <div className="app-aimp__bar">
          <span style={{ width: Math.round(progress.p * 100) + '%' }} />
        </div>
      </div>
    );
  else if (result)
    body = (
      <div className="app-aimp__review">
        {/* two columns when the card is wide (CSS): the tempo, bar 1 and sensitivity | the drums, the count and the notes */}
        <div className="app-aimp__col">
          <div className="app-aimp__field">
            <span className="app-aimp__label">{c.tempo}</span>
            <div className="app-aimp__inline">
              <input
                className="app-aimp__bpm"
                aria-label={c.tempo}
                inputMode="numeric"
                value={bpmText || String(result.doc.bpm)}
                onChange={(e) => typedBpm(e.target.value)}
                onKeyDown={noEnter}
              />
              <span className="app-aimp__unit">BPM</span>
              <Button size="sm" variant="secondary" onClick={() => factor(0.5)} title={c.halfTip}>
                {c.half}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => factor(2)} title={c.doubleTip}>
                {c.double}
              </Button>
            </div>
          </div>
          <div className="app-aimp__field">
            <span className="app-aimp__label">{c.bar1.replace('{t}', fmtTime(offset + result.start))}</span>
            <div className="app-aimp__inline">
              <IconButton
                icon="chevron-left"
                variant="outline"
                size="sm"
                label={c.earlier}
                onClick={() => setR({ shift: review.shift - 1 })}
              />
              <IconButton
                icon="chevron-right"
                variant="outline"
                size="sm"
                label={c.later}
                onClick={() => setR({ shift: review.shift + 1 })}
              />
            </div>
          </div>
          <div className="app-aimp__field">
            <label className="app-aimp__label" htmlFor="app-aimp-sens">
              {c.sens}
            </label>
            <div className="app-aimp__inline app-aimp__sens">
              <span className="app-aimp__note">{c.fewer}</span>
              <input
                id="app-aimp-sens"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={fromThreshold(review.sensitivity)}
                onChange={(e) => setR({ sensitivity: toThreshold(Number(e.target.value)) })}
                onKeyDown={noEnter}
              />
              <span className="app-aimp__note">{c.more}</span>
            </div>
          </div>
        </div>
        <div className="app-aimp__col">
          <div className="app-aimp__field">
            <span className="app-aimp__label">{c.lanes}</span>
            <div className="app-aimp__lanes">
              {shown.map((k: DrumClass) => (
                <Switch
                  key={k}
                  label={LANE_NAME[k] + ' · ' + (result.found[k] ?? 0)}
                  checked={review.lanes[k]}
                  onChange={(v) => setR({ lanes: { ...review.lanes, [k]: v } })}
                />
              ))}
            </div>
          </div>
          <p className={cx('app-aimp__summary', !notes && 'is-empty')} data-testid="audio-summary">
            {notes
              ? c.summary.replace('{n}', String(notes)).replace('{b}', String(result.doc.bars)) +
                ' · ' +
                result.doc.bpm +
                ' BPM · ' +
                result.doc.meter
              : c.none}
          </p>
          <p className="app-aimp__note">{c.draftNote}</p>
          {analysis && analysis.source !== 'model' && (
            <p className="app-aimp__note" data-testid="audio-basic">
              {c.basic}
            </p>
          )}
        </div>
      </div>
    );

  /* the actions of each step, under the card (the order of the old dialog: secondary first, the main one last) */
  let actions = null;
  if (supported && step === 'part')
    actions = (
      <>
        <Button variant="ghost" onClick={reset}>
          {c.another}
        </Button>
        <Button variant="primary" icon="wave" onClick={() => void analyse()} disabled={!!partError}>
          {c.analyse}
        </Button>
      </>
    );
  else if (step === 'analysing')
    actions = (
      <Button variant="ghost" onClick={stop}>
        {c.cancel}
      </Button>
    );
  else if (step === 'review' && result)
    actions = (
      <>
        <Button variant="ghost" onClick={() => setStep('part')}>
          {c.back}
        </Button>
        <Button variant="secondary" icon="save" onClick={() => save(false)} disabled={!notes}>
          {c.save}
        </Button>
        <Button variant="primary" icon="arrow-right" onClick={() => save(true)} disabled={!notes}>
          {c.saveOpen}
        </Button>
      </>
    );

  return (
    <div className={cx('app-aimp', className)}>
      <PageHeader title={c.title} description={c.intro} className="app-phead" />
      <section className="app-aimp__card" aria-label={c.title}>
        {error ? (
          <p className="app-aimp__error" role="alert">
            {error}
          </p>
        ) : null}
        {body}
        {actions ? <div className="app-aimp__actions">{actions}</div> : null}
      </section>
    </div>
  );
}
