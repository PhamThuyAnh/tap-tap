import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { detectLang } from '@/lib/dom';
import { useControlled } from '@/hooks/useControlled';
import { claimPlayback } from '@/hooks/usePlaybackClaim';
import { t, type TourStep } from '@/i18n';
import { PAGES, type Lang, type Page, type ThemeId } from '@/data/types';
import { NavBar } from '../NavBar/NavBar';
import { Tour } from '../Tour/Tour';
import { Backdrop } from './Backdrop';
import { CursorTrail } from './CursorTrail';

type Slot = ReactNode | ((lang: Lang) => ReactNode);

export interface AppShellProps {
  /** false hides the ? tour button. */
  tour?: boolean;
  tourSteps?: TourStep[];
  /** Keep the browser's right-click menu (default: blocked except in text fields). */
  nativeContextMenu?: boolean;
  footer?: Slot;
  theme?: ThemeId;
  defaultTheme?: ThemeId;
  onThemeChange?: (t: ThemeId) => void;
  /** false leaves data-theme on <html> alone. */
  applyTheme?: boolean;
  /** false hides the palette button. */
  themes?: boolean;
  showKeys?: boolean;
  defaultShowKeys?: boolean;
  onShowKeysChange?: (v: boolean) => void;
  metronome: Slot;
  sheets: Slot;
  /** Import audio: a recording into a draft sheet. */
  audio: Slot;
  page?: Page;
  defaultPage?: Page;
  onPageChange?: (p: Page) => void;
  lang?: Lang;
  defaultLang?: Lang;
  onLangChange?: (l: Lang) => void;
  onShortcutsClick?: () => void;
  height?: string | number;
  className?: string;
}

/** NavBar + the pages (metronome, sheets, import audio) on a track that slides horizontally, over the backdrop and the cursor light. */
export function AppShell(props: AppShellProps) {
  const [lang, setLang] = useControlled<Lang>(props.lang, props.defaultLang || detectLang(), props.onLangChange);
  const [page, setPage] = useControlled<Page>(props.page, props.defaultPage || 'metronome', props.onPageChange);
  const [theme, setTheme] = useControlled<ThemeId>(props.theme, props.defaultTheme || 'light', props.onThemeChange);
  const [keys, setKeys] = useControlled<boolean>(
    props.showKeys,
    props.defaultShowKeys !== false,
    props.onShowKeysChange,
  );
  const [tour, setTour] = useState(false);
  /* switching page stops whatever is playing (metronome or a sheet) */
  const firstPage = useRef(true);
  useEffect(() => {
    if (firstPage.current) {
      firstPage.current = false;
      return;
    }
    claimPlayback('*');
    try {
      window.dispatchEvent(new CustomEvent('tt:page', { detail: page }));
    } catch {
      /* old browsers */
    }
  }, [page]);
  /* no browser context menu in the app: right-click only does something where a feature uses it (pads, staff notes);
     text fields keep the native menu so copy and paste still work */
  useEffect(() => {
    if (props.nativeContextMenu) return;
    const block = (e: MouseEvent): void => {
      const el = e.target as Element | null;
      if (el && el.closest && el.closest('input, textarea, [contenteditable="true"], [contenteditable=""]')) return;
      e.preventDefault();
    };
    document.addEventListener('contextmenu', block);
    return () => document.removeEventListener('contextmenu', block);
  }, [props.nativeContextMenu]);
  /* --u: one UI scale for the small parts (nav, bars, buttons, footer), from the window against a 1440×900 design, 0.85–1.75 */
  useEffect(() => {
    const upd = (): void => {
      const u = Math.max(0.85, Math.min(1.75, Math.min(window.innerWidth / 1440, window.innerHeight / 900)));
      document.documentElement.style.setProperty('--u', u.toFixed(3));
    };
    upd();
    window.addEventListener('resize', upd);
    return () => window.removeEventListener('resize', upd);
  }, []);
  useEffect(() => {
    if (props.applyTheme === false) return;
    const root = document.documentElement;
    root.classList.add('tt-theme-switching');
    root.setAttribute('data-theme', theme);
    const id = requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('tt-theme-switching')));
    return () => cancelAnimationFrame(id);
  }, [theme]);
  const idx = Math.max(0, PAGES.indexOf(page));
  const slot = (id: Page, content: Slot, i: number): ReactNode => {
    const hidden = i !== idx;
    return (
      <section
        id={'tt-page-' + id}
        role="tabpanel"
        className="tt-app__page"
        aria-hidden={hidden || undefined}
        // @ts-expect-error React 18 does not know the inert attribute yet; an empty string sets it
        inert={hidden ? '' : undefined}
      >
        <div className="tt-app__inner">{typeof content === 'function' ? content(lang) : content}</div>
      </section>
    );
  };
  const steps = (props.tourSteps || t(lang).tourSteps).filter((st) => st.page === '*' || st.page === page);
  return (
    <div
      className={cx('tt-app', !keys && 'tt-keys-off', props.className)}
      style={props.height ? { height: props.height } : undefined}
    >
      <div className="tt-app__decor" aria-hidden>
        <Backdrop />
        <CursorTrail />
      </div>
      {tour ? <Tour key={'tour-' + page} lang={lang} steps={steps} onClose={() => setTour(false)} /> : null}
      <NavBar
        lang={lang}
        onLangChange={setLang}
        page={page}
        onPageChange={setPage}
        onShortcutsClick={props.onShortcutsClick}
        onHelp={props.tour === false ? undefined : () => setTour(true)}
        theme={theme}
        onThemeChange={props.themes === false ? undefined : setTheme}
        showKeys={keys}
        onShowKeysChange={setKeys}
      />
      <div className="tt-app__viewport">
        <div
          className="tt-app__track"
          style={
            {
              '--pages': PAGES.length,
              transform: 'translateX(' + (-100 / PAGES.length) * idx + '%)',
            } as React.CSSProperties
          }
        >
          {slot('metronome', props.metronome, 0)}
          {slot('sheets', props.sheets, 1)}
          {slot('audio', props.audio, 2)}
        </div>
      </div>
      {props.footer ? (typeof props.footer === 'function' ? props.footer(lang) : props.footer) : null}
    </div>
  );
}
