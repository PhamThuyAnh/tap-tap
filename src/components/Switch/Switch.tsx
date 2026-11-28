import { type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { useControlled } from '@/hooks/useControlled';

export interface SwitchProps {
  label?: ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (v: boolean) => void;
  disabled?: boolean;
  className?: string;
}

export function Switch({ label, checked, defaultChecked, onChange, disabled, className }: SwitchProps) {
  const [on, set] = useControlled<boolean>(checked, !!defaultChecked, onChange);
  return (
    <label className={cx('tt-switch', disabled && 'is-disabled', className)}>
      <button
        type="button"
        role="switch"
        aria-checked={!!on}
        className="tt-switch__track"
        onClick={() => set(!on)}
        disabled={disabled}
      >
        <span className="tt-switch__thumb" />
      </button>
      {label ? <span className="tt-switch__label">{label}</span> : null}
    </label>
  );
}
