import { type ReactNode } from 'react';
import { cx } from '@/lib/cx';

export interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/** A description's sentences, one per line (the owner: a line break inside a sentence reads badly). A sentence ends
    at . ! or ? followed by a space and a capital; a long sentence still wraps on a narrow screen. */
export function sentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+(?=\p{Lu})/u).filter(Boolean);
}

/** Page name and a line or two on what to do; actions on the same row, aligned right and to the bottom of the text. */
export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  const desc =
    typeof description === 'string'
      ? sentences(description).map((s, i) => (
          <span key={i} className="tt-phead__line">
            {s}
          </span>
        ))
      : description;
  return (
    <header className={cx('tt-phead', className)}>
      <div className="tt-phead__text">
        <h1 className="tt-phead__title">{title}</h1>
        {description ? <p className="tt-phead__desc">{desc}</p> : null}
      </div>
      {actions ? <div className="tt-phead__actions">{actions}</div> : null}
    </header>
  );
}
