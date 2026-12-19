import { useEffect, useRef, useState, type FocusEvent } from 'react';
import { cx } from '@/lib/cx';
import { byDay, type ChangeEntry } from '@/lib/changelog';
import { t } from '@/i18n';
import { type Lang } from '@/data/types';
import { Button } from '../Button/Button';
import { Dialog } from '../Dialog/Dialog';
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
  /** The update history (newest first). With it, hovering the version shows the latest updates and a button opens
   *  the full history; it is loaded on the first hover. */
  loadHistory?: () => Promise<ChangeEntry[]>;
  links?: FooterLink[];
  /** Adds a "Report a bug" link to <repoUrl>/issues. */
  repoUrl?: string;
  lang?: Lang;
  className?: string;
}

/** How many updates the hover card lists (the latest day's, at most). */
const LATEST = 5;

const fmtDate = (d: string, lang: Lang): string => {
  const x = new Date(d + 'T12:00:00');
  return isNaN(x.getTime())
    ? d
    : x.toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

function Updates({ items }: { items: readonly ChangeEntry[] }) {
  return (
    <ul className="tt-foot__news">
      {items.map((e) => (
        <li key={e.id}>
          <span className="tt-foot__item">{e.title}</span>
          <span className="tt-foot__tag">{e.v}</span>
        </li>
      ))}
    </ul>
  );
}

/** One slim credit line under the pages: author, where data lives, version (with its updates) and links. */
export function AppFooter({
  author,
  year,
  version,
  build,
  loadHistory,
  links = [],
  repoUrl,
  lang = 'en',
  className,
}: AppFooterProps) {
  const s = t(lang).footer;
  const all = links.slice();
  if (repoUrl) all.push({ icon: 'bug', label: s.issue, href: repoUrl.replace(/\/$/, '') + '/issues' });

  const [pop, setPop] = useState(false);
  const [full, setFull] = useState(false);
  const [hist, setHist] = useState<ChangeEntry[] | null>(null);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const closeT = useRef<ReturnType<typeof setTimeout>>();
  function show(): void {
    clearTimeout(closeT.current);
    if (!hist && loadHistory) loadHistory().then(setHist, () => setHist([]));
    setPop(true);
  }
  /* a short delay, so the pointer can travel from the version to the card */
  function hideSoon(): void {
    clearTimeout(closeT.current);
    closeT.current = setTimeout(() => setPop(false), 250);
  }
  const onBlur = (e: FocusEvent): void => {
    if (!wrapRef.current?.contains(e.relatedTarget as Node | null)) hideSoon();
  };
  useEffect(() => () => clearTimeout(closeT.current), []);
  useEffect(() => {
    if (!pop) return;
    const out = (e: PointerEvent): void => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setPop(false);
    };
    const esc = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setPop(false);
    };
    document.addEventListener('pointerdown', out);
    window.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', out);
      window.removeEventListener('keydown', esc);
    };
  }, [pop]);

  const days = hist ? byDay(hist) : [];
  const latest = days[0];
  let ver = null;
  if (version && !loadHistory)
    ver = (
      <span className="tt-foot__ver" title={s.version + ' ' + version + (build ? ' · ' + build : '')}>
        {version}
      </span>
    );
  else if (version)
    ver = (
      <span className="tt-foot__verwrap" ref={wrapRef} onMouseEnter={show} onMouseLeave={hideSoon} onBlur={onBlur}>
        <button
          type="button"
          className="tt-foot__ver"
          aria-label={s.version + ' ' + version}
          aria-expanded={pop}
          aria-haspopup="dialog"
          onClick={show}
          onFocus={show}
        >
          {version}
        </button>
        {pop ? (
          <div className="tt-pop tt-foot__pop" role="dialog" aria-label={s.updates}>
            <p className="tt-foot__pophead">
              <strong>{version}</strong>
              {build ? <span>{build}</span> : null}
            </p>
            {!hist ? (
              <p className="tt-foot__muted">{s.loading}</p>
            ) : latest ? (
              <>
                <p className="tt-pop__title">{s.latest.replace('{d}', fmtDate(latest.date, lang))}</p>
                <Updates items={latest.items.slice(0, LATEST)} />
              </>
            ) : (
              <p className="tt-foot__muted">{s.none}</p>
            )}
            {hist && hist.length ? (
              <Button
                size="sm"
                variant="ghost"
                iconRight="arrow-right"
                className="tt-foot__more"
                onClick={() => {
                  setPop(false);
                  setFull(true);
                }}
              >
                {s.history}
              </Button>
            ) : null}
          </div>
        ) : null}
      </span>
    );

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
        {ver}
        <nav className="tt-foot__links" aria-label={s.links}>
          {all.map((l, i) => (
            <a key={i} className="tt-foot__link" href={l.href} target="_blank" rel="noopener noreferrer">
              {l.icon ? <Icon name={l.icon} size={15} /> : null}
              {l.label}
            </a>
          ))}
        </nav>
      </div>
      <Dialog
        open={full}
        className="tt-foot__histdlg"
        title={s.historyTitle}
        confirmLabel={s.ok}
        cancelLabel={s.close}
        onConfirm={() => setFull(false)}
        onCancel={() => setFull(false)}
      >
        <div className="tt-foot__hist">
          {days.map((d) => (
            <section key={d.date}>
              <h3 className="tt-foot__day">{fmtDate(d.date, lang)}</h3>
              <Updates items={d.items} />
            </section>
          ))}
        </div>
      </Dialog>
    </footer>
  );
}
