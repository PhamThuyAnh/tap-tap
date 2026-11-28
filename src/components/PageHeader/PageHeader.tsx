import { type ReactNode } from 'react';
import { cx } from '@/lib/cx';

export interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/** Page name and one sentence on what to do; actions on the same row, aligned right and to the bottom of the text. */
export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  return (
    <header className={cx('tt-phead', className)}>
      <div className="tt-phead__text">
        <h1 className="tt-phead__title">{title}</h1>
        {description ? <p className="tt-phead__desc">{description}</p> : null}
      </div>
      {actions ? <div className="tt-phead__actions">{actions}</div> : null}
    </header>
  );
}
