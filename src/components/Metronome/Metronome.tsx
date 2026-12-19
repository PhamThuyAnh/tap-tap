import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { isTyping } from '@/lib/dom';
import { useControlled } from '@/hooks/useControlled';
import { usePlaybackClaim } from '@/hooks/usePlaybackClaim';
import { useTempoPress } from '@/hooks/useTempoPress';
import { atAudioTime, audioReady } from '@/audio/context';
import { startClock } from '@/audio/clock';
import { countWord, loadVoices, playVoice, voicesLoaded } from '@/audio/voice';
import { ACC_SOUNDS, M_SETS, METRO_HOLD, metroOut, normalizeAccentSound, tone, type AccentSound } from '@/audio/tone';
import { BPM_MAX, BPM_MIN, clampBpm } from '@/data/lanes';

/** One-tap tempos under the slider (common practice and song tempos). */
export const TEMPO_PRESETS = [60, 80, 100, 120, 150, 180, 200] as const;
import { t } from '@/i18n';
import { type Lang, type Meter } from '@/data/types';
import { BeatIndicator } from '../BeatIndicator/BeatIndicator';
import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';
import { IconButton } from '../IconButton/IconButton';
import { MetronomeArt } from '../MetronomeArt/MetronomeArt';
import { PlayButton } from '../PlayButton/PlayButton';
import { SegmentedControl } from '../SegmentedControl/SegmentedControl';

export type Subdivision = 1 | 2 | 3 | 4;

export interface MetronomeProps {
  /** 50–250, default 120. */
  bpm?: number;
  defaultBpm?: number;
  onBpmChange?: (v: number) => void;
  meter?: Meter;
  defaultMeter?: Meter;
  onMeterChange?: (m: Meter) => void;
  /** 1 = 1/4, 2 = 1/8, 3 = 1/8 triplets, 4 = 1/16. Ignored in 6/8. */
  subdivision?: Subdivision;
  defaultSubdivision?: Subdivision;
  onSubdivisionChange?: (v: Subdivision) => void;
  accentSound?: AccentSound;
  defaultAccentSound?: AccentSound;
  onAccentSoundChange?: (v: AccentSound) => void;
  playing?: boolean;
  onPlayingChange?: (v: boolean) => void;
  /** Global keyboard shortcuts; pass false on touch screens. */
  shortcuts?: boolean;
  lang?: Lang;
  mute?: boolean;
  className?: string;
}

const METERS: [Meter, string][] = [
  ['2/4', 'Q'],
  ['3/4', 'W'],
  ['4/4', 'E'],
  ['6/8', 'R'],
];
const SUBS: [Subdivision, string, string, string?][] = [
  [1, '1/4', 'A'],
  [2, '1/8', 'S'],
  [3, '1/8T', 'D', 'Triplets'],
  [4, '1/16', 'F'],
];
const METER_KEYS: Record<string, Meter> = { KeyQ: '2/4', KeyW: '3/4', KeyE: '4/4', KeyR: '6/8' };
const SUB_KEYS: Record<string, Subdivision> = { KeyA: 1, KeyS: 2, KeyD: 3, KeyF: 4 };

interface Want {
  bpm: number;
  beats: number;
  sub: number;
  acc: AccentSound;
}

/** The metronome panel: drawing, BPM, Play, slider, count strip, settings (meter, subdivision, sound), note + Tap tempo. */
export function Metronome(props: MetronomeProps) {
  const lang = props.lang || 'en';
  const c = t(lang).metronome;
  const [bpm, setBpmRaw] = useControlled<number>(props.bpm, props.defaultBpm || 120, props.onBpmChange);
  const [meter, setMeter] = useControlled<Meter>(props.meter, props.defaultMeter || '4/4', props.onMeterChange);
  const [sub, setSub] = useControlled<Subdivision>(
    props.subdivision,
    props.defaultSubdivision || 1,
    props.onSubdivisionChange,
  );
  const [acc, setAcc] = useControlled<AccentSound>(
    props.accentSound ? normalizeAccentSound(props.accentSound) : undefined,
    normalizeAccentSound(props.defaultAccentSound, 'click'),
    props.onAccentSoundChange,
  );
  const [playing, setPlaying] = useControlled<boolean>(props.playing, false, props.onPlayingChange);
  const [beat, setBeat] = useState(-1);
  const [swing, setSwing] = useState<{ n: number; ms: number; t?: number }>({ n: 0, ms: 400 });
  const [barN, setBarN] = useState(0);
  const [editing, setEditing] = useState(false);
  /* the input takes exactly the width the number had, so − and + stay put while a tempo is typed */
  const editW = useRef(0);
  const [pending, setPending] = useState(false);
  const [tapN, setTapN] = useState(0);
  const taps = useRef<number[]>([]);
  const is68 = meter === '6/8';
  const effSub = is68 ? 1 : sub;
  const want = useRef<Want>({ bpm, beats: 4, sub: 1, acc: 'click' });
  want.current = { bpm, beats: parseInt(meter, 10) || 4, sub: effSub, acc };
  const active = useRef<Want | null>(null);
  const shortcuts = props.shortcuts !== false;

  const setBpm = (v: number): void => setBpmRaw(clampBpm(v));
  function tap(): void {
    const now = Date.now();
    const arr = taps.current.filter((x) => now - x < 2500);
    arr.push(now);
    taps.current = arr;
    setTapN(arr.length);
    if (arr.length >= 2) {
      let sum = 0;
      for (let i = 1; i < arr.length; i++) sum += arr[i]! - arr[i - 1]!;
      setBpm(60000 / (sum / (arr.length - 1)));
    }
  }
  /* tempo press (arrow keys or the −/+ buttons): tap → ±1 on release; hold 0.5s → ±10 once; keep holding → ±10 every 0.2s */
  const api = useRef({ bpm, setBpm, playing, setPlaying, acc, setAcc, meter, setMeter, setSub, tap });
  api.current = { bpm, setBpm, playing, setPlaying, acc, setAcc, meter, setMeter, setSub, tap };
  const press = useTempoPress((n) => api.current.setBpm(api.current.bpm + n));

  const pid = useRef('metro-' + Math.random().toString(36).slice(2)).current;
  usePlaybackClaim(pid, playing, () => {
    if (api.current.playing) setPlaying(false);
  });
  /* audio + beat loop: settings change only on a bar line */
  useEffect(() => {
    if (!playing) {
      setBeat(-1);
      setPending(false);
      setSwing({ n: 0, ms: 400 });
      active.current = null;
      return;
    }
    let tick = 0;
    let stopped = false;
    let stop: (() => void) | null = null;
    const uiT: ReturnType<typeof setTimeout>[] = [];
    setBarN(0);
    active.current = { ...want.current };
    function onStep(_n: number, when: number, skipped: number): void {
      tick += skipped; /* steps the clock dropped after a stall: stay on the grid */
      let a = active.current as Want;
      if (tick >= a.beats * a.sub) {
        tick %= a.beats * a.sub;
        active.current = a = { ...want.current };
        uiT.push(
          atAudioTime(when, () => {
            if (!stopped) setPending(false);
          }),
        );
      }
      const isBeat = tick % a.sub === 0;
      const b = Math.floor(tick / a.sub);
      const ms = 60000 / a.bpm;
      if (!props.mute) {
        const set = M_SETS[want.current.acc] || M_SETS.click;
        /* Voice: the beat number on every beat (an emphatic ONE on beat 1), the click underneath; subdivisions click.
           A word may sound for the whole beat, until the next spoken word */
        if (set.voice) {
          const word = countWord(b, tick % a.sub);
          if (word) playVoice(word, when, b === 0 ? 1 : 0.7, (ms / 1000) * 0.94);
        }
        if (isBeat && b === 0) tone(set.acc, set.v[0], when, metroOut, METRO_HOLD[0]);
        else if (isBeat) tone(set.beat, set.v[1], when, metroOut, METRO_HOLD[1]);
        else tone(set.sub, set.v[2], when, metroOut, METRO_HOLD[2]);
      }
      /* the beat display changes when the click is heard */
      if (isBeat)
        uiT.push(
          atAudioTime(when, () => {
            if (stopped) return;
            setBeat(b);
            const bt = performance.now();
            setSwing((s) => ({ n: s.n + 1, ms, t: bt }));
            if (b === 0) setBarN((x) => x + 1);
          }),
        );
      if (uiT.length > 64) uiT.splice(0, uiT.length - 64);
      tick++;
    }
    const go = (): void => {
      if (!stopped)
        stop = startClock(() => {
          const a = active.current as Want;
          return 60 / a.bpm / a.sub;
        }, onStep);
    };
    if (props.mute) go();
    else
      void audioReady().then((ctx) => {
        loadVoices(ctx);
        const wait = ctx && !voicesLoaded() ? 120 : 0;
        setTimeout(go, wait);
      });
    return () => {
      stopped = true;
      if (stop) stop();
      uiT.forEach(clearTimeout);
    };
  }, [playing]);
  useEffect(() => {
    const a = active.current;
    const w = want.current;
    if (playing && a) setPending(a.bpm !== w.bpm || a.beats !== w.beats || a.sub !== w.sub);
  }, [bpm, meter, sub]);

  /* keyboard shortcuts (desktop): listen to event.code so Telex/VNI do not swallow keys */
  useEffect(() => {
    if (!shortcuts) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      const A = api.current;
      const code = e.code;
      const el = e.target as Element | null;
      const inGroup = !!(el && el.closest && el.closest('[role=radiogroup],[role=tablist]'));
      const onRange = !!(el && (el as HTMLInputElement).type === 'range');
      if (code === 'Space') {
        e.preventDefault();
        if (!e.repeat) A.setPlaying(!A.playing);
        return;
      }
      if (code === 'ArrowUp' || code === 'ArrowDown') {
        /* tempo, wherever the focus is (a segment group only uses ← →); the slider handles its own keys */
        if (onRange) return;
        e.preventDefault();
        if (!e.repeat) press.start(code === 'ArrowUp' ? 1 : -1);
        return;
      }
      if (code === 'ArrowLeft' || code === 'ArrowRight') {
        if (inGroup || onRange) return;
        e.preventDefault();
        if (!e.repeat) {
          const ix = ACC_SOUNDS.indexOf(A.acc);
          const dd = code === 'ArrowRight' ? 1 : -1;
          A.setAcc(ACC_SOUNDS[(ix + dd + ACC_SOUNDS.length) % ACC_SOUNDS.length]!);
        }
        return;
      }
      if (e.repeat) return;
      const m = METER_KEYS[code];
      if (m) {
        A.setMeter(m);
        return;
      }
      const s = SUB_KEYS[code];
      if (s) {
        if (A.meter !== '6/8') A.setSub(s);
        return;
      }
      if (code === 'KeyT') A.tap();
    };
    const onKeyUp = (e: KeyboardEvent): void => {
      if ((e.code === 'ArrowUp' && press.current() === 1) || (e.code === 'ArrowDown' && press.current() === -1))
        press.release();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      press.clear();
    };
  }, [shortcuts]);

  const beatsShown = playing && active.current ? active.current.beats : want.current.beats;
  /* a row's hint never changes the layout: it shows as a tooltip on hover/focus (and is read to screen readers) */
  const row = (label: string, ctl: ReactNode, tip?: string | null, keys?: string): ReactNode => (
    <div className={cx('tt-metro__row', tip && 'has-tip')} data-tip={tip || undefined}>
      <span className="tt-metro__lbl">
        {label}
        {keys && shortcuts ? <kbd className="tt-seg__key tt-metro__lblkey">{keys}</kbd> : null}
      </span>
      <div className="tt-metro__ctl">
        {ctl}
        {tip ? <span className="tt-sr">{tip}</span> : null}
      </div>
    </div>
  );
  const note = pending ? c.next : tapN === 1 ? c.tapMore : c.accentNote;
  return (
    <div className="tt-metro-q">
      <section className={cx('tt-metro', props.className)} aria-label="Metronome">
        <div className="tt-metro__top">
          <div className="tt-metro__lead">
            <MetronomeArt
              playing={playing}
              beatN={swing.n}
              beatT={swing.t}
              beatMs={swing.ms}
              bpm={bpm}
              down={playing && beat === 0}
              label={c.tempo + ' ' + bpm + ' BPM'}
            />
            <div className="tt-metro__tempo">
              <IconButton
                icon="minus"
                variant="outline"
                label={c.slower}
                shortcut={shortcuts ? '↓' : undefined}
                disabled={bpm <= BPM_MIN}
                {...press.props(-1)}
              />
              <div className="tt-metro__read">
                {editing ? (
                  <input
                    className="tt-metro__bpm tt-metro__bpmin"
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    defaultValue={bpm}
                    aria-label={c.bpmEdit}
                    maxLength={3}
                    style={editW.current ? { width: editW.current, boxSizing: 'border-box' } : undefined}
                    onFocus={(e) => e.target.select()}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter') {
                        const v = parseInt((e.target as HTMLInputElement).value, 10);
                        if (!isNaN(v)) setBpm(v);
                        setEditing(false);
                      } else if (e.key === 'Escape') setEditing(false);
                    }}
                    onBlur={(e) => {
                      const v = parseInt(e.target.value, 10);
                      if (!isNaN(v)) setBpm(v);
                      setEditing(false);
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    className="tt-metro__bpm tt-metro__bpmbtn"
                    aria-label={c.tempo + ' ' + bpm + ' BPM. ' + c.bpmEdit}
                    data-tip={c.bpmEdit}
                    onClick={(e) => {
                      editW.current = e.currentTarget.getBoundingClientRect().width;
                      setEditing(true);
                    }}
                  >
                    {bpm}
                  </button>
                )}
                <span className="tt-metro__unit">BPM</span>
              </div>
              <IconButton
                icon="plus"
                variant="outline"
                label={c.faster}
                shortcut={shortcuts ? '↑' : undefined}
                disabled={bpm >= BPM_MAX}
                {...press.props(1)}
              />
            </div>
          </div>
          <PlayButton
            playing={playing}
            onChange={setPlaying}
            playLabel={c.play}
            stopLabel={c.stop}
            shortcut={shortcuts ? 'Space' : undefined}
          />
        </div>
        <div className="tt-metro__range">
          <span className="tt-metro__lim">{BPM_MIN}</span>
          <div className="tt-metro__track">
            <input
              type="range"
              min={BPM_MIN}
              max={BPM_MAX}
              value={bpm}
              className="tt-range"
              aria-label={c.tempo}
              style={{ '--pct': ((bpm - BPM_MIN) / (BPM_MAX - BPM_MIN)) * 100 + '%' } as React.CSSProperties}
              onChange={(e) => setBpm(+e.target.value)}
            />
            <div className="tt-metro__presets" role="group" aria-label={c.presets}>
              {TEMPO_PRESETS.map((v) => (
                <button
                  key={v}
                  type="button"
                  className={cx('tt-metro__preset', bpm === v && 'is-on')}
                  style={{ '--at': (v - BPM_MIN) / (BPM_MAX - BPM_MIN) } as React.CSSProperties}
                  aria-label={c.presetTo.replace('{n}', String(v))}
                  aria-pressed={bpm === v}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setBpm(v)}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
          <span className="tt-metro__lim">{BPM_MAX}</span>
        </div>
        <div className={cx('tt-metro__count', playing && 'is-live')}>
          <BeatIndicator beats={beatsShown} current={beat} size="lg" label={c.beats} />
          <div className={cx('tt-metro__bars', !playing && 'is-idle')}>
            <span className="tt-metro__barslbl">{c.bar}</span>
            <output className="tt-metro__barsnum" aria-label={c.bar + ' ' + (barN || 0)}>
              {barN ? barN : '–'}
            </output>
          </div>
        </div>
        <div className="tt-metro__grid">
          {row(
            c.meter,
            <SegmentedControl<Meter>
              label={c.meter}
              value={meter}
              onChange={setMeter}
              showKeys={shortcuts}
              options={METERS.map((m) => ({ value: m[0], label: m[0], key: m[1] }))}
            />,
          )}
          {row(
            c.sub,
            <SegmentedControl<Subdivision>
              label={c.sub}
              value={is68 ? 1 : sub}
              onChange={setSub}
              disabled={is68}
              showKeys={shortcuts}
              options={SUBS.map((s) => ({ value: s[0], label: s[1], key: s[2], title: s[3] ? c.triplets : undefined }))}
            />,
            is68 ? c.subTip : null,
          )}
          {row(
            c.accent,
            <SegmentedControl<AccentSound>
              className="tt-seg--natural"
              label={c.accent}
              value={acc}
              onChange={setAcc}
              showKeys={shortcuts}
              options={ACC_SOUNDS.map((k) => ({ value: k, label: c.sounds[k] }))}
            />,
            acc === 'voice' ? c.voiceTip : null,
            '← →',
          )}
        </div>
        <div className="tt-metro__foot">
          <p className={cx('tt-metro__note', pending && 'is-pending')} aria-live="polite">
            <Icon name={pending ? 'clock' : 'info'} size={16} />
            {note}
          </p>
          <Button
            variant="secondary"
            icon="tap"
            onClick={tap}
            className="tt-metro__tap"
            aria-keyshortcuts={shortcuts ? 'T' : undefined}
          >
            {c.tap}
            {shortcuts ? <kbd className="tt-seg__key">T</kbd> : null}
          </Button>
        </div>
      </section>
    </div>
  );
}
