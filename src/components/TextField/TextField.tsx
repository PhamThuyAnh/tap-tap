import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { Icon, type IconName } from '../Icon/Icon';

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  icon?: IconName;
  /** A control placed inside the box after the input. */
  action?: ReactNode;
}

export function TextField({ label, hint, error, icon, className, id, action, disabled, ...rest }: TextFieldProps) {
  const auto = useId();
  const fid = id || 'tt-f-' + auto;
  const describedBy = error || hint ? fid + '-d' : undefined;
  return (
    <div className={cx('tt-field', error && 'is-error', disabled && 'is-disabled', className)}>
      {label ? (
        <label className="tt-field__label" htmlFor={fid}>
          {label}
        </label>
      ) : null}
      <div className="tt-field__box">
        {icon ? <Icon name={icon} size={18} className="tt-field__icon" /> : null}
        <input
          id={fid}
          className="tt-field__input"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          disabled={disabled}
          {...rest}
        />
        {action || null}
      </div>
      {error || hint ? (
        <p id={describedBy} className="tt-field__note">
          {error ? <Icon name="alert" size={14} /> : null}
          {error || hint}
        </p>
      ) : null}
    </div>
  );
}
