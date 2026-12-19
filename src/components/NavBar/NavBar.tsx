import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { cx } from '@/lib/cx';
import { detectLang } from '@/lib/dom';
import { useControlled } from '@/hooks/useControlled';
import { t, type Strings } from '@/i18n';
import { PAGES, type Lang, type Page, type ThemeId } from '@/data/types';
import { Icon } from '../Icon/Icon';
import { IconButton } from '../IconButton/IconButton';
import { SegmentedControl } from '../SegmentedControl/SegmentedControl';
import { Switch } from '../Switch/Switch';
import { Wordmark } from '../Wordmark/Wordmark';

/** Swatches only preview a theme; the real values live in tokens.json. */
export const THEMES: { id: ThemeId; sw: [string, string, string] }[] = [
  { id: 'light', sw: ['#fff7ee', '#d46743', '#bfe7ea'] },
  { id: 'dark', sw: ['#1a1310', '#e89b5b', '#bfe7ea'] },
  { id: 'neon', sw: ['#0a0a0a', '#ff2d95', '#007ba7'] },
  { id: 'royal', sw: ['#e5e4e2', '#eaaa00', '#3a0f34'] },
  { id: 'volt', sw: ['#030407', '#d4ff24', '#1558c9'] },
  { id: 'orchid', sw: ['#e7b0de', '#ff5a0a', '#400849'] },
];
export const THEME_IDS: ThemeId[] = THEMES.map((th) => th.id);
export const isThemeId = (v: unknown): v is ThemeId => typeof v === 'string' && (THEME_IDS as string[]).includes(v);

const PAGE_ICON = { metronome: 'metronome', sheets: 'sheet', audio: 'wave' } as const;

interface LookMenuProps {
  copy: Strings;
  anchor: RefObject<HTMLDivElement>;
  theme: ThemeId;
  onTheme: (t: ThemeId) => void;
  keys: boolean;
  onKeys?: (v: boolean) => void;
  onClose: () => void;
}
function LookMenu({ copy, anchor, theme, onTheme, keys, onKeys, onClose }: LookMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const out = (e: PointerEvent): void => {
      const n = e.target as Node;
      if (ref.current && !ref.current.contains(n) && !(anchor.current && anchor.current.contains(n))) onClose();
    };
    const esc = (e: KeyboardEvent | globalThis.KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', out);
    window.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', out);
      window.removeEventListener('keydown', esc);
    };
  }, []);
  return (
    <div ref={ref} className="tt-pop" role="dialog" aria-label={copy.nav.look}>
      <p className="tt-pop__title">{copy.nav.theme}</p>
      <div className="tt-themes" role="radiogroup" aria-label={copy.nav.theme}>
        {THEMES.map((th) => {
          const on = th.id === theme;
          return (
            <button
              key={th.id}
              type="button"
              role="radio"
              aria-checked={on}
              className={cx('tt-theme', on && 'is-on')}
              onClick={() => onTheme(th.id)}
            >
              <span className="tt-theme__sw" aria-hidden>
                {th.sw.map((c, i) => (
                  <i key={i} style={{ background: c }} />
                ))}
              </span>
              <span className="tt-theme__name">{copy.themes[th.id]}</span>
            </button>
          );
        })}
      </div>
      {onKeys ? (
        <div className="tt-pop__row">
          <Switch label={copy.nav.keys} checked={keys} onChange={onKeys} />
        </div>
      ) : null}
    </div>
  );
}

export interface NavBarProps {
  /** Logo click; default reloads the page. */
  onLogoClick?: () => void;
  homeHref?: string;
  theme?: ThemeId;
  onThemeChange?: (t: ThemeId) => void;
  showKeys?: boolean;
  onShowKeysChange?: (v: boolean) => void;
  page?: Page;
  defaultPage?: Page;
  onPageChange?: (p: Page) => void;
  lang?: Lang;
  defaultLang?: Lang;
  onLangChange?: (l: Lang) => void;
  /** Shows the keyboard-shortcuts button (desktop). */
  onShortcutsClick?: () => void;
  /** Shows the ? guided-tour button. */
  onHelp?: () => void;
  className?: string;
}

/** Wordmark, the page tabs with a sliding pill, EN/VI, the look menu, tour and shortcuts buttons. */
export function NavBar(props: NavBarProps) {
  const [lang, setLang] = useControlled<Lang>(props.lang, props.defaultLang || detectLang(), props.onLangChange);
  const [page, setPage] = useControlled<Page>(props.page, props.defaultPage || 'metronome', props.onPageChange);
  const s = t(lang);
  const listRef = useRef<HTMLElement>(null);
  const lookRef = useRef<HTMLDivElement>(null);
  const [ind, setInd] = useState<{ x: number; w: number } | null>(null);
  const [look, setLook] = useState(false);
  const measure = useCallback(() => {
    const el = listRef.current?.querySelector<HTMLElement>('[data-page="' + page + '"]');
    if (el) setInd({ x: el.offsetLeft, w: el.offsetWidth });
  }, [page, lang]);
  useLayoutEffect(measure, [measure]);
  useEffect(() => {
    window.addEventListener('resize', measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure, () => {});
    return () => window.removeEventListener('resize', measure);
  }, [measure]);
  function onKey(e: KeyboardEvent<HTMLElement>): void {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    const n = PAGES[(PAGES.indexOf(page) + d + PAGES.length) % PAGES.length]!;
    setPage(n);
    listRef.current?.querySelector<HTMLElement>('[data-page="' + n + '"]')?.focus();
  }
  return (
    <header className={cx('tt-nav', props.className)}>
      {/* the logo reloads the app (like F5); homeHref turns it into a plain link instead */}
      <Wordmark
        href={props.homeHref}
        size="md"
        className="tt-nav__logo"
        label={s.nav.reload}
        title={s.nav.reload}
        onClick={props.homeHref ? undefined : props.onLogoClick || (() => window.location.reload())}
      />
      <nav className="tt-nav__links" aria-label={s.nav.main} ref={listRef} role="tablist" onKeyDown={onKey}>
        {ind ? (
          <span
            className="tt-nav__ind"
            aria-hidden
            style={{ width: ind.w + 'px', transform: 'translateX(' + ind.x + 'px)' }}
          />
        ) : null}
        {PAGES.map((id) => {
          const on = page === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={on}
              tabIndex={on ? 0 : -1}
              data-page={id}
              aria-controls={'tt-page-' + id}
              className={cx('tt-nav__link', on && 'is-active')}
              onClick={() => setPage(id)}
            >
              <Icon name={PAGE_ICON[id]} size={18} />
              <span className="tt-nav__text">{s.nav[id]}</span>
            </button>
          );
        })}
      </nav>
      <div className="tt-nav__tools">
        <SegmentedControl<Lang>
          size="sm"
          label={s.nav.lang}
          value={lang}
          onChange={setLang}
          options={[
            { value: 'vi', label: 'VI' },
            { value: 'en', label: 'EN' },
          ]}
        />
        {props.onThemeChange ? (
          <div className="tt-nav__look" ref={lookRef}>
            <IconButton
              icon="palette"
              variant="outline"
              label={s.nav.look}
              active={look}
              aria-expanded={look}
              aria-haspopup="dialog"
              onClick={() => setLook(!look)}
            />
            {look ? (
              <LookMenu
                copy={s}
                anchor={lookRef}
                theme={props.theme || 'light'}
                onTheme={props.onThemeChange}
                keys={props.showKeys !== false}
                onKeys={props.onShowKeysChange}
                onClose={() => setLook(false)}
              />
            ) : null}
          </div>
        ) : null}
        {props.onHelp ? (
          <IconButton
            icon="help"
            variant="outline"
            label={s.nav.tour}
            className="tt-nav__help"
            onClick={props.onHelp}
          />
        ) : null}
        {props.onShortcutsClick ? (
          <IconButton
            icon="keyboard"
            variant="outline"
            label={s.nav.shortcuts}
            className="tt-nav__kbd"
            onClick={props.onShortcutsClick}
          />
        ) : null}
      </div>
    </header>
  );
}
