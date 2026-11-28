import {
  memo,
  useRef,
  useState,
  type PointerEvent as RPointerEvent,
  type MouseEvent as RMouseEvent,
  type ReactNode,
} from 'react';
import { cx } from '@/lib/cx';
import { countLabel, LANES } from '@/data/lanes';
import { type DrumLane, type DrumMarks, type DrumPattern } from '@/data/types';

interface Handlers {
  down: (e: RPointerEvent<SVGSVGElement>) => void;
  move: (e: RPointerEvent<SVGSVGElement>) => void;
  up: () => void;
  leave: () => void;
  context: (e: RMouseEvent<SVGSVGElement>) => void;
}

interface LineProps {
  lineKey: string;
  lanes: readonly DrumLane[];
  beats: number;
  spb: number;
  bars: number;
  slots: number;
  value: DrumPattern;
  marks: DrumMarks;
  repeats: number[];
  repeatsAtStart: boolean;
  sp: number;
  stepW: number;
  meter?: string;
  showTimeSig: boolean;
  barNumber: number;
  final: boolean;
  playhead: number | null;
  cursor: number | null;
  ghost: { step: number; lane: DrumLane } | null;
  showCounts: boolean;
  handlers: Handlers | null;
  editable: boolean;
  label: string;
}

/* One system (line) of simplified percussion engraving. Memoised: while a sheet plays the playhead moves 4–16 times a
   second and only the line it is on (and the one it left) must be drawn again, not every line of the sheet. */
const StaffLine = memo(StaffLineImpl, sameLine);
function sameArr(a: readonly number[], b: readonly number[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
function samePattern(a: DrumPattern, b: DrumPattern): boolean {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => !!b[k] && sameArr(a[k]!, b[k]!));
}
function sameMarks(a: DrumMarks, b: DrumMarks): boolean {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => a[k] === b[k]);
}
function sameLine(a: LineProps, b: LineProps): boolean {
  for (const k of Object.keys(a) as (keyof LineProps)[]) {
    if (k === 'value' || k === 'marks' || k === 'repeats' || k === 'ghost') continue;
    if (a[k] !== b[k]) return false;
  }
  if (!!a.ghost !== !!b.ghost) return false;
  if (a.ghost && b.ghost && (a.ghost.step !== b.ghost.step || a.ghost.lane.id !== b.ghost.lane.id)) return false;
  return sameArr(a.repeats, b.repeats) && samePattern(a.value, b.value) && sameMarks(a.marks, b.marks);
}
function StaffLineImpl(p: LineProps): ReactNode {
  const { lanes, beats, spb, bars, value: val, marks, repeats, sp, stepW } = p;
  const perBar = beats * spb;
  const total = perBar * bars;
  const left = 64;
  const top = sp * 6;
  const right = 16;
  const barW = perBar * stepW + 16;
  const slots = Math.max(bars, p.slots);
  const W = left + slots * barW + right;
  const H = top + sp * 4 + sp * 6 + (p.showCounts === false ? 0 : 22);
  const y = (pos: number): number => top + (pos * sp) / 2;
  const x = (i: number): number => {
    const b = Math.floor(i / perBar);
    return left + b * barW + 14 + (i % perBar) * stepW;
  };
  const isRep = (s: number): boolean => repeats.includes(Math.floor(s / perBar));
  const els: ReactNode[] = [];
  for (let l = 0; l < 5; l++)
    els.push(
      <line
        key={'sl' + l}
        className="st-line"
        x1={8}
        x2={left + bars * barW - 2}
        y1={top + l * sp}
        y2={top + l * sp}
      />,
    );
  els.push(<rect key="c1" className="st-fill" x={16} y={top + sp} width={3.5} height={sp * 2} />);
  els.push(<rect key="c2" className="st-fill" x={23} y={top + sp} width={3.5} height={sp * 2} />);
  const ts = String(p.meter || beats + '/' + (spb === 2 ? 8 : 4)).split('/');
  if (p.showTimeSig) {
    els.push(
      <text key="t1" className="st-ts" x={44} y={top + sp * 2 - 1} textAnchor="middle">
        {ts[0]}
      </text>,
    );
    els.push(
      <text key="t2" className="st-ts" x={44} y={top + sp * 4 - 1} textAnchor="middle">
        {ts[1]}
      </text>,
    );
  } else if (p.barNumber)
    els.push(
      <text key="bn" className="st-barno" x={16} y={top - sp * 1.2}>
        {p.barNumber}
      </text>,
    );
  for (let b = 1; b <= bars; b++) {
    const bx = left + b * barW - 2;
    els.push(<line key={'bl' + b} className="st-bar" x1={bx} x2={bx} y1={top} y2={top + sp * 4} />);
  }
  if (p.final)
    els.push(<rect key="fin" className="st-fill" x={left + bars * barW - 6} y={top} width={4} height={sp * 4} />);
  if (p.playhead != null && p.playhead >= 0)
    els.push(
      <rect
        key="ph"
        className="st-now"
        x={x(p.playhead) - stepW / 2}
        y={top - sp * 3.5}
        width={stepW}
        height={sp * 10.5}
        rx={4}
      />,
    );
  if (p.cursor != null && p.cursor >= 0 && p.playhead == null) {
    const cxx = x(p.cursor);
    /* the cursor is a soft lit slot around the step (staff and its count), drawn behind the lines and notes */
    const cw = Math.max(16, stepW * 0.92);
    els.unshift(
      <rect
        key="cur"
        className="st-cursorbox"
        x={cxx - cw / 2}
        y={top - sp * 3}
        width={cw}
        height={H - (top - sp * 3) - 1}
        rx={Math.min(10, cw / 2.6)}
      />,
    );
  }
  if (p.ghost && p.ghost.step >= 0 && p.ghost.step < total) {
    const gx = x(p.ghost.step);
    const gy = y(p.ghost.lane.pos);
    els.push(
      p.ghost.lane.head === 'x' ? (
        <path
          key="ghost"
          className="st-ghost st-ghost--x"
          d={'M' + (gx - 4.5) + ' ' + (gy - 4.5) + 'l9 9M' + (gx + 4.5) + ' ' + (gy - 4.5) + 'l-9 9'}
        />
      ) : (
        <ellipse
          key="ghost"
          className="st-ghost"
          cx={gx}
          cy={gy}
          rx={5.6}
          ry={4.2}
          transform={'rotate(-20 ' + gx + ' ' + gy + ')'}
        />
      ),
    );
  }
  /* simile (repeat previous bar) signs */
  repeats.forEach((rb) => {
    if ((rb < 1 && !p.repeatsAtStart) || rb >= bars) return;
    const cxm = left + rb * barW + barW / 2 - 4;
    els.push(<line key={'rp' + rb} className="st-rep" x1={cxm - 11} y1={y(6)} x2={cxm + 11} y2={y(2)} />);
    els.push(<circle key={'rpa' + rb} className="st-fill" cx={cxm - 9} cy={y(2.4)} r={2.6} />);
    els.push(<circle key={'rpb' + rb} className="st-fill" cx={cxm + 9} cy={y(5.6)} r={2.6} />);
  });
  const hands: Record<number, DrumLane[]> = {};
  const feet: Record<number, DrumLane[]> = {};
  lanes.forEach((ln) => {
    (val[ln.id] || []).forEach((s) => {
      if (s >= total || isRep(s)) return;
      const bucket = ln.foot ? feet : hands;
      (bucket[s] = bucket[s] || []).push(ln);
    });
  });
  function drawHead(ln: DrumLane, s: number, k: string): void {
    const cxp = x(s);
    const cyp = y(ln.pos);
    const mk = marks[ln.id + ':' + s];
    if (ln.pos <= -2) {
      for (let q = -2; q >= ln.pos; q -= 2)
        els.push(<line key={k + 'lg' + q} className="st-line" x1={cxp - 9} x2={cxp + 9} y1={y(q)} y2={y(q)} />);
    }
    if (ln.head === 'x')
      els.push(
        <path
          key={k}
          className="st-x"
          d={'M' + (cxp - 4.5) + ' ' + (cyp - 4.5) + 'l9 9M' + (cxp + 4.5) + ' ' + (cyp - 4.5) + 'l-9 9'}
        />,
      );
    else if (ln.head === 'd')
      els.push(<path key={k} className="st-fill" d={'M' + cxp + ' ' + (cyp - 5.5) + 'l6 5.5l-6 5.5l-6 -5.5z'} />);
    else if (ln.head === 'xc') {
      els.push(<circle key={k + 'c'} className="st-x st-xc" cx={cxp} cy={cyp} r={6.2} />);
      els.push(
        <path
          key={k}
          className="st-x"
          d={'M' + (cxp - 4) + ' ' + (cyp - 4) + 'l8 8M' + (cxp + 4) + ' ' + (cyp - 4) + 'l-8 8'}
        />,
      );
    } else
      els.push(
        <ellipse
          key={k}
          className="st-fill"
          cx={cxp}
          cy={cyp}
          rx={5.6}
          ry={4.2}
          transform={'rotate(-20 ' + cxp + ' ' + cyp + ')'}
        />,
      );
    if (mk === 'ghost')
      els.push(
        <path
          key={k + 'gh'}
          className="st-paren"
          d={'M' + (cxp - 8) + ' ' + (cyp - 6) + 'q-4 6 0 12M' + (cxp + 8) + ' ' + (cyp - 6) + 'q4 6 0 12'}
        />,
      );
    if (mk === 'flam') {
      els.push(
        <ellipse
          key={k + 'fl'}
          className="st-fill"
          cx={cxp - 13}
          cy={cyp - 1}
          rx={3.4}
          ry={2.6}
          transform={'rotate(-20 ' + (cxp - 13) + ' ' + (cyp - 1) + ')'}
        />,
      );
      els.push(<line key={k + 'fs'} className="st-stem" x1={cxp - 10} y1={cyp - 2} x2={cxp - 10} y2={cyp - 17} />);
      els.push(<line key={k + 'fx'} className="st-stem" x1={cxp - 14} y1={cyp - 8} x2={cxp - 6} y2={cyp - 14} />);
    }
  }
  let minTip = Infinity;
  function voice(bucket: Record<number, DrumLane[]>, up: boolean, kp: string): void {
    const steps = Object.keys(bucket)
      .map(Number)
      .sort((a, b) => a - b);
    const groups: Record<number, number[]> = {};
    steps.forEach((s) => {
      bucket[s]!.forEach((ln, j) => drawHead(ln, s, kp + 'h' + s + '-' + j));
      const g = Math.floor(s / spb);
      (groups[g] = groups[g] || []).push(s);
    });
    Object.keys(groups).forEach((gk) => {
      const g = Number(gk);
      const ss = groups[g]!;
      const stemX = (s: number): number => x(s) + (up ? 5.2 : -5.2);
      const ext = (s: number): number => {
        const ps = bucket[s]!.map((l) => l.pos);
        return up ? Math.max(...ps) : Math.min(...ps);
      };
      const tipY = up
        ? Math.min(
            y(-2) - sp * 1.5,
            Math.min(...ss.map((s) => y(Math.min(...bucket[s]!.map((l) => l.pos))))) - sp * 2.5,
          )
        : y(15);
      if (up) minTip = Math.min(minTip, tipY);
      ss.forEach((s) =>
        els.push(<line key={kp + 'st' + s} className="st-stem" x1={stemX(s)} x2={stemX(s)} y1={y(ext(s))} y2={tipY} />),
      );
      const fine = spb === 4 && ss.some((s) => s % 2 === 1);
      const nb = spb === 1 ? 0 : fine ? 2 : 1;
      if (ss.length > 1 && nb) {
        for (let k = 0; k < nb; k++) {
          const off = (up ? 1 : -1) * k * 6;
          els.push(
            <rect
              key={kp + 'bm' + g + k}
              className="st-fill"
              x={stemX(ss[0]!) - 0.8}
              y={tipY + off - (up ? 0 : 3.5)}
              width={stemX(ss[ss.length - 1]!) - stemX(ss[0]!) + 1.6}
              height={3.5}
            />,
          );
        }
      } else if (ss.length === 1 && ss[0]! % spb !== 0 && nb) {
        for (let f = 0; f < nb; f++) {
          const fy = tipY + (up ? 1 : -1) * f * 6;
          const fx = stemX(ss[0]!);
          els.push(
            <path
              key={kp + 'fl' + g + f}
              className="st-flag"
              d={up ? 'M' + fx + ' ' + fy + 'c0 5 8 6 7 13' : 'M' + fx + ' ' + fy + 'c0 -5 8 -6 7 -13'}
            />,
          );
        }
      }
    });
  }
  voice(hands, true, 'H');
  voice(feet, false, 'F');
  /* accents and open hi-hat circles sit in one row above the beams */
  const markY = (minTip === Infinity ? top - sp * 2 : minTip) - 9;
  Object.keys(marks).forEach((key) => {
    const at = key.lastIndexOf(':');
    const lane = key.slice(0, at);
    const s = +key.slice(at + 1);
    const mk = marks[key];
    if (s >= total || isRep(s) || !(val[lane] || []).includes(s)) return;
    const cxp = x(s);
    if (mk === 'accent')
      els.push(
        <path key={'ac' + key} className="st-acc" d={'M' + (cxp - 5) + ' ' + (markY - 3.5) + 'l10 3.5l-10 3.5'} />,
      );
    if (mk === 'open') els.push(<circle key={'oh' + key} className="st-open" cx={cxp} cy={markY} r={3.6} />);
  });
  if (p.showCounts !== false) {
    for (let i = 0; i < total; i++) {
      const sib = i % spb;
      const bn = (Math.floor(i / spb) % beats) + 1;
      els.push(
        <text key={'ct' + i} className={cx('st-count', sib === 0 && 'is-beat')} x={x(i)} y={H - 6} textAnchor="middle">
          {countLabel(sib, spb, bn)}
        </text>,
      );
    }
  }
  const hs = p.handlers;
  return (
    <svg
      key={p.lineKey}
      viewBox={'0 0 ' + W + ' ' + H}
      width="100%"
      role="img"
      aria-label={p.label}
      className={cx('tt-staff__svg', p.editable && 'is-editable')}
      style={{ maxWidth: W }}
      onPointerDown={hs?.down}
      onPointerMove={hs?.move}
      onPointerUp={hs?.up}
      onPointerLeave={hs?.leave}
      onContextMenu={hs?.context}
    >
      {els}
    </svg>
  );
}

export interface DrumStaffProps {
  hoverText?: { add: string; remove: string };
  onContext?: (laneId: string, step: number, x: number, y: number) => void;
  /** New line (system) after this many bars; the time signature shows on the first line, bar numbers on the others. */
  barsPerLine?: number;
  /** fromBar/barCount show a range (a page). */
  fromBar?: number;
  barCount?: number;
  /** Click a line or space to toggle that drum at that step (onPick); drag the cursor handle or click above/below the
      staff to move the cursor (onCursor); a faint note previews what a click would add. */
  editable?: boolean;
  onPick?: (step: number, laneId: string) => void;
  onCursor?: (step: number) => void;
  value?: DrumPattern;
  marks?: DrumMarks;
  repeats?: number[];
  beatsPerBar?: number;
  stepsPerBeat?: number;
  bars?: number;
  meter?: string;
  playhead?: number | null;
  cursor?: number | null;
  title?: ReactNode;
  showCounts?: boolean;
  final?: boolean;
  space?: number;
  stepWidth?: number;
  lanes?: readonly DrumLane[];
  label?: string;
  className?: string;
}

interface Hover {
  step: number;
  lane: DrumLane;
  sx: number;
  sy: number;
}

/** Five-line percussion staff (simplified engraving), one or more lines, editable with the pointer. */
export function DrumStaff(props: DrumStaffProps) {
  const lanes = props.lanes || LANES;
  const beats = props.beatsPerBar || 4;
  const spb = props.stepsPerBeat || 4;
  const bars = props.bars || 1;
  const perBar = beats * spb;
  const from = Math.max(0, Math.min(bars - 1, props.fromBar || 0));
  const count = Math.max(1, Math.min(bars - from, props.barCount || bars - from));
  const bpl = Math.max(1, Math.min(props.barsPerLine || count, Math.max(count, 1)));
  const sp = props.space || 10;
  const stepW = props.stepWidth || 26;
  const left = 64;
  const top = sp * 6;
  const barW = perBar * stepW + 16;
  const [hover, setHover] = useState<Hover | null>(null);
  const drag = useRef(false);
  const lastCur = useRef<number | null>(null);
  const inR = (v: number | null | undefined, a: number, b: number): v is number => v != null && v >= a && v < b;
  function locate(
    e: RPointerEvent<SVGSVGElement> | RMouseEvent<SVGSVGElement>,
    b0: number,
    n: number,
  ): { step: number; lane: DrumLane | null; sx: number; sy: number } | null {
    const svg = e.currentTarget;
    let pt: DOMPoint;
    try {
      const m = svg.getScreenCTM()?.inverse();
      if (!m) return null;
      const p0 = svg.createSVGPoint();
      p0.x = e.clientX;
      p0.y = e.clientY;
      pt = p0.matrixTransform(m);
    } catch {
      return null;
    }
    const bi = Math.max(0, Math.min(n - 1, Math.floor((pt.x - left) / barW)));
    const k = Math.max(0, Math.min(perBar - 1, Math.round((pt.x - left - bi * barW - 14) / stepW)));
    const step = (b0 + bi) * perBar + k;
    let lane: DrumLane | null = null;
    let sx = 0;
    let sy = 0;
    if (pt.y > top - sp * 2.4 && pt.y < top + sp * 5.4) {
      const pos = ((pt.y - top) * 2) / sp;
      let bd = 9;
      lanes.forEach((ln) => {
        const d = Math.abs(ln.pos - pos);
        if (d < bd) {
          bd = d;
          lane = ln;
        }
      });
      if (bd > 0.75) lane = null;
    }
    if (lane) {
      try {
        const q = svg.createSVGPoint();
        q.x = left + bi * barW + 14 + k * stepW;
        q.y = top + ((lane as DrumLane).pos * sp) / 2;
        const ctm = svg.getScreenCTM();
        if (ctm) {
          const sq = q.matrixTransform(ctm);
          sx = sq.x;
          sy = sq.y;
        }
      } catch {
        /* no CTM */
      }
    }
    return { step, lane, sx, sy };
  }
  /* the handlers given to a line never change identity (so memoised lines are not redrawn for them); each one forwards
     to the handlers built from the current render */
  const build = useRef<(b0: number, n: number) => Handlers>(buildHandlers);
  build.current = buildHandlers;
  const stable = useRef(new Map<string, Handlers>());
  function handlersFor(b0: number, n: number): Handlers | null {
    if (!props.editable) return null;
    const key = b0 + ':' + n;
    let h = stable.current.get(key);
    if (!h) {
      h = {
        down: (e) => build.current(b0, n).down(e),
        move: (e) => build.current(b0, n).move(e),
        up: () => build.current(b0, n).up(),
        leave: () => build.current(b0, n).leave(),
        context: (e) => build.current(b0, n).context(e),
      };
      stable.current.set(key, h);
    }
    return h;
  }
  function buildHandlers(b0: number, n: number): Handlers {
    return {
      down: (e) => {
        if (e.button === 2) return;
        const loc = locate(e, b0, n);
        if (!loc) return;
        if (loc.lane && props.onPick) {
          props.onPick(loc.step, loc.lane.id);
          return;
        }
        drag.current = true;
        lastCur.current = loc.step;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* no capture */
        }
        props.onCursor?.(loc.step);
      },
      move: (e) => {
        const loc = locate(e, b0, n);
        if (!loc) return;
        if (drag.current) {
          if (loc.step !== lastCur.current) {
            lastCur.current = loc.step;
            props.onCursor?.(loc.step);
          }
          return;
        }
        const hv: Hover | null = loc.lane ? { step: loc.step, lane: loc.lane, sx: loc.sx, sy: loc.sy } : null;
        const cur = hover;
        if ((hv && (!cur || cur.step !== hv.step || cur.lane.id !== hv.lane.id)) || (!hv && cur)) setHover(hv);
      },
      up: () => {
        drag.current = false;
      },
      leave: () => {
        if (!drag.current && hover) setHover(null);
      },
      context: (e) => {
        if (!props.onContext) return;
        const loc = locate(e, b0, n);
        e.preventDefault();
        if (loc && loc.lane) props.onContext(loc.lane.id, loc.step, e.clientX, e.clientY);
      },
    };
  }
  const lines: ReactNode[] = [];
  for (let b0 = from; b0 < from + count; b0 += bpl) {
    const n = Math.min(bpl, from + count - b0);
    const s0 = b0 * perBar;
    const s1 = s0 + n * perBar;
    const val: DrumPattern = {};
    const mk: DrumMarks = {};
    Object.keys(props.value || {}).forEach((l) => {
      val[l] = (props.value![l] || []).filter((s) => s >= s0 && s < s1).map((s) => s - s0);
    });
    Object.keys(props.marks || {}).forEach((k) => {
      const at = k.lastIndexOf(':');
      const s = +k.slice(at + 1);
      if (s >= s0 && s < s1) mk[k.slice(0, at) + ':' + (s - s0)] = props.marks![k]!;
    });
    const hv = hover && inR(hover.step, s0, s1) ? { step: hover.step - s0, lane: hover.lane } : null;
    lines.push(
      <StaffLine
        key={'l' + b0}
        lineKey={'l' + b0}
        lanes={lanes}
        beats={beats}
        spb={spb}
        bars={n}
        slots={bpl}
        value={val}
        marks={mk}
        repeats={(props.repeats || []).filter((r) => r >= b0 && r < b0 + n).map((r) => r - b0)}
        repeatsAtStart={b0 > 0}
        sp={sp}
        stepW={stepW}
        meter={props.meter}
        showTimeSig={b0 === 0}
        barNumber={b0 + 1}
        final={b0 + n === bars ? props.final !== false : false}
        playhead={inR(props.playhead, s0, s1) ? props.playhead - s0 : null}
        cursor={inR(props.cursor, s0, s1) ? props.cursor - s0 : null}
        ghost={hv}
        showCounts={props.showCounts !== false}
        handlers={handlersFor(b0, n)}
        editable={!!props.editable}
        label={(props.label || 'Drum notation') + (bars > 1 ? ', bars ' + (b0 + 1) + '–' + (b0 + n) : '')}
      />,
    );
  }
  /* the name of the drum under the pointer, in a label that stays the same size however small the staff is drawn */
  const fig = useRef<HTMLElement>(null);
  let tip: ReactNode = null;
  const H0 = hover;
  if (props.editable && H0 && H0.sx && fig.current) {
    const fr = fig.current.getBoundingClientRect();
    const lx = H0.sx - fr.left;
    const ly = H0.sy - fr.top;
    const flip = lx > fr.width - 190;
    /* no room above the note inside the visible staff area (top lines, cymbals): show the label under it instead */
    const box = fig.current.closest('.tt-editor__content') || fig.current.parentElement;
    const vtop = box ? Math.max(box.getBoundingClientRect().top, 0) - fr.top : 0;
    const under = ly - 60 < vtop;
    const isOn = ((props.value || {})[H0.lane.id] || []).includes(H0.step);
    tip = (
      <div
        className={cx('tt-staff__hoverlbl', flip && 'is-left', under && 'is-under')}
        aria-hidden
        style={{ left: Math.round(lx) + 'px', top: Math.round(ly) + 'px' }}
      >
        <strong>{H0.lane.label}</strong>
        {props.hoverText ? <span>{isOn ? props.hoverText.remove : props.hoverText.add}</span> : null}
      </div>
    );
  }
  return (
    <figure ref={fig} className={cx('tt-staff', lines.length > 1 && 'tt-staff--wrap', props.className)}>
      {props.title ? <figcaption className="tt-staff__title">{props.title}</figcaption> : null}
      {lines.length > 1 ? <div className="tt-staff__lines">{lines}</div> : lines[0]}
      {tip}
    </figure>
  );
}
