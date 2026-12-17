import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { cx } from '@/lib/cx';
import { toBody } from '@/lib/portal';
import { useControlled } from '@/hooks/useControlled';
import { exportSheet, newId, sheetFromJson } from '@/data/sheetFile';
import { t } from '@/i18n';
import { type Lang, type Sheet, type SheetData } from '@/data/types';
import { AudioImport } from '../AudioImport/AudioImport';
import { Button } from '../Button/Button';
import { Dialog } from '../Dialog/Dialog';
import { IconButton } from '../IconButton/IconButton';
import { PageHeader } from '../PageHeader/PageHeader';
import { SegmentedControl } from '../SegmentedControl/SegmentedControl';
import { SheetCard } from '../SheetCard/SheetCard';
import { TextField } from '../TextField/TextField';
import { Toast } from '../Toast/Toast';

export type LibraryView = 'list' | 'grid';

export interface SheetLibraryProps {
  /** Sample sheets that "Restore sample sheets" puts back. */
  samples?: readonly Sheet[];
  onRestoreSamples?: () => void;
  sheets?: Sheet[];
  defaultSheets?: Sheet[];
  onSheetsChange?: (s: Sheet[]) => void;
  onOpen?: (id: string) => void;
  onCreate?: () => void;
  view?: LibraryView;
  defaultView?: LibraryView;
  onViewChange?: (v: LibraryView) => void;
  lang?: Lang;
  inlineDialogs?: boolean;
  className?: string;
}

interface ToastState {
  tone: 'success' | 'danger';
  title: string;
  message?: string;
}

/** The Sheets page: header with Import / New sheet, the cards (list or grid), rename / delete / restore dialogs. */
export function SheetLibrary(props: SheetLibraryProps) {
  const lang = props.lang || 'en';
  const c = t(lang).library;
  const [sheets, update] = useControlled<Sheet[]>(props.sheets, props.defaultSheets || [], props.onSheetsChange);
  const [del, setDel] = useState<Sheet | null>(null);
  const [ren, setRen] = useState<Sheet | null>(null);
  const [name, setName] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);
  const [restoreAsk, setRestoreAsk] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const toastT = useRef<ReturnType<typeof setTimeout>>();
  const now = (): string => new Date().toISOString();
  function say(st: ToastState): void {
    setToast(st);
    clearTimeout(toastT.current);
    toastT.current = setTimeout(() => setToast(null), 4000);
  }
  useEffect(() => () => clearTimeout(toastT.current), []);
  const [view, setView] = useControlled<LibraryView>(props.view, props.defaultView || 'grid', props.onViewChange);
  /* an imported sheet never takes an existing name: "Groove" → "Groove (1)" → "Groove (2)" … */
  function uniqueTitle(title: string): string {
    const names = new Set(sheets.map((x) => x.title));
    if (!names.has(title)) return title;
    for (let k = 1; ; k++) if (!names.has(title + ' (' + k + ')')) return title + ' (' + k + ')';
  }
  function onFile(e: ChangeEvent<HTMLInputElement>): void {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (!/\.taptap\.json$/i.test(f.name)) {
      say({ tone: 'danger', title: c.extT, message: c.extM });
      return;
    }
    const r = new FileReader();
    r.onload = () => {
      try {
        const data = sheetFromJson(String(r.result));
        const s: Sheet = {
          ...data,
          id: newId(),
          title: uniqueTitle(data.title || c.untitled),
          created: data.created || now(),
          updated: now(),
        };
        update([s, ...sheets]);
        say({ tone: 'success', title: c.okT, message: s.title });
      } catch {
        say({ tone: 'danger', title: c.errT, message: c.errM });
      }
    };
    r.onerror = () => say({ tone: 'danger', title: c.errT, message: c.errM });
    r.readAsText(f);
  }
  /* a draft from "Import audio": first in the library, under a name no other sheet has; opened if asked */
  function saveAudio(doc: SheetData, openAfter: boolean): void {
    const s: Sheet = {
      ...doc,
      id: newId(),
      title: uniqueTitle(doc.title || c.untitled),
      created: now(),
      updated: now(),
    };
    update([s, ...sheets]);
    setAudioOpen(false);
    say({ tone: 'success', title: t(lang).audio.savedT, message: s.title });
    if (openAfter) props.onOpen?.(s.id);
  }
  function create(): void {
    if (props.onCreate) {
      props.onCreate();
      return;
    }
    const s: Sheet = {
      id: newId(),
      title: c.untitled,
      bpm: 100,
      meter: '4/4',
      bars: 1,
      pattern: {},
      marks: {},
      repeats: [],
      created: now(),
      updated: now(),
    };
    update([s, ...sheets]);
  }
  const samples = props.samples || [];
  return (
    <div className={cx('tt-lib', props.className)}>
      <PageHeader
        title={c.title}
        description={c.sub}
        actions={
          <>
            <SegmentedControl<LibraryView>
              className="tt-lib__view"
              label={c.view}
              value={view}
              onChange={setView}
              options={[
                { value: 'list', icon: 'list', label: c.list },
                { value: 'grid', icon: 'grid', label: c.grid },
              ]}
            />
            <Button
              variant="secondary"
              icon="wave"
              className="tt-lib__audio"
              title={t(lang).audio.openTip}
              onClick={() => setAudioOpen(true)}
            >
              {t(lang).audio.open}
            </Button>
            <Button variant="secondary" icon="upload" onClick={() => fileRef.current?.click()}>
              {c.imp}
            </Button>
            {samples.length ? (
              <IconButton
                icon="restore"
                variant="outline"
                label={c.restore}
                className="tt-lib__restore"
                onClick={() => setRestoreAsk(true)}
              />
            ) : null}
            <Button variant="primary" icon="plus" onClick={create}>
              {c.create}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              title=".taptap.json"
              className="tt-sr"
              tabIndex={-1}
              aria-hidden
              onChange={onFile}
            />
          </>
        }
      />
      {sheets.length ? (
        <div className={cx('tt-lib__list', view === 'grid' && 'is-grid')}>
          {sheets.map((s) => (
            <SheetCard
              key={s.id}
              lang={lang}
              className={view === 'grid' ? 'tt-scard--grid' : undefined}
              title={s.title}
              bpm={s.bpm}
              timeSignature={s.meter}
              bars={s.bars}
              created={s.created}
              updated={s.updated}
              pattern={s.pattern}
              onOpen={() => props.onOpen?.(s.id)}
              onRename={() => {
                setName(s.title);
                setRen(s);
              }}
              onDuplicate={() => {
                const cp: Sheet = { ...s, id: newId(), title: s.title + c.copy, created: now(), updated: now() };
                const i = sheets.indexOf(s);
                const n = sheets.slice();
                n.splice(i + 1, 0, cp);
                update(n);
              }}
              onExport={() => exportSheet(s)}
              onDelete={() => setDel(s)}
            />
          ))}
        </div>
      ) : (
        <div className="tt-lib__empty">
          <p>{c.empty}</p>
          <Button variant="ghost" iconRight="arrow-right" onClick={create}>
            {c.emptyCta}
          </Button>
        </div>
      )}
      {toast
        ? toBody(
            <div className="tt-lib__toast">
              <Toast
                tone={toast.tone}
                title={toast.title}
                message={toast.message}
                closeLabel={c.close}
                onClose={() => setToast(null)}
              />
            </div>,
            props.inlineDialogs,
          )
        : null}
      <AudioImport
        open={audioOpen}
        lang={lang}
        inline={props.inlineDialogs}
        onCancel={() => setAudioOpen(false)}
        onSave={saveAudio}
      />
      <Dialog
        open={!!del}
        tone="danger"
        inline={props.inlineDialogs}
        title={del ? c.delTitle.replace('{n}', del.title) : ''}
        confirmLabel={c.del}
        confirmIcon="trash"
        cancelLabel={c.cancel}
        onCancel={() => setDel(null)}
        onConfirm={() => {
          const d = del;
          update(sheets.filter((x) => x !== d));
          setDel(null);
        }}
      >
        <p>{c.delBody}</p>
      </Dialog>
      {/* restore the sample sheets to how they shipped: changed or deleted samples come back, the user's own sheets are untouched */}
      <Dialog
        open={restoreAsk}
        inline={props.inlineDialogs}
        title={c.restoreTitle}
        confirmLabel={c.restoreGo}
        confirmIcon="restore"
        cancelLabel={c.cancel}
        onCancel={() => setRestoreAsk(false)}
        onConfirm={() => {
          const ids = new Set(samples.map((x) => x.id));
          const fresh = samples.map((x) => JSON.parse(JSON.stringify(x)) as Sheet);
          update(fresh.concat(sheets.filter((x) => !ids.has(x.id))));
          setRestoreAsk(false);
          say({ tone: 'success', title: c.restoredT.replace('{n}', String(samples.length)) });
          props.onRestoreSamples?.();
        }}
      >
        <div className="tt-dialog__lines">
          <p>{c.restoreBody1}</p>
          <p>{c.restoreBody2}</p>
        </div>
      </Dialog>
      <Dialog
        open={!!ren}
        inline={props.inlineDialogs}
        title={c.renTitle}
        confirmLabel={c.save}
        cancelLabel={c.cancel}
        onCancel={() => setRen(null)}
        onConfirm={() => {
          const v = name.trim();
          if (!v) return;
          const r = ren;
          update(sheets.map((x) => (x === r ? { ...x, title: v, updated: now() } : x)));
          setRen(null);
        }}
      >
        <TextField
          label={c.name}
          value={name}
          maxLength={80}
          error={name.trim() ? undefined : c.nameErr}
          onChange={(e) => setName(e.target.value)}
        />
      </Dialog>
    </div>
  );
}
