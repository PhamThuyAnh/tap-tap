import {
  useRef,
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
  const repeats = props.repeats || [];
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
  const lp = useRef<{ t: ReturnType<typeof setTimeout> | undefined; fired: boolean }>({ t: undefined, fired: false });
  function ctxAt(el: Element, lane: string, c: number): void {
    const r = el.getBoundingClientRect();
    props.onContext?.(lane, c, r.left + r.width / 2, r.bottom + 4);
  }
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
    for (let i = s0; i < s1; i++) {
      const sib = i % spb;
      const bn = (Math.floor(i / spb) % beats) + 1;
      if (i > s0 && i % perBar === 0) head.push(<span key={'gap' + i} className="tt-grid__gap" />);
      const repHead = repeats.includes(Math.floor(i / perBar)) && i % perBar === 0;
      head.push(
        <span
          key={i}
          className={cx(
            'tt-grid__count',
            sib === 0 && 'is-beat',
            i === props.playhead && 'is-now',
            i === props.cursor && 'is-cursor',
          )}
        >
          {repHead ? '%' : countLabel(sib, spb, bn)}
        </span>,
      );
    }
    const rows = lanes.map((ln, r) => {
      const cells: ReactNode[] = [
        <span key="lbl" className="tt-grid__lane">
          <span className={'tt-grid__swatch tt-tone--' + ln.tone} aria-hidden />
          {ln.label}
          {ln.key && props.showKeys !== false ? (
            <span className="tt-grid__keys" aria-hidden>
              <kbd className="tt-grid__key">{ln.key}</kbd>
              {ln.key2 ? (
                <kbd className="tt-grid__key" title={props.openLabel || 'Open hi-hat'}>
                  {ln.key2}
                </kbd>
              ) : null}
            </span>
          ) : null}
        </span>,
      ];
      for (let c = s0; c < s1; c++) {
        if (c > s0 && c % perBar === 0) cells.push(<span key={'gap' + c} className="tt-grid__gap" aria-hidden />);
        const on = (val[ln.id] || []).includes(c);
        const mk = mks[ln.id + ':' + c];
        const rep = repeats.includes(Math.floor(c / perBar));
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
            tabIndex={r === 0 && c === from * perBar ? 0 : -1}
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
              c === props.playhead && 'is-now',
              c === props.cursor && 'is-cursor',
              rep && 'is-repeat',
            )}
            onClick={() => {
              if (lp.current.fired) {
                lp.current.fired = false;
                return;
              }
              press(laneId, cc);
            }}
            onContextMenu={
              props.onContext
                ? (e) => {
                    e.preventDefault();
                    props.onContext?.(laneId, cc, e.clientX, e.clientY);
                  }
                : undefined
            }
            onPointerDown={
              props.onContext
                ? (e: RPointerEvent<HTMLButtonElement>) => {
                    if (e.pointerType !== 'touch') return;
                    const el = e.currentTarget;
                    clearTimeout(lp.current.t);
                    lp.current.fired = false;
                    lp.current.t = setTimeout(() => {
                      lp.current.fired = true;
                      ctxAt(el, laneId, cc);
                    }, 480);
                  }
                : undefined
            }
            onPointerUp={() => clearTimeout(lp.current.t)}
            onPointerLeave={() => clearTimeout(lp.current.t)}
          >
            {on && mk && ARTIC[mk] ? ARTIC[mk].pad : null}
          </button>,
        );
      }
      return (
        <div key={ln.id} className="tt-grid__row" role="row">
          {cells}
        </div>
      );
    });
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
