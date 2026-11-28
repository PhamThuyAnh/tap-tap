import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { kitSound } from '@/audio/drums';
import { KIT } from '@/data/lanes';
import { type KitPiece } from '@/data/types';

function kitPiece(p: KitPiece): ReactNode[] {
  const parts: ReactNode[] = [];
  const x = p.x;
  const y = p.y;
  const r = p.r ?? 0;
  if (p.kind === 'cymbal' || p.kind === 'hihat') {
    if (p.kind === 'hihat') parts.push(<circle key="under" className="k-under" cx={x + 3} cy={y + 4} r={r} />);
    parts.push(<circle key="disc" className="k-disc" cx={x} cy={y} r={r} />);
    [0.84, 0.68, 0.52, 0.36].forEach((f, j) =>
      parts.push(<circle key={'g' + j} className="k-groove" cx={x} cy={y} r={r * f} />),
    );
    parts.push(<circle key="bell" className="k-bell" cx={x} cy={y} r={r * 0.2} />);
    parts.push(<circle key="nut" className="k-nut" cx={x} cy={y} r={p.kind === 'hihat' ? 4.5 : 3.2} />);
    parts.push(<circle key="halo" className="k-halo" cx={x} cy={y} r={r + 5} />);
  } else if (p.kind === 'drum') {
    const lugs = p.lugs ?? 6;
    parts.push(<circle key="shell" className="k-shell" cx={x} cy={y} r={r + 7} />);
    for (let i = 0; i < lugs; i++)
      parts.push(
        <rect
          key={'l' + i}
          className="k-lug"
          x={x - 3.5}
          y={y - r - 11}
          width={7}
          height={10}
          rx={2}
          transform={'rotate(' + ((i * 360) / lugs + 180 / lugs) + ' ' + x + ' ' + y + ')'}
        />,
      );
    parts.push(<circle key="hoop" className="k-hoop" cx={x} cy={y} r={r} />);
    parts.push(<circle key="head" className="k-head" cx={x} cy={y} r={r - 2.5} />);
    if (p.id === 'snare')
      parts.push(<rect key="strainer" className="k-metal" x={x + r + 2} y={y - 7} width={9} height={14} rx={2} />);
    parts.push(<circle key="halo" className="k-halo" cx={x} cy={y} r={r + 11} />);
  } else if (p.kind === 'kick') {
    const w = p.w ?? 0;
    const h = p.h ?? 0;
    const l = x - w / 2;
    const t = y - h / 2;
    parts.push(<rect key="shell" className="k-shell" x={l} y={t} width={w} height={h} rx={14} />);
    parts.push(
      <rect key="stripe" className="k-stripe" x={l + w * 0.18} y={t + 10} width={w * 0.16} height={h - 20} rx={6} />,
    );
    [t, t + h - 12].forEach((hy, j) => {
      parts.push(<rect key={'hoop' + j} className="k-kickhoop" x={l - 4} y={hy} width={w + 8} height={12} rx={5} />);
      for (let k = 0; k < 6; k++)
        parts.push(
          <rect
            key={'kl' + j + k}
            className="k-lug"
            x={l + 10 + (k * (w - 27)) / 5}
            y={hy + (j ? -8 : 12)}
            width={7}
            height={8}
            rx={2}
          />,
        );
    });
    parts.push(<rect key="mount" className="k-metal" x={x - 10} y={t + 18} width={20} height={16} rx={3} />);
    parts.push(<rect key="board" className="k-pedal" x={x - 15} y={t + h + 8} width={30} height={54} rx={7} />);
    parts.push(<circle key="beater" className="k-nut" cx={x} cy={t + h + 2} r={6} />);
    parts.push(<rect key="halo" className="k-halo" x={l - 9} y={t - 9} width={w + 18} height={h + 18} rx={20} />);
  } else if (p.kind === 'bell') {
    /* the ride's bell, its own target in the middle of the ride */
    parts.push(<circle key="bellhit" className="k-bellhit" cx={x} cy={y} r={r} />);
    parts.push(<circle key="nut" className="k-nut" cx={x} cy={y} r={3.2} />);
    parts.push(<circle key="halo" className="k-halo" cx={x} cy={y} r={r + 4} />);
  } else if (p.kind === 'stick') {
    /* a drumstick lying across the snare's rim: the cross-stick target */
    const len = p.len ?? 60;
    const tr = 'rotate(' + (p.ang ?? 0) + ' ' + x + ' ' + y + ')';
    parts.push(
      <rect key="stick" className="k-stick" x={x - len / 2} y={y - 4} width={len} height={8} rx={4} transform={tr} />,
    );
    parts.push(<ellipse key="tip" className="k-sticktip" cx={x + len / 2 - 3} cy={y} rx={5} ry={4.5} transform={tr} />);
    parts.push(
      <rect
        key="halo"
        className="k-halo"
        x={x - len / 2 - 6}
        y={y - 11}
        width={len + 12}
        height={22}
        rx={11}
        transform={tr}
      />,
    );
  } else if (p.kind === 'pedal') {
    const w = p.w ?? 0;
    const h = p.h ?? 0;
    parts.push(<rect key="board" className="k-pedal" x={x - w / 2} y={y - h / 2} width={w} height={h} rx={7} />);
    parts.push(
      <rect key="heel" className="k-metal" x={x - w / 2 + 4} y={y + h / 2 - 14} width={w - 8} height={10} rx={3} />,
    );
    parts.push(
      <rect key="halo" className="k-halo" x={x - w / 2 - 6} y={y - h / 2 - 6} width={w + 12} height={h + 12} rx={11} />,
    );
  }
  return parts;
}

/* name labels sit just outside each piece (above the toms and hi-hat, beside the kick pedal, below the rest), as haloed text, so the drawing stays visible */
function kitTag(p: KitPiece, showKeys: boolean | undefined, measured: Record<string, number> | null): ReactNode {
  const keys = showKeys === false ? [] : p.keys || [];
  /* label width: measured from the rendered text when known, so key caps sit a fixed 6px after every name */
  const tw = measured && measured[p.id] ? Math.ceil(measured[p.id]!) : Math.round(p.label.length * 9.2);
  const kw = keys.length ? 6 + keys.length * 24 - 2 : 0;
  const x0 = p.la === 'start' ? p.lx : p.lx - (tw + kw) / 2;
  return (
    <g key={'tag-' + p.id} className="k-tag" transform={'translate(' + Math.round(x0) + ' ' + p.ly + ')'}>
      <text className="k-lbl" x={0} y={5}>
        {p.label}
      </text>
      {keys.map((k, i) => {
        const kx = tw + 6 + i * 24;
        return (
          <g key={'kc' + i} className="k-kc">
            <rect x={kx} y={-11} width={22} height={22} rx={5} />
            <text x={kx + 11} y={5} textAnchor="middle">
              {k}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export interface DrumKitProps {
  /** Changes every playback step; the pieces in `active` blink once per step. */
  activeKey?: number | null;
  showKeys?: boolean;
  /** Light a piece struck elsewhere (keyboard) without sound or onHit. */
  pulse?: { id: string | null; n: number };
  onHit?: (laneId: string) => void;
  /** Lane ids sounding now (playback). */
  active?: string[];
  sound?: boolean;
  showLabels?: boolean;
  pieces?: readonly KitPiece[];
  label?: string;
  className?: string;
}

/** The drummer's view from above: click a piece (or press its key) to hear it. */
export function DrumKit(props: DrumKitProps) {
  const pieces = props.pieces || KIT;
  const [hit, setHitState] = useState<Record<string, true>>({});
  const hitRef = useRef<Record<string, boolean>>({});
  const tagsRef = useRef<SVGGElement>(null);
  const [tw, setTw] = useState<Record<string, number> | null>(null);
  useLayoutEffect(() => {
    const g = tagsRef.current;
    if (!g) return;
    const m: Record<string, number> = {};
    let ok = false;
    Array.from(g.querySelectorAll('.k-tag')).forEach((tag, i) => {
      const l = tag.querySelector<SVGTextElement>('.k-lbl');
      try {
        const w = l?.getComputedTextLength() ?? 0;
        if (w > 0) {
          m[pieces[i]!.id] = w;
          ok = true;
        }
      } catch {
        /* not measurable */
      }
    });
    if (ok && JSON.stringify(m) !== JSON.stringify(tw)) setTw(m);
  });
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const lit = props.activeKey === undefined ? props.active || [] : [];
  function setHit(id: string, on: boolean): void {
    hitRef.current[id] = on;
    setHitState((prev) => {
      const n = { ...prev };
      if (on) n[id] = true;
      else delete n[id];
      return n;
    });
  }
  /* each strike is a separate blink: if the piece is still lit from the last one, it goes dark for a moment first */
  function flash(id: string): void {
    clearTimeout(timers.current[id]);
    clearTimeout(timers.current[id + ':on']);
    const on = (): void => {
      setHit(id, true);
      timers.current[id] = setTimeout(() => setHit(id, false), 95);
    };
    if (hitRef.current[id]) {
      setHit(id, false);
      timers.current[id + ':on'] = setTimeout(on, 35);
    } else on();
  }
  useEffect(() => () => Object.keys(timers.current).forEach((k) => clearTimeout(timers.current[k])), []);
  /* playback: activeKey changes every step, and every piece struck on that step blinks */
  useEffect(() => {
    if (props.activeKey != null) (props.active || []).forEach(flash);
  }, [props.activeKey]);
  const strike = useCallback(
    (id: string) => {
      flash(id);
      if (props.sound !== false) kitSound(id);
      props.onHit?.(id);
    },
    [props.onHit, props.sound],
  );
  useEffect(() => {
    if (props.pulse && props.pulse.id) flash(props.pulse.id);
  }, [props.pulse && props.pulse.n]);
  return (
    <div className={cx('tt-kit', props.className)}>
      {/* the view starts 8 px in: the ride (x 566, r 70, halo r 81) then fits with its halo when it is struck */}
      <svg viewBox="8 0 640 420" className="tt-kit__svg" role="group" aria-label={props.label || 'Drum kit'}>
        <rect className="k-floor" x={0} y={0} width={648} height={420} />
        <g className="k-throne" aria-hidden>
          <path className="k-seat" d="M276 420a46 46 0 0 1 92 0z" />
          <path className="k-cushion" d="M288 420a34 34 0 0 1 68 0z" />
        </g>
        {pieces.map((p) => {
          const on = !!hit[p.id] || lit.includes(p.id);
          return (
            <g
              key={p.id}
              className={cx('k-piece', 'k-' + p.kind, 'tt-tone--' + p.tone, on && 'is-hit')}
              role="button"
              tabIndex={0}
              aria-label={p.label}
              onPointerDown={() => strike(p.id)}
              onMouseDown={(e) => e.preventDefault()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  strike(p.id);
                }
              }}
            >
              {kitPiece(p)}
            </g>
          );
        })}
        {props.showLabels === false ? null : (
          <g ref={tagsRef} className="k-tags" aria-hidden>
            {pieces.map((p) => kitTag(p, props.showKeys, tw))}
          </g>
        )}
      </svg>
    </div>
  );
}
