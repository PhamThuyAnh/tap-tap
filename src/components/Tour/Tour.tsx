import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cx } from '@/lib/cx';
import { toBody } from '@/lib/portal';
import { t, type TourStep } from '@/i18n';
import { type Lang } from '@/data/types';
import { Button } from '../Button/Button';

export type { TourStep };

export interface TourProps {
  steps: TourStep[];
  lang?: Lang;
  onClose: () => void;
}

function tourVisible(el: Element | null): boolean {
  if (!el) return false;
  if (el.closest('[inert], [aria-hidden="true"]')) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Guided walkthrough: everything dims, the explained control stays lit with a ring, the card sits beside it. */
export function Tour({ steps: all, lang = 'en', onClose }: TourProps) {
  const s = t(lang).tour;
  const [steps] = useState(() => all.filter((st) => tourVisible(document.querySelector(st.target))));
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const [cpos, setCpos] = useState<{ x: number; y: number } | null>(null);
  const step = steps[i];
  useLayoutEffect(() => {
    if (!step) return;
    const el = document.querySelector(step.target);
    if (!el) return;
    try {
      el.scrollIntoView({ block: 'center', inline: 'nearest' });
    } catch {
      /* old browsers */
    }
    const upd = (): void => {
      const r = el.getBoundingClientRect();
      setRect({ x: r.left, y: r.top, w: r.width, h: r.height });
    };
    upd();
    const id = setTimeout(upd, 120);
    window.addEventListener('resize', upd);
    document.addEventListener('scroll', upd, true);
    return () => {
      clearTimeout(id);
      window.removeEventListener('resize', upd);
      document.removeEventListener('scroll', upd, true);
    };
  }, [i]);
  useLayoutEffect(() => {
    const R0 = rect;
    const el = card.current;
    if (!R0 || !el) return;
    /* the card never covers what it explains: try below, above, right, left; if nothing fits, take the spot that covers it least */
    const r = el.getBoundingClientRect();
    const cw = r.width;
    const ch = r.height;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 14;
    const m = 8;
    const cxp = (x: number): number => Math.max(m, Math.min(vw - cw - m, x));
    const cyp = (y: number): number => Math.max(m, Math.min(vh - ch - m, y));
    const midX = R0.x + R0.w / 2 - cw / 2;
    const midY = R0.y + R0.h / 2 - ch / 2;
    const cands = [
      { x: cxp(midX), y: R0.y + R0.h + pad, ok: R0.y + R0.h + pad + ch <= vh - m },
      { x: cxp(midX), y: R0.y - pad - ch, ok: R0.y - pad - ch >= m },
      { x: R0.x + R0.w + pad, y: cyp(midY), ok: R0.x + R0.w + pad + cw <= vw - m },
      { x: R0.x - pad - cw, y: cyp(midY), ok: R0.x - pad - cw >= m },
    ];
    let pick: { x: number; y: number } | undefined = cands.filter((k) => k.ok)[0];
    if (!pick) {
      const spots = cands
        .map((k) => ({ x: cxp(k.x), y: cyp(k.y) }))
        .concat([
          { x: m, y: m },
          { x: vw - cw - m, y: m },
          { x: m, y: vh - ch - m },
          { x: vw - cw - m, y: vh - ch - m },
        ]);
      const cover = (k: { x: number; y: number }): number => {
        const ix = Math.max(0, Math.min(k.x + cw, R0.x + R0.w) - Math.max(k.x, R0.x));
        const iy = Math.max(0, Math.min(k.y + ch, R0.y + R0.h) - Math.max(k.y, R0.y));
        return ix * iy;
      };
      pick = spots.sort((a, b) => cover(a) - cover(b))[0];
    }
    if (!pick) return;
    setCpos({ x: Math.round(pick.x), y: Math.round(pick.y) });
    el.querySelector<HTMLElement>('.tt-tour__next')?.focus();
  }, [rect && rect.x, rect && rect.y, rect && rect.w, rect && rect.h, i]);
  function go(d: number): void {
    const n = i + d;
    if (n >= steps.length) {
      onClose();
      return;
    }
    if (n >= 0) setI(n);
  }
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        go(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        go(-1);
      } else if (e.key === ' ' || /^Key|^Digit|^Arrow/.test(e.code)) {
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  });
  if (!step) return null;
  const P = 6;
  const last = i >= steps.length - 1;
  return toBody(
    <div className="tt-tour" role="dialog" aria-modal aria-label={step.title}>
      <div className="tt-tour__veil" />
      {rect ? (
        <div
          className="tt-tour__spot"
          style={{
            left: rect.x - P + 'px',
            top: rect.y - P + 'px',
            width: rect.w + P * 2 + 'px',
            height: rect.h + P * 2 + 'px',
          }}
        />
      ) : null}
      <div
        ref={card}
        className={cx('tt-tour__card', cpos && 'is-placed')}
        style={cpos ? { left: cpos.x + 'px', top: cpos.y + 'px' } : undefined}
      >
        <p className="tt-tour__count">{i + 1 + ' / ' + steps.length}</p>
        <h3 className="tt-tour__title">{step.title}</h3>
        <p className="tt-tour__text">{step.text}</p>
        <div className="tt-tour__actions">
          <Button variant="ghost" size="sm" onClick={onClose}>
            {s.skip}
          </Button>
          <span className="tt-editor__spacer" />
          {i > 0 ? (
            <Button variant="secondary" size="sm" icon="arrow-left" onClick={() => go(-1)}>
              {s.back}
            </Button>
          ) : null}
          <Button
            variant="primary"
            size="sm"
            className="tt-tour__next"
            iconRight={last ? undefined : 'arrow-right'}
            onClick={() => go(1)}
          >
            {last ? s.done : s.next}
          </Button>
        </div>
      </div>
    </div>,
  );
}
