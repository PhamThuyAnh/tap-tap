import {
  memo,
  useRef,
  type MutableRefObject,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as RPointerEvent,
  type ReactNode,
} from 'react';
import { cx } from '@/lib/cx';
import { useControlled } from '@/hooks/useControlled';
import { ARTIC, articFits, countLabel, LANES } from '@/data/lanes';
import { type DrumLane, type DrumMarks, type DrumPattern, type EditorTool } from '@/data/types';

export interface DrumPadGridProps {
  onContext?: (laneId: string, step: number, x: number, y: number) => void;
  showKeys?: boolean;
  fromBar?: number;
  barCount?: number;
  barsPerLine?: number;
  /** Pad size in px. */
  cell?: number;
  /** Pad height in px when it differs from cell (the width). */
  cellH?: number;
  barLabel?: string;
  value?: DrumPattern;
  defaultValue?: DrumPattern;
  onChange?: (p: DrumPattern) => void;
  marks?: DrumMarks;
  defaultMarks?: DrumMarks;
  onMarksChange?: (m: DrumMarks) => void;
  /** One callback for both. */
  onEdit?: (p: DrumPattern, m: DrumMarks) => void;
  tool?: EditorTool;
  beatsPerBar?: number;
  stepsPerBeat?: number;
  bars?: number;
  repeats?: number[];
  playhead?: number | null;
  cursor?: number;
  onCursorChange?: (step: number) => void;
  lanes?: readonly DrumLane[];
  label?: string;
  openLabel?: string;
  className?: string;
  wrapClassName?: string;
}

const EMPTY: number[] = [];
interface Act {
  press: (lane: string, i: number) => void;
  ctxAt: (el: Element, lane: string, c: number) => void;
  onContext?: DrumPadGridProps['onContext'];
  lp: { t: ReturnType<typeof setTimeout> | undefined; fired: boolean };
}
interface RowProps {
  ln: DrumLane;
  r: number;
  s0: number;
  s1: number;
  perBar: number;
  spb: number;
  beats: number;
  bars: number;
  first: number;
  on: readonly number[];
  marks: DrumMarks;
  repeats: readonly number[];
  playhead: number | null;
  cursor: number | null;
  showKeys: boolean;
  openLabel?: string;
  hasContext: boolean;
  act: MutableRefObject<Act>;
}
interface BarProps {
  ln: DrumLane;
  r: number;
  /** first and last step of the bar */
  s0: number;
  s1: number;
  perBar: number;
  spb: number;
  beats: number;
  bars: number;
  first: number;
  on: readonly number[];
  marks: DrumMarks;
  rep: boolean;
  playhead: number | null;
  cursor: number | null;
  hasContext: boolean;
  act: MutableRefObject<Act>;
}
/* One bar of one lane. Memoised: while a sheet plays the playhead moves up to 16 times a second, and with all three
   sections shown a row holds every bar of the sheet (a 64-bar song: over 10,000 pads in all) — only the bar the
   playhead is on, and the one it left, are drawn again (`playhead` and `cursor` reach a bar only when inside it, the
   handlers through the `act` ref). */
const PadBar = memo(function PadBar(p: BarProps): ReactNode {
  const { ln, r, s0, s1, perBar, spb, beats, bars, rep } = p;
  const cells: ReactNode[] = [];
  for (let c = s0; c < s1; c++) {
    const on = p.on.includes(c);
    const mk = p.marks[ln.id + ':' + c];
    const sib2 = c % spb;
    const bn2 = (Math.floor(c / spb) % beats) + 1;
    const laneId = ln.id;
    const cc = c;
    cells.push(
      <button
        key={c}
        type="button"
        data-r={r}
        data-c={c}
        tabIndex={r === 0 && c === p.first ? 0 : -1}
        disabled={rep}
        aria-pressed={on}
        aria-label={
          ln.label +
          ', ' +
          (sib2 === 0 ? 'beat ' + bn2 : bn2 + ' ' + countLabel(sib2, spb, bn2)) +
          (bars > 1 ? ', bar ' + (Math.floor(c / perBar) + 1) : '') +
          (mk ? ', ' + mk : '')
        }
        className={cx(
          'tt-pad',
          on && 'is-on tt-tone--' + ln.tone,
          sib2 === 0 && 'is-beat',
          c === p.playhead && 'is-now',
          c === p.cursor && 'is-cursor',
          rep && 'is-repeat',
        )}
        onClick={() => {
          if (p.act.current.lp.fired) {
            p.act.current.lp.fired = false;
            return;
          }
          p.act.current.press(laneId, cc);
        }}
        onContextMenu={
          p.hasContext
            ? (e) => {
                e.preventDefault();
                p.act.current.onContext?.(laneId, cc, e.clientX, e.clientY);
              }
            : undefined
        }
        onPointerDown={
          p.hasContext
            ? (e: RPointerEvent<HTMLButtonElement>) => {
                if (e.pointerType !== 'touch') return;
                const el = e.currentTarget;
                clearTimeout(p.act.current.lp.t);
                p.act.current.lp.fired = false;
                p.act.current.lp.t = setTimeout(() => {
                  p.act.current.lp.fired = true;
                  p.act.current.ctxAt(el, laneId, cc);
                }, 480);
              }
            : undefined
        }
        /* a mouse click does not take focus: Space keeps meaning Play/Stop afterwards (Tab into the grid for Space/Enter) */
        onMouseDown={(e) => e.preventDefault()}
        onPointerUp={() => clearTimeout(p.act.current.lp.t)}
        onPointerLeave={() => clearTimeout(p.act.current.lp.t)}
      >
        {on && mk && ARTIC[mk] ? ARTIC[mk].pad : null}
      </button>,
    );
  }
  return cells;
});

/** The value when it falls inside [s0, s1), else null: a memoised bar changes only when the playhead or cursor is in it. */
function within(v: number | null | undefined, s0: number, s1: number): number | null {
  return v != null && v >= s0 && v < s1 ? v : null;
}

/* One lane of pads: its label, then a memoised block of pads per bar. */
const PadRow = memo(function PadRow(p: RowProps): ReactNode {
  const { ln, s0, s1, perBar } = p;
  const cells: ReactNode[] = [
    <span key="lbl" className="tt-grid__lane">
      <span className={'tt-grid__swatch tt-tone--' + ln.tone} aria-hidden />
      {ln.label}
      {ln.key && p.showKeys ? (
        <span className="tt-grid__keys" aria-hidden>
          <kbd className="tt-grid__key">{ln.key}</kbd>
          {ln.key2 ? (
            <kbd className="tt-grid__key" title={p.openLabel || 'Open hi-hat'}>
              {ln.key2}
            </kbd>
          ) : null}
        </span>
      ) : null}
    </span>,
  ];
  for (let b0 = s0; b0 < s1; b0 += perBar) {
    if (b0 > s0) cells.push(<span key={'gap' + b0} className="tt-grid__gap" aria-hidden />);
    const b1 = Math.min(s1, b0 + perBar);
    cells.push(
      <PadBar
        key={b0}
        ln={ln}
        r={p.r}
        s0={b0}
        s1={b1}
        perBar={perBar}
        spb={p.spb}
        beats={p.beats}
        bars={p.bars}
        first={p.first}
        on={p.on}
        marks={p.marks}
        rep={p.repeats.includes(Math.floor(b0 / perBar))}
        playhead={within(p.playhead, b0, b1)}
        cursor={within(p.cursor, b0, b1)}
        hasContext={p.hasContext}
        act={p.act}
      />,
    );
  }
  return (
    <div className="tt-grid__row" role="row">
      {cells}
    </div>
  );
});

interface HeadBarProps {
  s0: number;
  s1: number;
  spb: number;
  beats: number;
  /** the bar is a repeat of the one before: its first count shows "%" */
  rep: boolean;
  playhead: number | null;
  cursor: number | null;
}
/* The count labels over one bar, memoised like the pads under them. */
const HeadBar = memo(function HeadBar(p: HeadBarProps): ReactNode {
  const out: ReactNode[] = [];
  for (let i = p.s0; i < p.s1; i++) {
    const sib = i % p.spb;
    const bn = (Math.floor(i / p.spb) % p.beats) + 1;
    out.push(
      <span
        key={i}
        className={cx(
          'tt-grid__count',
          sib === 0 && 'is-beat',
          i === p.playhead && 'is-now',
          i === p.cursor && 'is-cursor',
        )}
      >
        {p.rep && i === p.s0 ? '%' : countLabel(sib, p.spb, bn)}
      </span>,
    );
  }
  return out;
});

/** Every step of every drum as a pad. fromBar/barCount show a page; barsPerLine wraps it into stacked blocks. */
export function DrumPadGrid(props: DrumPadGridProps) {
  const lanes = props.lanes || LANES;
  const beats = props.beatsPerBar || 4;
  const spb = props.stepsPerBeat || 4;
  const bars = props.bars || 1;
  const perBar = beats * spb;
  const total = perBar * bars;
  const [val, setVal] = useControlled<DrumPattern>(props.value, props.defaultValue || {}, props.onChange);
  const [mks, setMks] = useControlled<DrumMarks>(props.marks, props.defaultMarks || {}, props.onMarksChange);
  const tool = props.tool || 'note';
  const repeats = props.repeats || EMPTY;
  const ref = useRef<HTMLDivElement>(null);
  const from = Math.max(0, Math.min(bars - 1, props.fromBar || 0));
  const count = Math.max(1, Math.min(bars - from, props.barCount || bars - from));
  const bpl = Math.max(1, props.barsPerLine || count);
  function commit(p: DrumPattern, m: DrumMarks): void {
    if (props.onEdit) {
      props.onEdit(p, m);
      return;
    }
    if (p !== val) setVal(p);
    if (m !== mks) setMks(m);
  }
  function press(lane: string, i: number): void {
    props.onCursorChange?.(i);
    const list = (val[lane] || []).slice();
    const at = list.indexOf(i);
    const key = lane + ':' + i;
    let m = mks;
    if (tool === 'note') {
      if (at >= 0) {
        list.splice(at, 1);
        if (m[key]) {
          m = { ...m };
          delete m[key];
        }
      } else list.push(i);
    } else {
      if (!articFits(tool, lane)) return;
      if (at < 0) list.push(i);
      m = { ...m };
      if (at >= 0 && m[key] === tool) delete m[key];
      else m[key] = tool;
    }
    const p = { ...val, [lane]: list.sort((a, b) => a - b) };
    commit(p, m);
  }
  const lp = useRef<Act['lp']>({ t: undefined, fired: false });
  function ctxAt(el: Element, lane: string, c: number): void {
    const r = el.getBoundingClientRect();
    props.onContext?.(lane, c, r.left + r.width / 2, r.bottom + 4);
  }
  const act = useRef<Act>({ press, ctxAt, onContext: props.onContext, lp: lp.current });
  act.current = { press, ctxAt, onContext: props.onContext, lp: lp.current };
  function onKey(e: KeyboardEvent<HTMLDivElement>): void {
    const el = e.target as HTMLElement;
    if (!el.dataset || el.dataset.r == null) return;
    const r = +el.dataset.r;
    const c = +(el.dataset.c ?? 0);
    if (props.onContext && (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) {
      e.preventDefault();
      ctxAt(el, lanes[r]!.id, c);
      return;
    }
    const mv = (
      { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] } as Record<
        string,
        [number, number]
      >
    )[e.key];
    if (!mv) return;
    e.preventDefault();
    e.stopPropagation();
    const nr = Math.max(0, Math.min(lanes.length - 1, r + mv[0]));
    const nc = Math.max(0, Math.min(total - 1, c + mv[1]));
    ref.current?.querySelector<HTMLElement>('[data-r="' + nr + '"][data-c="' + nc + '"]')?.focus();
  }
  function block(b0: number, n: number): ReactNode {
    const s0 = b0 * perBar;
    const s1 = s0 + n * perBar;
    const head: ReactNode[] = [
      <span key="lbl" className="tt-grid__corner">
        {from > 0 || count < bars || bpl < count ? (
          <span className="tt-grid__barno">{(props.barLabel || 'Bar') + ' ' + (b0 + 1)}</span>
        ) : null}
      </span>,
    ];
    for (let b = s0; b < s1; b += perBar) {
      if (b > s0) head.push(<span key={'gap' + b} className="tt-grid__gap" />);
      const b1 = Math.min(s1, b + perBar);
      head.push(
        <HeadBar
          key={b}
          s0={b}
          s1={b1}
          spb={spb}
          beats={beats}
          rep={repeats.includes(Math.floor(b / perBar))}
          playhead={within(props.playhead, b, b1)}
          cursor={within(props.cursor, b, b1)}
        />,
      );
    }
    const rows = lanes.map((ln, r) => (
      <PadRow
        key={ln.id}
        ln={ln}
        r={r}
        s0={s0}
        s1={s1}
        perBar={perBar}
        spb={spb}
        beats={beats}
        bars={bars}
        first={from * perBar}
        on={val[ln.id] || EMPTY}
        marks={mks}
        repeats={repeats}
        playhead={props.playhead != null && props.playhead >= s0 && props.playhead < s1 ? props.playhead : null}
        cursor={props.cursor != null && props.cursor >= s0 && props.cursor < s1 ? props.cursor : null}
        showKeys={props.showKeys !== false}
        openLabel={props.openLabel}
        hasContext={!!props.onContext}
        act={act}
      />
    ));
    const st: Record<string, string> = {
      '--tt-cols':
        'var(--lane-w, 136px) ' + Array.from({ length: n }, () => 'repeat(' + perBar + ', var(--cell))').join(' 2px '),
    };
    if (props.cell) st['--cell'] = props.cell + 'px';
    if (props.cellH) st['--cell-h'] = props.cellH + 'px';
    return (
      <div
        key={'b' + b0}
        className={cx('tt-grid', props.className)}
        style={st as CSSProperties}
        role="grid"
        aria-label={(props.label || 'Drum pads') + (bars > 1 ? ', bars ' + (b0 + 1) + '–' + (b0 + n) : '')}
      >
        <div className="tt-grid__row tt-grid__row--head" aria-hidden>
          {head}
        </div>
        {rows}
      </div>
    );
  }
  const blocks: ReactNode[] = [];
  for (let b0 = from; b0 < from + count; b0 += bpl) blocks.push(block(b0, Math.min(bpl, from + count - b0)));
  return (
    <div className={cx('tt-grids', props.wrapClassName)} ref={ref} onKeyDown={onKey}>
      {blocks}
    </div>
  );
}
