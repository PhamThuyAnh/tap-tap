import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { cx } from '@/lib/cx';
import { reducedMotion } from '@/lib/dom';
import { toBody } from '@/lib/portal';
import { useControlled } from '@/hooks/useControlled';
import { exportSheet, newId, sheetFromJson } from '@/data/sheetFile';
import { t } from '@/i18n';
import { type Lang, type Sheet } from '@/data/types';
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
  /* Metronome → Sheets: the metronome panel breaks into as many tiles as there are cards (laid out in the cards' own rows and
     columns), and each tile flies to its card, springs up a little past it and settles; then the real cards take over. */
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const morph = (ev: Event): void => {
      if ((ev as CustomEvent<string>).detail !== 'sheets') return;
      const list = listRef.current;
      if (!list || reducedMotion()) return;
      const src = document.querySelector<HTMLElement>('#tt-page-metronome .tt-metro');
      if (!src || !src.animate) return;
      const sr = src.getBoundingClientRect();
      if (!sr.width) return;
      const page = list.closest('.tt-app__page');
      const app = list.closest('.tt-app') || document.body;
      const shift = page
        ? page.getBoundingClientRect().left - app.getBoundingClientRect().left
        : 0; /* the page is still sliding in */
      const cards = Array.from(list.children)
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.bottom > 0 && r.top < window.innerHeight;
        })
        .slice(0, 16);
      if (!cards.length) return;
      const rects = cards.map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left - shift, y: r.top, w: r.width, h: r.height };
      });
      /* the cards' grid: columns = cards sharing the first row's top */
      const cols = rects.filter((r) => Math.abs(r.y - rects[0]!.y) < 4).length || 1;
      const rows = Math.ceil(rects.length / cols);
      const gap = 3;
      const tw = (sr.width - gap * (cols - 1)) / cols;
      const th = (sr.height - gap * (rows - 1)) / rows;
      const cs = getComputedStyle(src);
      const layer = document.createElement('div');
      layer.className = 'tt-morph';
      document.body.appendChild(layer);
      list.classList.add('is-morphing');
      let done = 0;
      const total = rects.length;
      rects.forEach((r, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x0 = sr.left + col * (tw + gap);
        const y0 = sr.top + row * (th + gap);
        const tile = document.createElement('div');
        tile.className = 'tt-morph__tile';
        tile.style.left = r.x + 'px';
        tile.style.top = r.y + 'px';
        tile.style.width = r.w + 'px';
        tile.style.height = r.h + 'px';
        layer.appendChild(tile);
        const sx = tw / r.w;
        const sy = th / r.h;
        const dx = x0 - r.x;
        const dy = y0 - r.y;
        const a = tile.animate(
          [
            {
              transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')',
              borderRadius: '4px',
              opacity: 1,
              offset: 0,
            },
            {
              transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx * 0.94 + ',' + sy * 0.94 + ')',
              borderRadius: '10px',
              opacity: 1,
              offset: 0.14,
            },
            { transform: 'translate(0px,-26px) scale(1.06,1.06)', borderRadius: '16px', opacity: 1, offset: 0.66 },
            { transform: 'translate(0px,6px) scale(0.985,0.985)', offset: 0.84 },
            { transform: 'translate(0px,-2px) scale(1.004,1.004)', offset: 0.93 },
            { transform: 'none', borderRadius: '16px', opacity: 1, offset: 1 },
          ],
          { duration: 760, delay: 60 + i * 42, easing: 'cubic-bezier(.33,0,.2,1)', fill: 'both' },
        );
        a.onfinish = () => {
          if (++done < total) return;
          list.classList.remove('is-morphing');
          const fade = layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' });
          fade.onfinish = () => layer.remove();
        };
      });
      /* a cracked-up copy of the panel's look: the tiles take its colours */
      layer.style.setProperty(
        '--morph-bg',
        cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' ? cs.backgroundColor : '',
      );
      setTimeout(
        () => {
          if (layer.parentNode) {
            list.classList.remove('is-morphing');
            layer.remove();
          }
        },
        60 + total * 42 + 1500,
      );
    };
    window.addEventListener('tt:page', morph);
    return () => window.removeEventListener('tt:page', morph);
  }, []);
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
        <div ref={listRef} className={cx('tt-lib__list', view === 'grid' && 'is-grid')}>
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
