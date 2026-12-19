import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppFooter } from '@/components/AppFooter/AppFooter';
import { AudioImport } from '@/components/AudioImport/AudioImport';
import { AppShell } from '@/components/AppShell/AppShell';
import { Dialog } from '@/components/Dialog/Dialog';
import { Metronome } from '@/components/Metronome/Metronome';
import { PageHeader } from '@/components/PageHeader/PageHeader';
import { SheetEditor } from '@/components/SheetEditor/SheetEditor';
import { SheetLibrary, uniqueTitle } from '@/components/SheetLibrary/SheetLibrary';
import { ShortcutBar } from '@/components/ShortcutBar/ShortcutBar';
import { loadSheets, saveSheet, saveSheets } from '@/data/db';
import { newId } from '@/data/sheetFile';
import { RETIRED_SAMPLES, SAMPLE_SHEETS } from '@/data/presets';
import { type EditorLayout, type EditorPanel, type Lang, type Page, type Sheet, type SheetData } from '@/data/types';
import { detectLang, isTouch } from '@/lib/dom';
import { t } from '@/i18n';
import { loadPrefs, savePrefs, type Prefs } from './prefs';

export const GITHUB_REPO = 'https://github.com/PhamThuyAnh/tap-tap';
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
export const BUILD_DATE: string = typeof __BUILD_DATE__ === 'string' ? __BUILD_DATE__ : '';

const DEFAULT_LAYOUT: EditorLayout = { a: 'staff', b: 'kit', c: 'grid' };

export function App() {
  const touch = isTouch();
  const [page, setPage] = useState<Page>('metronome');
  const [sheets, setSheetsState] = useState<Sheet[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const [notice, setNotice] = useState<{ key: number; title: string; message?: string }>();
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);

  useEffect(() => savePrefs(prefs), [prefs]);
  const setPref = <K extends keyof Prefs>(k: K, v: Prefs[K]): void => setPrefs((p) => ({ ...p, [k]: v }));
  const lang: Lang = prefs.lang || detectLang();
  const setLang = (v: Lang): void => setPref('lang', v);
  const c = t(lang).app;
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  /* the library: loaded once from IndexedDB (seeding the samples on first run), written back on every change */
  useEffect(() => {
    let alive = true;
    loadSheets(
      SAMPLE_SHEETS,
      undefined,
      typeof localStorage !== 'undefined' ? localStorage : null,
      RETIRED_SAMPLES,
    ).then(
      (list) => alive && setSheetsState(list),
      () => alive && setSheetsState([]),
    );
    return () => {
      alive = false;
    };
  }, []);
  const sheetsRef = useRef(sheets);
  sheetsRef.current = sheets;
  const setSheets = useCallback((next: Sheet[]): void => {
    setSheetsState(next);
    void saveSheets(next).catch(() => {});
  }, []);

  const list = sheets || [];
  const cur = open ? list.find((s) => s.id === open) : undefined;
  function create(): void {
    const now = new Date().toISOString();
    const id = 's' + Date.now().toString(36);
    setSheets([
      {
        id,
        title: c.untitled,
        bpm: 100,
        meter: '4/4',
        bars: 1,
        pattern: {},
        marks: {},
        repeats: [],
        created: now,
        updated: now,
      },
      ...list,
    ]);
    setOpen(id);
  }
  /* edits inside the editor: the in-memory list follows every change; IndexedDB is written 600 ms after the last edit */
  const onChange = (id: string, doc: SheetData): void => {
    setSheetsState((prev) => (prev ? prev.map((s) => (s.id === id ? { ...s, ...doc, id } : s)) : prev));
  };
  /* a draft from the Import audio page: first in the library, under a name no other sheet has; then the Sheets page
     shows it (a toast), or its editor for "Save & open". Writing the whole list also keeps the edits of an editor
     that was open there (they are in the list already, see onChange). */
  function saveAudio(doc: SheetData, openAfter: boolean): void {
    const all = sheetsRef.current || [];
    const now = new Date().toISOString();
    const s: Sheet = {
      ...doc,
      id: newId(),
      title: uniqueTitle(all, doc.title || c.untitled),
      created: now,
      updated: now,
    };
    setSheets([s, ...all]);
    setOpen(openAfter ? s.id : null);
    if (!openAfter) setNotice({ key: Date.now(), title: t(lang).audio.savedT, message: s.title });
    setPage('sheets');
  }
  const onSave = async (id: string, doc: SheetData): Promise<void> => {
    const sheet: Sheet = { ...doc, id };
    await saveSheet(sheet);
  };

  const footer = (l: Lang): ReactNode => (
    <AppFooter
      lang={l}
      author="Asher Phạm"
      year={2026}
      version={APP_VERSION}
      build={BUILD_DATE}
      loadHistory={() => import('virtual:changelog').then((m) => m.default)}
      links={[{ icon: 'branch', label: 'GitHub', href: GITHUB_REPO }]}
      repoUrl={GITHUB_REPO}
    />
  );
  return (
    <>
      <AppShell
        footer={footer}
        lang={lang}
        onLangChange={setLang}
        page={page}
        onPageChange={setPage}
        theme={prefs.theme}
        onThemeChange={(v) => setPref('theme', v)}
        showKeys={prefs.keys !== false}
        onShowKeysChange={(v) => setPref('keys', v)}
        onShortcutsClick={touch ? undefined : () => setHelp(true)}
        metronome={(l) => {
          const cc = t(l).app;
          return (
            <div className="app-metro tt-page--center">
              <PageHeader title={cc.metro} description={cc.mDesc} className="app-phead" />
              <Metronome lang={l} shortcuts={!touch && page === 'metronome' && !help} />
              {touch ? null : <ShortcutBar lang={l} />}
            </div>
          );
        }}
        sheets={(l) =>
          cur ? (
            <SheetEditor
              key={cur.id}
              lang={l}
              onSave={(d) => onSave(cur.id, d)}
              hiddenPanels={prefs.panels || []}
              onHiddenPanelsChange={(v: EditorPanel[]) => setPref('panels', v)}
              layout={prefs.layout || DEFAULT_LAYOUT}
              onLayoutChange={(v) => setPref('layout', v)}
              shortcuts={!touch && page === 'sheets' && !help}
              defaultSheet={cur}
              onBack={() => setOpen(null)}
              onChange={(doc) => onChange(cur.id, doc)}
            />
          ) : (
            <SheetLibrary
              lang={l}
              sheets={list}
              onSheetsChange={setSheets}
              onOpen={setOpen}
              onCreate={create}
              samples={SAMPLE_SHEETS}
              view={prefs.view || 'grid'}
              onViewChange={(v) => setPref('view', v)}
              notice={notice}
            />
          )
        }
        audio={(l) => (
          <div className="app-audio">
            <AudioImport lang={l} onSave={saveAudio} />
          </div>
        )}
      />
      <Dialog
        open={help}
        title={c.help}
        confirmLabel={c.ok}
        cancelLabel={c.close}
        onConfirm={() => setHelp(false)}
        onCancel={() => setHelp(false)}
      >
        <div className="app-help">
          <h3>{c.metro}</h3>
          <ShortcutBar lang={lang} context="metronome" />
          <h3>{c.editor}</h3>
          <ShortcutBar lang={lang} context="editor" />
        </div>
      </Dialog>
    </>
  );
}
