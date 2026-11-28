import { type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { Icon, type IconName } from '../Icon/Icon';
import { IconButton } from '../IconButton/IconButton';

export interface ToastProps {
  tone?: 'success' | 'danger' | 'info';
  title: ReactNode;
  message?: ReactNode;
  icon?: IconName;
  onClose?: () => void;
  closeLabel?: string;
  className?: string;
}

const TOAST_ICON: Record<NonNullable<ToastProps['tone']>, IconName> = {
  success: 'check',
  danger: 'alert',
  info: 'info',
};

/** Status line with an icon and a word — colour is never the only signal. */
export function Toast({ tone = 'info', title, message, icon, onClose, closeLabel, className }: ToastProps) {
  return (
    <div className={cx('tt-toast', 'tt-toast--' + tone, className)} role={tone === 'danger' ? 'alert' : 'status'}>
      <span className="tt-toast__icon">
        <Icon name={icon || TOAST_ICON[tone]} size={18} />
      </span>
      <div className="tt-toast__text">
        <strong>{title}</strong>
        {message ? <span>{message}</span> : null}
      </div>
      {onClose ? <IconButton icon="x" size="sm" label={closeLabel || 'Close'} onClick={onClose} /> : null}
    </div>
  );
}
