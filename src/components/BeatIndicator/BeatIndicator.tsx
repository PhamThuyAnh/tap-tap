import { cx } from '@/lib/cx';

export interface BeatIndicatorProps {
  beats?: number;
  /** 0-based sounding beat, -1 / undefined when idle. */
  current?: number | null;
  numbers?: boolean;
  size?: 'lg' | 'md';
  label?: string;
  className?: string;
}

/** lg: the sounding beat grows and fills; beats already played this bar are lightly filled. */
export function BeatIndicator({ beats = 4, current, numbers = true, size, label, className }: BeatIndicatorProps) {
  const cur = current == null ? -1 : current;
  const dots = [];
  for (let i = 0; i < beats; i++) {
    dots.push(
      <span key={i} className={cx('tt-beat', i === 0 && 'is-down', i === cur && 'is-now', i < cur && 'is-past')}>
        {numbers ? i + 1 : null}
      </span>,
    );
  }
  return (
    <div
      className={cx('tt-beats', size === 'lg' && 'tt-beats--lg', className)}
      role="group"
      aria-label={label || 'Beats'}
    >
      {dots}
    </div>
  );
}
