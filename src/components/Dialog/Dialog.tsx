import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { toBody } from '@/lib/portal';
import { Button } from '../Button/Button';
import { type IconName } from '../Icon/Icon';

export interface DialogProps {
  open: boolean;
  title: ReactNode;
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmIcon?: IconName;
  tone?: 'default' | 'danger';
  onConfirm?: () => void;
  onCancel?: () => void;
  /** A third action between Cancel and the confirm button (secondary style). */
  altLabel?: string;
  altIcon?: IconName;
  onAlt?: () => void;
  altDisabled?: boolean;
  /** The confirm (and the third) action can't be used yet; Enter does nothing. */
  confirmDisabled?: boolean;
  /** No confirm button (e.g. while work is running and only Cancel makes sense). */
  hideConfirm?: boolean;
  /** Position inside the nearest positioned container instead of the viewport. */
  inline?: boolean;
  className?: string;
}

/** Modal card on the scrim; Esc cancels, focus goes to the first control and back when it closes. */
export function Dialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel,
  confirmIcon,
  tone,
  onConfirm,
  onCancel,
  altLabel,
  altIcon,
  onAlt,
  altDisabled,
  confirmDisabled,
  hideConfirm,
  inline,
  className,
}: DialogProps) {
  const titleId = 'tt-dlg-' + useId();
  const cardRef = useRef<HTMLDivElement>(null);
  /* the key handler is installed once per opening; it must call the latest callbacks (the rename box's confirm
     reads the text typed since) */
  const latest = useRef({ onConfirm, onCancel, blocked: !!(confirmDisabled || hideConfirm) });
  latest.current = { onConfirm, onCancel, blocked: !!(confirmDisabled || hideConfirm) };
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const first = cardRef.current?.querySelector<HTMLElement>('button, input');
    first?.focus();
    const onKey = (e: KeyboardEvent): void => {
      const { onConfirm: confirm, onCancel: cancel, blocked } = latest.current;
      if (e.key === 'Escape' && cancel) {
        e.preventDefault();
        cancel();
      }
      /* Enter in a text field confirms (e.g. the rename box); buttons keep their own Enter */
      const t = e.target as HTMLElement | null;
      if (e.key === 'Enter' && confirm && !blocked && t && t.tagName === 'INPUT' && cardRef.current?.contains(t)) {
        e.preventDefault();
        confirm();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (prev && prev.focus) prev.focus();
    };
  }, [open]);
  if (!open) return null;
  return toBody(
    <div className={cx('tt-dialog', inline && 'tt-dialog--inline', className)}>
      <div className="tt-dialog__scrim" onClick={onCancel} />
      <div
        ref={cardRef}
        className="tt-dialog__card"
        role={tone === 'danger' ? 'alertdialog' : 'dialog'}
        aria-modal
        aria-labelledby={titleId}
      >
        <h2 id={titleId} className="tt-dialog__title">
          {title}
        </h2>
        {children ? <div className="tt-dialog__body">{children}</div> : null}
        <div className="tt-dialog__actions">
          <Button variant="ghost" onClick={onCancel}>
            {cancelLabel || 'Cancel'}
          </Button>
          {altLabel ? (
            <Button variant="secondary" icon={altIcon} onClick={onAlt} disabled={altDisabled}>
              {altLabel}
            </Button>
          ) : null}
          {hideConfirm ? null : (
            <Button
              variant={tone === 'danger' ? 'danger' : 'primary'}
              icon={confirmIcon}
              onClick={onConfirm}
              disabled={confirmDisabled}
            >
              {confirmLabel || 'OK'}
            </Button>
          )}
        </div>
      </div>
    </div>,
    inline,
  );
}
