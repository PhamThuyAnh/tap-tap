import { cx } from '@/lib/cx';
import { useControlled } from '@/hooks/useControlled';
import { Icon } from '../Icon/Icon';

export interface PlayButtonProps {
  /** e.g. 'Space' — shows a keycap badge. */
  shortcut?: string;
  playing?: boolean;
  onChange?: (playing: boolean) => void;
  size?: number;
  playLabel?: string;
  stopLabel?: string;
  className?: string;
}

/** Rounded-square Play/Stop. 72px uses radius-md, smaller uses radius-sm; a halo while playing. */
export function PlayButton({
  shortcut,
  playing,
  onChange,
  size = 72,
  playLabel,
  stopLabel,
  className,
}: PlayButtonProps) {
  const [on, set] = useControlled<boolean>(playing, false, onChange);
  const label = on ? stopLabel || 'Stop' : playLabel || 'Play';
  return (
    <button
      type="button"
      className={cx('tt-play', on && 'is-playing', className)}
      style={{ width: size, height: size, borderRadius: size >= 64 ? 'var(--radius-md)' : 'var(--radius-sm)' }}
      aria-pressed={!!on}
      aria-label={label}
      data-tip={label}
      onClick={() => set(!on)}
      aria-keyshortcuts={shortcut ? 'Space' : undefined}
    >
      <Icon name={on ? 'stop' : 'play'} size={Math.round(size * 0.42)} />
      {shortcut ? (
        <kbd className="tt-kbadge" aria-hidden>
          {shortcut}
        </kbd>
      ) : null}
    </button>
  );
}
