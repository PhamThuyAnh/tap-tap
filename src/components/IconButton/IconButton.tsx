import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cx } from '@/lib/cx';
import { Icon, type IconName } from '../Icon/Icon';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  /** Accessible name; also the tooltip (with the shortcut appended). */
  label: string;
  /** Keycap badge text, e.g. '↑' or 'Ctrl Z'. */
  shortcut?: string;
  variant?: 'ghost' | 'outline' | 'solid' | 'accent';
  size?: 'sm' | 'md';
  active?: boolean;
}

/** Rounded-square icon-only button. Add className "tt-iconbtn--danger" for delete. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, label, shortcut, variant = 'ghost', size = 'md', active, className, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      data-tip={label + (shortcut ? ' · ' + shortcut : '')}
      aria-keyshortcuts={shortcut || undefined}
      className={cx('tt-iconbtn', 'tt-iconbtn--' + variant, 'tt-iconbtn--' + size, active && 'is-active', className)}
      {...rest}
    >
      <Icon name={icon} size={size === 'sm' ? 18 : 20} />
      {shortcut ? (
        <kbd className="tt-kbadge" aria-hidden>
          {shortcut}
        </kbd>
      ) : null}
    </button>
  );
});
