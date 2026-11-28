import { type CSSProperties } from 'react';
import { cx } from '@/lib/cx';
import { t } from '@/i18n';
import { type Lang } from '@/data/types';

export interface ShortcutBarProps {
  lang?: Lang;
  context?: 'metronome' | 'editor';
  items?: [string, string][];
  className?: string;
  style?: CSSProperties;
}

/** The desktop list of keyboard shortcuts (hidden on touch screens and when keycaps are switched off). */
export function ShortcutBar({ lang = 'en', context = 'metronome', items, className, style }: ShortcutBarProps) {
  const s = t(lang);
  const list = items || s.shortcuts[context];
  return (
    <div className={cx('tt-shortcuts', className)} style={style} role="note" aria-label={s.shortcuts.label}>
      {list.map((it) => (
        <span key={it[0]} className="tt-shortcuts__item">
          <kbd className="tt-shortcuts__cap">{it[0]}</kbd>
          <span>{it[1]}</span>
        </span>
      ))}
    </div>
  );
}
