import { type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { type PadTone } from '@/data/types';

export interface KeyHintProps {
  keyLabel: string;
  label?: ReactNode;
  tone?: PadTone;
  active?: boolean;
  plain?: boolean;
  className?: string;
}

/** A keycap, optionally with a lane name and tone. */
export function KeyHint({ keyLabel, label, tone, active, plain, className }: KeyHintProps) {
  return (
    <span
      className={cx(
        'tt-key',
        active && 'is-active',
        tone && 'tt-key--tone tt-tone--' + tone,
        plain && 'tt-key--plain',
        className,
      )}
    >
      {label ? <span className="tt-key__label">{label}</span> : null}
      <kbd className="tt-key__cap">{keyLabel}</kbd>
    </span>
  );
}
