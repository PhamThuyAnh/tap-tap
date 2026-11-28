import { useEffect, useRef } from 'react';
import { cx } from '@/lib/cx';
import { reducedMotion } from '@/lib/dom';
import { BPM_MAX, BPM_MIN } from '@/data/lanes';

export interface MetronomeArtProps {
  playing?: boolean;
  /** Beats since Play (1 = first). */
  beatN?: number;
  /** performance.now() of the last click. */
  beatT?: number;
  /** One beat in ms. */
  beatMs?: number;
  bpm?: number;
  down?: boolean;
  size?: number;
  label?: string;
  className?: string;
}

/* Drawn pyramid metronome. The arm is a pendulum driven from the beat clock, not a CSS transition: at every click it is
   exactly at an end of its swing and it reaches the other end exactly at the next click (cosine motion, like a real
   metronome). bpm sets the sliding weight (higher = slower, like a real metronome). */
export function MetronomeArt({
  playing,
  beatN = 0,
  beatT = 0,
  beatMs = 500,
  bpm = 120,
  down,
  size = 112,
  label,
  className,
}: MetronomeArtProps) {
  const A = 24;
  const wy = 26 + Math.max(0, Math.min(1, (bpm - BPM_MIN) / (BPM_MAX - BPM_MIN))) * 44;
  const arm = useRef<SVGGElement>(null);
  const clock = useRef({ n: beatN, t: beatT, ms: beatMs });
  clock.current = { n: beatN, t: beatT, ms: beatMs };
  useEffect(() => {
    const el = arm.current;
    if (!el) return;
    if (!playing || reducedMotion()) {
      el.style.transition = 'transform 300ms ease-out';
      el.style.transform = 'rotate(0deg)';
      return;
    }
    el.style.transition = 'none';
    let raf = 0;
    const frame = (): void => {
      const C = clock.current;
      let ang = 0;
      if (C.n > 0) {
        const p = Math.max(0, Math.min(1, (performance.now() - C.t) / C.ms));
        ang = C.n === 1 ? A * Math.sin((p * Math.PI) / 2) : (C.n % 2 === 0 ? A : -A) * Math.cos(p * Math.PI);
      }
      el.style.transform = 'rotate(' + ang.toFixed(2) + 'deg)';
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  return (
    <svg
      className={cx('tt-mart', down && 'is-down', className)}
      viewBox="0 0 100 128"
      width={(size * 100) / 128}
      height={size}
      role="img"
      aria-label={label || 'Metronome'}
    >
      <path className="tt-mart__body" d="M39 14H61L83 116H17Z" />
      <path className="tt-mart__base" d="M23.4 86H76.6L83 116H17Z" />
      <line className="tt-mart__band" x1={23.4} y1={86} x2={76.6} y2={86} />
      {[34, 46, 58, 70].map((y, i) => (
        <line key={i} className="tt-mart__tick" x1={46} y1={y} x2={54} y2={y} />
      ))}
      <g ref={arm} className="tt-mart__arm">
        <line className="tt-mart__rod" x1={50} y1={100} x2={50} y2={10} />
        <circle className="tt-mart__ring" cx={50} cy={7} r={4.5} />
        <rect className="tt-mart__weight" x={43} y={wy} width={14} height={10} rx={2.5} />
      </g>
      <circle className="tt-mart__pivot" cx={50} cy={100} r={3.4} />
    </svg>
  );
}
