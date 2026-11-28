import { cx } from '@/lib/cx';
import { t } from '@/i18n';
import { type Lang } from '@/data/types';
import { Icon, type IconName } from '../Icon/Icon';

export interface FooterLink {
  icon?: IconName;
  label: string;
  href: string;
}
export interface AppFooterProps {
  author?: string;
  year?: number;
  version?: string;
  build?: string;
  links?: FooterLink[];
  /** Adds a "Report a bug" link to <repoUrl>/issues. */
  repoUrl?: string;
  lang?: Lang;
  className?: string;
}

/** One slim credit line under both pages: author, where data lives, version and links. Hidden in print. */
export function AppFooter({
  author,
  year,
  version,
  build,
  links = [],
  repoUrl,
  lang = 'en',
  className,
}: AppFooterProps) {
  const s = t(lang).footer;
  const all = links.slice();
  if (repoUrl) all.push({ icon: 'bug', label: s.issue, href: repoUrl.replace(/\/$/, '') + '/issues' });
  return (
    <footer className={cx('tt-foot', className)}>
      <p className="tt-foot__credit">
        {'© ' + (year || new Date().getFullYear()) + ' '}
        <span className="tt-foot__sr">{s.by + ' '}</span>
        <strong>{author || 'tap&tap'}</strong>
      </p>
      <p className="tt-foot__note">
        <Icon name="info" size={14} />
        {s.local}
      </p>
      <div className="tt-foot__end">
        {version ? (
          <span className="tt-foot__ver" title={s.version + ' ' + version + (build ? ' · ' + build : '')}>
            {version}
          </span>
        ) : null}
        <nav className="tt-foot__links" aria-label={s.links}>
          {all.map((l, i) => (
            <a key={i} className="tt-foot__link" href={l.href} target="_blank" rel="noopener noreferrer">
              {l.icon ? <Icon name={l.icon} size={15} /> : null}
              {l.label}
            </a>
          ))}
        </nav>
      </div>
    </footer>
  );
}
