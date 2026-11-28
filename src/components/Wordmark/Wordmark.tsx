import { cx } from '@/lib/cx';

export interface WordmarkProps {
  size?: 'sm' | 'md' | 'lg';
  href?: string;
  onClick?: () => void;
  label?: string;
  title?: string;
  className?: string;
}

/** The brand mark set in type: tap&tap, lowercase, the ampersand in primary-text. */
export function Wordmark({ size = 'md', href, onClick, label, title, className }: WordmarkProps) {
  const inner = (
    <>
      <span>tap</span>
      <span className="tt-wordmark__amp">&amp;</span>
      <span>tap</span>
    </>
  );
  const cls = cx('tt-wordmark', 'tt-wordmark--' + size, className);
  if (href)
    return (
      <a className={cls} href={href} aria-label={label || 'tap&tap — home'} title={title}>
        {inner}
      </a>
    );
  if (onClick)
    return (
      <button
        type="button"
        className={cx(cls, 'tt-wordmark--btn')}
        onClick={onClick}
        aria-label={label || 'tap&tap'}
        title={title}
      >
        {inner}
      </button>
    );
  return (
    <span className={cls} aria-label="tap&tap">
      {inner}
    </span>
  );
}
