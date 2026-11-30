import { isThemeId } from '@/components/NavBar/NavBar';
import { type LibraryView } from '@/components/SheetLibrary/SheetLibrary';
import { media } from '@/lib/dom';
import { type EditorLayout, type EditorPanel, type Lang, type ThemeId } from '@/data/types';

/* UI preferences live in localStorage (tiny, synchronous — the theme is applied before the first paint from
   index.html); the sheets themselves live in IndexedDB (see data/db.ts). */
export const PREFS_KEY = 'taptap.prefs.v1';

export interface Prefs {
  theme: ThemeId;
  /** keycaps and the shortcut bar */
  keys: boolean;
  panels?: EditorPanel[];
  layout?: EditorLayout;
  /** sheet library as a list or a grid */
  view?: LibraryView;
  /** UI language; unset = follow the browser */
  lang?: Lang;
}

const PANELS: EditorPanel[] = ['grid', 'staff', 'kit'];

export function defaultTheme(): ThemeId {
  return media('(prefers-color-scheme: dark)') ? 'dark' : 'light';
}

export function loadPrefs(storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null): Prefs {
  const out: Prefs = { theme: defaultTheme(), keys: true };
  if (!storage) return out;
  try {
    const p = JSON.parse(storage.getItem(PREFS_KEY) || 'null') as Partial<Prefs> | null;
    if (!p || typeof p !== 'object') return out;
    if (isThemeId(p.theme)) out.theme = p.theme;
    if (typeof p.keys === 'boolean') out.keys = p.keys;
    if (p.view === 'list' || p.view === 'grid') out.view = p.view;
    if (p.lang === 'en' || p.lang === 'vi') out.lang = p.lang;
    if (Array.isArray(p.panels))
      out.panels = p.panels.filter((x): x is EditorPanel => PANELS.includes(x as EditorPanel));
    if (
      p.layout &&
      typeof p.layout === 'object' &&
      PANELS.includes(p.layout.a) &&
      PANELS.includes(p.layout.b) &&
      PANELS.includes(p.layout.c)
    )
      out.layout = p.layout;
  } catch {
    /* unreadable prefs: defaults */
  }
  return out;
}

export function savePrefs(
  p: Prefs,
  storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null,
): void {
  try {
    storage?.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable or full */
  }
}
