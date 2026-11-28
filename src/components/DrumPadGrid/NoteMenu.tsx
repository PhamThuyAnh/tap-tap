import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { cx } from '@/lib/cx';
import { toBody } from '@/lib/portal';

export interface NoteMenuItem {
  id: string;
  label?: string;
  glyph?: string;
  key?: string;
  on?: boolean;
  danger?: boolean;
  sep?: boolean;
}
export interface NoteMenuProps {
  x: number;
  y: number;
  title: string;
  items: NoteMenuItem[];
  onPick: (id: string) => void;
  onClose: () => void;
}

/** Right-click a pad or a note: how to play it. Clamped to the window; letter keys pick items; Esc / outside closes. */
export function NoteMenu({ x, y, title, items, onPick, onClose }: NoteMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y, ready: false });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({
      x: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)),
      y: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)),
      ready: true,
    });
    const first =
      el.querySelector<HTMLElement>('.tt-menu__item.is-on') || el.querySelector<HTMLElement>('.tt-menu__item');
    first?.focus();
  }, [x, y]);
  useEffect(() => {
    const out = (e: PointerEvent): void => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const esc = (e: globalThis.KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    const gone = (): void => onClose();
    document.addEventListener('pointerdown', out, true);
    window.addEventListener('keydown', esc, true);
    window.addEventListener('resize', gone);
    document.addEventListener('scroll', gone, true);
    return () => {
      document.removeEventListener('pointerdown', out, true);
      window.removeEventListener('keydown', esc, true);
      window.removeEventListener('resize', gone);
      document.removeEventListener('scroll', gone, true);
    };
  }, []);
  function onKey(e: KeyboardEvent<HTMLDivElement>): void {
    const list = Array.from(ref.current?.querySelectorAll<HTMLElement>('.tt-menu__item') ?? []);
    const at = list.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      list[(at + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      return;
    }
    const hit = items.find(
      (it) =>
        it.key &&
        (it.key.toLowerCase() === e.key.toLowerCase() ||
          (it.key === 'Del' && (e.key === 'Delete' || e.key === 'Backspace'))),
    );
    if (hit) {
      e.preventDefault();
      onPick(hit.id);
    }
  }
  return toBody(
    <div
      ref={ref}
      className={cx('tt-menu', pos.ready && 'is-ready')}
      role="menu"
      aria-label={title}
      style={{ left: pos.x + 'px', top: pos.y + 'px' }}
      onKeyDown={onKey}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="tt-menu__title" aria-hidden>
        {title}
      </div>
      {items.map((it) => {
        if (it.sep) return <div key={it.id} className="tt-menu__sep" role="separator" />;
        return (
          <button
            key={it.id}
            type="button"
            role={it.danger ? 'menuitem' : 'menuitemradio'}
            aria-checked={it.danger ? undefined : !!it.on}
            tabIndex={-1}
            className={cx('tt-menu__item', it.on && 'is-on', it.danger && 'is-danger')}
            onClick={() => onPick(it.id)}
          >
            <span className="tt-menu__glyph" aria-hidden>
              {it.glyph || ''}
            </span>
            <span className="tt-menu__label">{it.label}</span>
            {it.key ? (
              <kbd className="tt-menu__key" aria-hidden>
                {it.key}
              </kbd>
            ) : null}
          </button>
        );
      })}
    </div>,
  );
}
