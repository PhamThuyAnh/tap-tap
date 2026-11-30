import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { useControlled } from '@/hooks/useControlled';
import { Icon, type IconName } from '../Icon/Icon';

export interface SegmentOption<V> {
  value: V;
  label?: ReactNode;
  icon?: IconName;
  title?: string;
  /** Desktop shortcut shown as a keycap. */
  key?: string;
  disabled?: boolean;
}

export interface SegmentedControlProps<V> {
  options: SegmentOption<V>[];
  value?: V;
  defaultValue?: V;
  onChange?: (v: V) => void;
  label: string;
  size?: 'sm' | 'md';
  block?: boolean;
  disabled?: boolean;
  showKeys?: boolean;
  className?: string;
}

/** Radio-group segments; the chosen one has its own border and the `selected` background. ← → move through it (↑ ↓ are
    left to the page: on the metronome they change the tempo whatever has focus). A mouse click does not take focus, so
    the page's arrow shortcuts keep working after clicking a segment. */
export function SegmentedControl<V extends string | number>({
  options,
  value,
  defaultValue,
  onChange,
  label,
  size = 'md',
  block,
  disabled,
  showKeys = true,
  className,
}: SegmentedControlProps<V>) {
  const [cur, set] = useControlled<V>(
    value,
    defaultValue !== undefined ? defaultValue : (options[0]?.value as V),
    onChange,
  );
  const ref = useRef<HTMLDivElement>(null);
  function onKey(e: KeyboardEvent<HTMLDivElement>): void {
    if (disabled) return;
    const idx = options.findIndex((o) => o.value === cur);
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    const n = (idx + d + options.length) % options.length;
    set(options[n]!.value);
    const btns = ref.current?.querySelectorAll<HTMLButtonElement>('[role=radio]');
    btns?.[n]?.focus();
  }
  return (
    <div
      ref={ref}
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      className={cx('tt-seg', 'tt-seg--' + size, block && 'tt-seg--block', disabled && 'is-disabled', className)}
      onKeyDown={onKey}
    >
      {options.map((o) => {
        const on = o.value === cur;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            disabled={disabled || o.disabled}
            aria-keyshortcuts={o.key || undefined}
            className={cx('tt-seg__opt', on && 'is-on')}
            onClick={() => set(o.value)}
            onMouseDown={(e) => e.preventDefault()}
            title={o.title}
          >
            {o.icon ? <Icon name={o.icon} size={16} /> : null}
            {o.label != null ? <span className="tt-seg__label">{o.label}</span> : null}
            {showKeys && o.key ? (
              <kbd className="tt-seg__key" aria-hidden>
                {o.key}
              </kbd>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
