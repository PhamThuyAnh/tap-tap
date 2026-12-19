import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as RKeyboardEvent,
  type PointerEvent as RPointerEvent,
  type ReactNode,
} from 'react';
import { cx } from '@/lib/cx';
import { isTyping, KEY_REDO, KEY_UNDO } from '@/lib/dom';
import { toBody } from '@/lib/portal';
import { useControlled } from '@/hooks/useControlled';
import { usePlaybackClaim } from '@/hooks/usePlaybackClaim';
import { useTempoPress } from '@/hooks/useTempoPress';
import { atAudioTime, audioReady } from '@/audio/context';
import { startClock } from '@/audio/clock';
import { kitSound } from '@/audio/drums';
import { M_SETS, tone } from '@/audio/tone';
import {
  ARTIC,
  articFits,
  BPM_MAX,
  BPM_MIN,
  clampBpm,
  countLabel,
  DRUM_KEYS,
  laneById,
  LANES,
  meterGrid,
  PAIR,
  resolvePattern,
} from '@/data/lanes';
import { exportSheet } from '@/data/sheetFile';
import { t } from '@/i18n';
import {
  type Articulation,
  type BarsPerLine,
  type DrumMarks,
  type DrumPattern,
  type EditorLayout,
  type EditorPanel,
  type Lang,
  type Meter,
  type SheetData,
} from '@/data/types';
import { Badge } from '../Badge/Badge';
import { Button } from '../Button/Button';
import { Dialog } from '../Dialog/Dialog';
import { DrumKit } from '../DrumKit/DrumKit';
import { DrumPadGrid } from '../DrumPadGrid/DrumPadGrid';
import { NoteMenu, type NoteMenuItem } from '../DrumPadGrid/NoteMenu';
import { DrumStaff } from '../DrumStaff/DrumStaff';
import { Icon } from '../Icon/Icon';
import { IconButton } from '../IconButton/IconButton';
import { PlayButton } from '../PlayButton/PlayButton';
import { SegmentedControl } from '../SegmentedControl/SegmentedControl';
import { Switch } from '../Switch/Switch';

export interface SheetEditorProps {
  /** Persist the sheet; called 600ms after the last edit. Resolve to show the Saved toast, reject to show the error. */
  onSave?: (doc: SheetData) => void | Promise<void>;
  layout?: EditorLayout;
  defaultLayout?: EditorLayout;
  onLayoutChange?: (l: EditorLayout) => void;
  hiddenPanels?: EditorPanel[];
  defaultHiddenPanels?: EditorPanel[];
  onHiddenPanelsChange?: (p: EditorPanel[]) => void;
  defaultSheet?: Partial<SheetData>;
  onChange?: (s: SheetData) => void;
  onBack?: () => void;
  lang?: Lang;
  shortcuts?: boolean;
  mute?: boolean;
  className?: string;
}

interface Hist {
  past: SheetData[];
  doc: SheetData;
  future: SheetData[];
}
type Mode = 'read' | 'tri' | 'side' | 'sp' | 'staff' | 'pads' | 'kit' | 'none';
interface Sizes {
  bw: number;
  staff: [number, number];
  grid: [number, number];
  kit: [number, number];
}
interface Live {
  sideW?: number;
  padsW?: number;
  topF?: number;
}
type SplitKey = 'sideW' | 'padsW' | 'topF';
interface MenuState {
  lane: string;
  step: number;
  x: number;
  y: number;
}
interface PanelOpt {
  cls?: string;
  style?: CSSProperties;
  float?: ReactNode;
}

const DEFAULT_LAYOUT: EditorLayout = { a: 'staff', b: 'kit', c: 'grid' };
const FOLD: Record<
  EditorPanel,
  ['chevron-left' | 'chevron-right' | 'chevron-down', 'chevron-left' | 'chevron-right' | 'chevron-up']
> = {
  staff: ['chevron-left', 'chevron-right'],
  kit: ['chevron-right', 'chevron-left'],
  grid: ['chevron-down', 'chevron-up'],
};

/** The sheet editor: sticky head (file row + tools row) over staff / drum kit / pads in the layout the shown sections decide. */
export function SheetEditor(props: SheetEditorProps) {
  const lang = props.lang || 'en';
  const c = t(lang).editor;
  const init: SheetData = {
    title: 'Untitled sheet',
    bpm: 100,
    meter: '4/4',
    bars: 1,
    pattern: {},
    marks: {},
    repeats: [],
    ...(props.defaultSheet || {}),
  };
  const [hist, setHist] = useState<Hist>({ past: [], doc: init, future: [] });
  const lastBpl = useRef<number | null>(null);
  const clickRef = useRef(false);
  const [rec, setRec] = useState(false);
  const recRef = useRef(false);
  recRef.current = rec;
  const clockRef = useRef({ step: 0, t: 0, ms: 0, tot: 1 });
  const [menu, setMenu] = useState<MenuState | null>(null);
  const menuLane = useRef<string | null>(null);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [head, setHead] = useState<number | null>(null);
  const [reading, setReading] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [pulse, setPulse] = useState<{ id: string | null; n: number }>({ id: null, n: 0 });
  const [hiddenP, setHiddenP] = useControlled<EditorPanel[]>(
    props.hiddenPanels,
    props.defaultHiddenPanels || [],
    props.onHiddenPanelsChange,
  );
  const [layout, setLayout] = useControlled<EditorLayout>(
    props.layout,
    props.defaultLayout || DEFAULT_LAYOUT,
    props.onLayoutChange,
  );
  const [dropOver, setDropOver] = useState<EditorPanel | null>(null);
  /* measurements: the sticky head, the room under it (TH), and the size of each section's content box */
  const rootRef = useRef<HTMLDivElement>(null);
  const [topH, setTopH] = useState(480);
  const [, setHeadH] = useState(120);
  const [sizes, setSizes] = useState<Sizes>({ bw: 1200, staff: [800, 400], grid: [1000, 300], kit: [440, 400] });
  const [staffFit, setStaffFit] = useState(2);
  const [live, setLive] = useState<Live | null>(null);
  const liveRef = useRef<Live | null>(null);
  const [staffStart, setStaffStart] = useState(0);
  const [padStart, setPadStart] = useState(0);
  const doc = hist.doc;
  const g = meterGrid(doc.meter);
  const perBar = g.beats * g.spb;
  const shortcuts = props.shortcuts !== false;
  function commit(patch: Partial<SheetData>): void {
    setHist((st) => {
      const next: SheetData = { ...st.doc, ...patch, updated: new Date().toISOString() };
      return { past: st.past.concat([st.doc]).slice(-100), doc: next, future: [] };
    });
  }
  function undo(): void {
    setHist((st) =>
      st.past.length
        ? { past: st.past.slice(0, -1), doc: st.past[st.past.length - 1]!, future: [st.doc].concat(st.future) }
        : st,
    );
  }
  function redo(): void {
    setHist((st) =>
      st.future.length ? { past: st.past.concat([st.doc]), doc: st.future[0]!, future: st.future.slice(1) } : st,
    );
  }
  const docRef = useRef(doc);
  docRef.current = doc;
  const tempoPress = useTempoPress((n) => {
    const cur = docRef.current.bpm;
    const nb = clampBpm(cur + n);
    if (nb !== cur) commit({ bpm: nb });
  });
  const L = layout;
  const layoutRef = useRef(L);
  layoutRef.current = L;
  const setL = (patch: Partial<EditorLayout>): void => setLayout({ ...layoutRef.current, ...patch });
  clickRef.current = !!L.click;
  const api = useRef({
    undo,
    redo,
    playing,
    setPlaying,
    fromStart: () => {},
    modal: false,
    reading,
    hit: (_l: string, _m?: Articulation) => {},
    rec: () => {},
    click: () => {},
  });
  api.current = {
    undo,
    redo,
    playing,
    setPlaying,
    fromStart: playFromStart,
    modal: confirmClear || !!menu,
    reading,
    hit: (l, m) => hitKit(l, m, true),
    rec: toggleRec,
    click: () => setL({ click: !L.click }),
  };
  /* report every change (edits, undo, redo) after render so the app can save it;
     onSave(doc) is called 600ms after the last edit; when it resolves a small toast says the sheet is saved */
  /* the document the editor opened with: the first render (and StrictMode's replayed effects) never count as an edit */
  const firstDoc = useRef(init);
  const [save, setSave] = useState<'saved' | 'saving' | 'error'>('saved');
  const saveT = useRef<ReturnType<typeof setTimeout>>();
  const [sToast, setSToast] = useState<{ ok: boolean; n: number } | null>(null);
  useEffect(() => {
    if (doc === firstDoc.current) return;
    props.onChange?.(doc);
    if (!props.onSave) return;
    setSave('saving');
    clearTimeout(saveT.current);
    saveT.current = setTimeout(() => {
      Promise.resolve()
        .then(() => props.onSave?.(docRef.current))
        .then(
          () => {
            setSave('saved');
            setSToast({ ok: true, n: Date.now() });
          },
          () => {
            setSave('error');
            setSToast({ ok: false, n: Date.now() });
          },
        );
    }, 600);
  }, [doc]);
  useEffect(() => () => clearTimeout(saveT.current), []);
  useEffect(() => {
    if (!sToast) return;
    const id = setTimeout(() => setSToast(null), sToast.ok ? 1800 : 6000);
    return () => clearTimeout(id);
  }, [sToast && sToast.n]);
  const epid = useRef('sheet-' + Math.random().toString(36).slice(2)).current;
  usePlaybackClaim(epid, playing, () => {
    if (api.current.playing) {
      if (recRef.current) setRec(false);
      setPlaying(false);
    }
  });
  /* playback */
  const cursorRef = useRef(0);
  cursorRef.current = cursor;
  const headRef = useRef<number | null>(null);
  useEffect(() => {
    if (!playing) {
      if (recRef.current) setRec(false);
      if (headRef.current != null) {
        setCursor(headRef.current);
        headRef.current = null;
      }
      setHead(null);
      return;
    }
    const d0 = docRef.current;
    const g0 = meterGrid(d0.meter);
    let step = Math.min(cursorRef.current, g0.beats * g0.spb * d0.bars - 1) || 0;
    let stopped = false;
    let stop: (() => void) | null = null;
    const uiT: ReturnType<typeof setTimeout>[] = [];
    function onStep(_n: number, when: number, skipped: number): void {
      step += skipped; /* steps the clock dropped after a stall: stay on the grid */
      const d = docRef.current;
      const gg = meterGrid(d.meter);
      const pb = gg.beats * gg.spb;
      const tot = pb * d.bars;
      if (step >= tot) step = 0;
      const res = resolvePattern(d, pb);
      const here = step;
      const msStep = 60000 / d.bpm / gg.spb;
      if (!props.mute)
        Object.keys(res.pattern).forEach((lane) => {
          if (res.pattern[lane]!.includes(here)) kitSound(lane, res.marks[lane + ':' + here], when);
        });
      /* a click on every beat while recording or with the metronome on (stronger on beat 1) */
      if ((recRef.current || clickRef.current) && !props.mute && here % gg.spb === 0)
        tone(here % pb === 0 ? M_SETS.click.acc : M_SETS.click.beat, here % pb === 0 ? 0.62 : 0.4, when);
      /* playhead and the recording clock move when the step is heard */
      uiT.push(
        atAudioTime(when, () => {
          if (stopped) return;
          setHead(here);
          headRef.current = here;
          clockRef.current = { step: here, t: performance.now(), ms: msStep, tot };
        }),
      );
      if (uiT.length > 128) uiT.splice(0, uiT.length - 128);
      step++;
    }
    const go = (): void => {
      if (!stopped)
        stop = startClock(() => {
          const d = docRef.current;
          return 60 / d.bpm / meterGrid(d.meter).spb;
        }, onStep);
    };
    if (props.mute) go();
    else void audioReady().then(go);
    return () => {
      stopped = true;
      if (stop) stop();
      uiT.forEach(clearTimeout);
    };
  }, [playing]);
  /* keyboard: Space play/stop, Ctrl/Cmd+Z undo, Ctrl+Y or Cmd+Shift+Z redo, R record, M click, drum keys */
  useEffect(() => {
    if (!shortcuts) return;
    const onKey = (e: KeyboardEvent): void => {
      if (isTyping(e.target)) return;
      const A = api.current;
      const mod = e.ctrlKey || e.metaKey;
      if (A.modal) return;
      if (mod && e.code === 'KeyZ') {
        e.preventDefault();
        if (e.shiftKey) A.redo();
        else A.undo();
        return;
      }
      if (mod && e.code === 'KeyY') {
        e.preventDefault();
        A.redo();
        return;
      }
      if (!mod && !e.altKey && e.code === 'KeyR' && !A.reading) {
        e.preventDefault();
        A.rec();
        return;
      }
      if (!mod && !e.altKey && e.code === 'KeyM') {
        e.preventDefault();
        A.click();
        return;
      }
      const dk = !mod && !e.altKey ? DRUM_KEYS[e.code] : undefined;
      if (dk) {
        if (!e.repeat && !A.reading) {
          e.preventDefault();
          A.hit(dk[0], dk[1]);
        }
        return;
      }
      if (!mod && !e.altKey && e.code === 'Space' && !e.repeat) {
        const el = e.target as Element | null;
        if (el && el.closest && el.closest('.tt-grid, .tt-kit')) return;
        e.preventDefault();
        if (e.shiftKey) A.fromStart();
        else A.setPlaying(!A.playing);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shortcuts]);
  const res = resolvePattern(doc, perBar);
  const litLanes = head == null ? [] : Object.keys(res.pattern).filter((l) => res.pattern[l]!.includes(head));
  /* Play from the start: cursor to bar 1 and (re)start playback there — also while playing (Shift+Space) */
  function playFromStart(): void {
    headRef.current = null;
    setCursor(0);
    cursorRef.current = 0;
    if (playing) {
      setPlaying(false);
      setTimeout(() => {
        cursorRef.current = 0;
        setPlaying(true);
      }, 40);
    } else setPlaying(true);
  }
  /* Record: playback runs from the cursor with a click; every drum played on the kit (click or key) is written at the
     step nearest to when it was played. Not recording: the kit just sounds. A whole take is one undo step. */
  function toggleRec(): void {
    if (reading) return;
    if (rec) {
      setRec(false);
      setPlaying(false);
      return;
    }
    commit({});
    setRec(true);
    if (!playing) setPlaying(true);
  }
  function recordHit(lane: string, mark?: Articulation): void {
    const C = clockRef.current;
    if (!C.ms) return;
    const q = (C.step + Math.round((performance.now() - C.t) / C.ms)) % C.tot;
    setHist((st) => {
      const d = st.doc;
      const gg = meterGrid(d.meter);
      const pb2 = gg.beats * gg.spb;
      if ((d.repeats || []).includes(Math.floor(q / pb2))) return st;
      const p: DrumPattern = { ...d.pattern };
      const list = (p[lane] || []).slice();
      if (!list.includes(q)) list.push(q);
      p[lane] = list.sort((a, b) => a - b);
      let m = d.marks;
      if (mark && articFits(mark, lane)) m = { ...m, [lane + ':' + q]: mark };
      return { past: st.past, doc: { ...d, pattern: p, marks: m, updated: new Date().toISOString() }, future: [] };
    });
  }
  function hitKit(lane: string, forced?: Articulation, fromKey?: boolean): void {
    if (rec) recordHit(lane, forced);
    if (fromKey) {
      if (!props.mute) kitSound(lane, forced === 'open' ? 'open' : undefined);
      setPulse((s) => ({ id: lane, n: s.n + 1 }));
    }
  }
  /* staff clicks: toggle that drum at that step (same rules as a pad) */
  function toggleAt(lane: string, i: number): void {
    if (doc.repeats.includes(Math.floor(i / perBar))) {
      setCursor(i);
      return;
    }
    const list = (doc.pattern[lane] || []).slice();
    const at = list.indexOf(i);
    const key = lane + ':' + i;
    const p: DrumPattern = { ...doc.pattern };
    let m = doc.marks;
    if (at >= 0) {
      list.splice(at, 1);
      if (m[key]) {
        m = { ...m };
        delete m[key];
      }
    } else list.push(i);
    p[lane] = list.sort((a, b) => a - b);
    commit({ pattern: p, marks: m });
    setCursor(i);
    if (list.includes(i) && !props.mute) kitSound(lane, m[key]);
  }
  /* right-click menu: how to play this note (only what fits the drum) */
  function openMenu(lane: string, step: number, x: number, y: number): void {
    if (reading || doc.repeats.includes(Math.floor(step / perBar))) return;
    setCursor(step);
    setMenu({ lane, step, x, y });
  }
  function applyMark(lane: string, i: number, id: string): void {
    lane = menuLane.current || lane;
    if (id === 'swap') {
      const other = PAIR[lane]!;
      const p2: DrumPattern = { ...doc.pattern };
      const m2: DrumMarks = { ...doc.marks };
      p2[lane] = (p2[lane] || []).filter((s) => s !== i);
      p2[other] = (p2[other] || [])
        .filter((s) => s !== i)
        .concat([i])
        .sort((a, b) => a - b);
      const mk2 = m2[lane + ':' + i];
      delete m2[lane + ':' + i];
      if (mk2 && (mk2 === 'accent' || articFits(mk2, other))) m2[other + ':' + i] = mk2;
      commit({ pattern: p2, marks: m2 });
      if (!props.mute) kitSound(other, m2[other + ':' + i]);
      return;
    }
    const list = (doc.pattern[lane] || []).slice();
    const at = list.indexOf(i);
    const key = lane + ':' + i;
    const p: DrumPattern = { ...doc.pattern };
    const m: DrumMarks = { ...doc.marks };
    if (id === 'remove') {
      if (at >= 0) list.splice(at, 1);
      delete m[key];
    } else {
      if (at < 0) list.push(i);
      if (id === 'normal' || id === 'closed') delete m[key];
      else m[key] = id as Articulation;
    }
    p[lane] = list.sort((a, b) => a - b);
    commit({ pattern: p, marks: m });
    if (id !== 'remove' && !props.mute) kitSound(lane, m[key]);
  }
  function menuItems(lane: string, i: number): NoteMenuItem[] {
    if (PAIR[lane] && !(doc.pattern[lane] || []).includes(i) && (doc.pattern[PAIR[lane]!] || []).includes(i))
      lane = PAIR[lane]!;
    menuLane.current = lane;
    const on = (doc.pattern[lane] || []).includes(i);
    const mk = on ? doc.marks[lane + ':' + i] : null;
    const items: NoteMenuItem[] = [];
    if (lane === 'hihat') {
      items.push({ id: 'closed', label: c.mm.closed, glyph: '×', key: 'C', on: on && !mk });
      items.push({ id: 'open', label: c.mm.open, glyph: 'OH', key: 'O', on: mk === 'open' });
    } else items.push({ id: 'normal', label: c.mm.normal, glyph: '●', key: 'N', on: on && !mk });
    items.push({ id: 'accent', label: c.mm.accent, glyph: '>', key: 'A', on: mk === 'accent' });
    if (articFits('ghost', lane))
      items.push({ id: 'ghost', label: c.mm.ghost, glyph: 'G', key: 'G', on: mk === 'ghost' });
    if (articFits('flam', lane)) items.push({ id: 'flam', label: c.mm.flam, glyph: 'F', key: 'F', on: mk === 'flam' });
    if (lane === 'ride' || lane === 'ridebell')
      items.push({
        id: 'swap',
        label: lane === 'ride' ? c.mm.toBell : c.mm.toRide,
        glyph: lane === 'ride' ? '◆' : '×',
        key: 'B',
      });
    if (lane === 'snare' || lane === 'xstick')
      items.push({
        id: 'swap',
        label: lane === 'snare' ? c.mm.toXstick : c.mm.toSnare,
        glyph: lane === 'snare' ? '⊗' : '●',
        key: 'X',
      });
    if (on) {
      items.push({ id: 'sep', sep: true });
      items.push({ id: 'remove', label: c.mm.remove, glyph: '', key: 'Del', danger: true });
    }
    return items;
  }
  function toggleRepeat(): void {
    const b = Math.floor(cursor / perBar);
    if (b < 1) return;
    const r = doc.repeats.slice();
    const at = r.indexOf(b);
    if (at >= 0) r.splice(at, 1);
    else r.push(b);
    commit({ repeats: r.sort((a, b2) => a - b2) });
  }
  const curBar = Math.floor(cursor / perBar);
  const hasNotes =
    Object.keys(doc.pattern || {}).some((l) => (doc.pattern[l] || []).length) || (doc.repeats || []).length > 0;
  const PANEL_NAMES: Record<EditorPanel, string> = { grid: c.gridShort, staff: c.staff, kit: c.kit };
  const isHidden = (id: EditorPanel): boolean => hiddenP.includes(id);
  function setHidden(id: EditorPanel, on: boolean): void {
    const cur = hiddenP.filter((x) => x !== id);
    setHiddenP(on ? cur.concat([id]) : cur);
  }
  const slotOf: Partial<Record<EditorPanel, 'a' | 'b' | 'c'>> = {};
  (['a', 'b', 'c'] as const).forEach((s) => (slotOf[L[s]] = s));
  /* which sections show decides the layout:
     tri  — all three: slots a | b over c, resizable, everything fits the window (staff and pads turn pages);
     side — drum kit + one other: the other runs down the page in full, the kit stays pinned on the right;
     sp   — staff + pads: the staff runs down, the pads stay pinned on the right showing the current bar (2 bars in 2/4);
     one section alone fills the room (the kit scales to the window). */
  const S = !isHidden('staff');
  const K = !isHidden('kit');
  const P = !isHidden('grid');
  const mode: Mode = reading
    ? 'read'
    : S && K && P
      ? 'tri'
      : K && S !== P
        ? 'side'
        : S && P
          ? 'sp'
          : S
            ? 'staff'
            : P
              ? 'pads'
              : K
                ? 'kit'
                : 'none';
  /* a staff that flows down the page (two sections, staff only, Reading mode): keep the playing line in view —
     when the playhead reaches a line whose next line is not fully visible, the page scrolls that line up under the toolbar */
  const followLine = useRef<Element | null>(null);
  useEffect(() => {
    if (head == null || !rootRef.current || mode === 'tri') {
      followLine.current = null;
      return;
    }
    const ph = rootRef.current.querySelector('.tt-editor__staff .st-now, .tt-editor__read .st-now');
    if (!ph) return;
    const line = ph.closest('svg');
    if (!line || line === followLine.current) return;
    followLine.current = line;
    const sc =
      (rootRef.current.closest('.tt-app__page') as HTMLElement | null) ||
      (document.scrollingElement as HTMLElement | null);
    if (!sc) return;
    const headEl = rootRef.current.querySelector('.tt-editor__head');
    const topEdge = headEl ? headEl.getBoundingClientRect().bottom + 10 : sc.getBoundingClientRect().top + 10;
    const bottom = Math.min(window.innerHeight, sc.getBoundingClientRect().bottom) - 10;
    const r = line.getBoundingClientRect();
    /* look one line ahead: if the next line would not be fully visible, bring the playing line to the top now */
    const lines = Array.from(line.parentElement?.querySelectorAll(':scope > svg') ?? []);
    const nx = lines[lines.indexOf(line) + 1];
    const nr = nx ? nx.getBoundingClientRect() : null;
    if (r.top < topEdge || r.bottom > bottom || (nr && nr.bottom > bottom))
      sc.scrollTo({ top: sc.scrollTop + (r.top - topEdge), behavior: 'smooth' });
  }, [head, mode]);
  /* the pads strip (all three shown) scrolls sideways: keep the playhead, or else the cursor, in view */
  useEffect(() => {
    if (mode !== 'tri' || !rootRef.current) return;
    const box = rootRef.current.querySelector<HTMLElement>('.tt-editor__body.is-tri [data-m="grid"]');
    if (!box) return;
    const col = box.querySelector('.tt-grid__count.is-now') || box.querySelector('.tt-grid__count.is-cursor');
    if (!col) return;
    const br = box.getBoundingClientRect();
    const cr = col.getBoundingClientRect();
    const pad = Math.min(160, br.width * 0.2);
    if (cr.left < br.left + pad || cr.right > br.right - pad) {
      const target = box.scrollLeft + (cr.left - br.left) - (head != null ? pad : br.width / 2);
      box.scrollTo({ left: Math.max(0, target), behavior: head != null ? 'auto' : 'smooth' });
    }
  }, [mode, head, cursor, doc.bars]);
  useEffect(() => {
    if (mode !== 'tri' || !rootRef.current) return;
    const box = rootRef.current.querySelector<HTMLElement>('.tt-editor__body.is-tri [data-m="grid"]');
    if (!box) return;
    const mark = (): void => {
      box.classList.toggle('is-scrolled', box.scrollLeft > 2);
    };
    mark();
    box.addEventListener('scroll', mark, { passive: true });
    return () => box.removeEventListener('scroll', mark);
  }, [mode, doc.bars, L.c, L.a, L.b]);
  const flow =
    mode === 'tri' || mode === 'side' || mode === 'sp' || mode === 'staff' || mode === 'pads' || mode === 'read';
  const TH = topH;
  const SZ = sizes;
  const stepW = g.spb === 2 ? 56 : 40;
  const barWst = perBar * stepW + 16;
  const autoBpl = (w: number): number => Math.max(1, Math.min(4, Math.floor((Math.min(w, 1240) / 0.62 - 80) / barWst)));
  const LANE_W = 132;
  const PADX = 24;
  const CG = 2;
  const cellForW = (w: number, n: number): number =>
    Math.floor((w - PADX - LANE_W - CG * (n * perBar + n - 1)) / (n * perBar));
  const cellForH = (hh: number): number => Math.floor((hh - 16 - 20 - 30 - 4) / LANES.length);
  const autoN = (w: number): number => {
    let best = 1;
    for (let n = 1; n <= 4; n++) if (cellForW(w, n) >= 24) best = n;
    return best;
  };
  const clampN = (v: number): number => Math.max(1, Math.min(doc.bars, v));
  const focusBar = playing && head != null ? Math.floor(head / perBar) : curBar;
  /* staff */
  const staffW = (SZ.staff[0] || 800) - 34;
  const bplOpt: BarsPerLine = L.staffBpl || 'auto';
  /* Auto: if the whole sheet can fit the staff's height, pick the bars-per-line that gives the biggest notes; otherwise go by width (up to 4) */
  function autoBplFit(w: number, hAvail: number): number {
    const wr = Math.min(w, 1240);
    let best = 0;
    let bestS = 0;
    for (let b = 1; b <= 4; b++) {
      const s = wr / (80 + b * barWst);
      const lines = Math.ceil(doc.bars / b);
      if (s < 0.5) continue;
      if (lines * (182 * s + 8) <= hAvail && s > bestS) {
        best = b;
        bestS = s;
      }
    }
    return best || autoBpl(w);
  }
  const staffHAvail = mode === 'tri' ? (SZ.staff[1] || 400) - 34 : TH - 96;
  /* Auto on a paged staff (all three sections): pick the bars-per-line whose lines fill the section's height best */
  function autoBplPaged(w: number, hAvail: number): number {
    const wr = Math.min(w, 1240);
    let best = 0;
    let bestF = -1;
    let bestS = 0;
    for (let b = 1; b <= Math.min(4, doc.bars); b++) {
      const s = wr / (80 + b * barWst);
      if (s < 0.45) continue;
      const lh = 182 * s + 8;
      const lines = Math.max(1, Math.min(Math.ceil(doc.bars / b), Math.floor((hAvail + 8) / lh)));
      const f = Math.min(1, (lines * lh) / Math.max(1, hAvail));
      if (f > bestF + 0.04 || (Math.abs(f - bestF) <= 0.04 && s > bestS)) {
        best = b;
        bestF = f;
        bestS = s;
      }
    }
    return best || autoBpl(w);
  }
  const bpl = clampN(
    bplOpt === 'auto'
      ? mode === 'tri'
        ? autoBplPaged(staffW, staffHAvail)
        : autoBplFit(staffW, staffHAvail)
      : +bplOpt,
  );
  /* reading mode shows the same bars per line as the staff while editing: the chosen number, or the last Auto result */
  if (mode !== 'read') lastBpl.current = bpl;
  const readBpl = clampN(bplOpt !== 'auto' ? +bplOpt : lastBpl.current || autoBpl((SZ.staff[0] || SZ.bw || 1200) - 34));
  const stPer = mode === 'tri' ? bpl * Math.max(1, staffFit) : doc.bars;
  const stFrom = mode === 'tri' ? Math.min(staffStart, Math.max(0, doc.bars - 1)) : 0;
  /* pads */
  const padOpt: BarsPerLine = L.padBars || 'auto';
  let padN: number;
  let padCell: number;
  const padCellH = 0;
  let padFrom = 0;
  let padCount = doc.bars;
  let padBpl: number;
  const PAD_LINE_EXTRA = 38;
  const PAD_MIN = 40;
  const PAD_MAX = 56;
  const PAD_PAGE = 32;
  let spPadsW = 0;
  if (mode === 'sp') {
    /* pinned pads: 1 bar (2 in 2/4); their width is resizable — the pad size follows the width, capped by the height */
    padN = g.beats === 2 && g.spb === 4 ? Math.min(2, doc.bars) : 1;
    const chS = cellForH(TH - 46);
    const defCell = Math.max(16, Math.min(30, chS));
    const defW = LANE_W + PADX + padN * perBar * defCell + CG * (padN * perBar + padN - 1) + 30;
    const minW = LANE_W + PADX + padN * perBar * 14 + CG * (padN * perBar + padN - 1) + 30;
    spPadsW = Math.round(
      Math.max(
        minW,
        Math.min(Math.max(minW, SZ.bw - 360 - 44), live && live.padsW != null ? live.padsW : L.padsW || defW),
      ),
    );
    padCell = Math.max(14, Math.min(40, chS, cellForW(spPadsW - 30, padN)));
    padFrom = Math.min(padStart, Math.max(0, doc.bars - 1));
    padCount = Math.min(padN, doc.bars - padFrom);
    padBpl = padN;
  } else {
    const pw = SZ.grid[0] || 1000;
    padN = clampN(padOpt === 'auto' ? autoN(pw) : +padOpt);
    if (mode === 'tri') {
      /* all three shown: the pads are one long row of bars, as big as the section's height allows (square, 40–56px,
         smaller only when the height cannot fit 40px), scrolling sideways in their own themed scrollbar. A long sheet
         is shown a page of PAD_PAGE bars at a time (the page follows the cursor and the playhead, see below): a whole
         song would be tens of thousands of pads at once */
      const gh1 = SZ.grid[1] || 300;
      const cH1 = Math.floor((gh1 - 12 - PAD_LINE_EXTRA - 14) / LANES.length - CG);
      padN = Math.min(doc.bars, PAD_PAGE);
      padBpl = padN;
      padFrom = Math.floor(Math.min(padStart, Math.max(0, doc.bars - 1)) / padN) * padN;
      padCount = Math.min(padN, doc.bars - padFrom);
      padCell = Math.max(18, Math.min(PAD_MAX, cH1));
    } else {
      /* pads flowing down the page: as many bars per line as keep pads at least PAD_MIN wide (a chosen number is a maximum) */
      let fitB = 1;
      for (let fb = 1; fb <= 4; fb++) if (cellForW(pw, fb) >= PAD_MIN) fitB = fb;
      padBpl = Math.max(1, Math.min(padOpt === 'auto' ? fitB : padN, fitB, doc.bars));
      padCell = Math.max(14, Math.min(PAD_MAX, cellForW(pw, padBpl)));
    }
  }
  const padsW =
    spPadsW ||
    LANE_W + PADX + (padN || 1) * perBar * (padCell || 26) + CG * ((padN || 1) * perBar + (padN || 1) - 1) + 30;
  /* pages follow the cursor (or the playhead while playing) */
  useEffect(() => {
    if (mode !== 'tri' && mode !== 'sp') return;
    if (mode === 'tri' && (focusBar < staffStart || focusBar >= staffStart + stPer))
      setStaffStart(Math.floor(focusBar / stPer) * stPer);
    if (focusBar < padFrom || focusBar >= padFrom + padN) setPadStart(Math.floor(focusBar / padN) * padN);
  }, [mode, focusBar, stPer, padN, padFrom]);
  /* measure after layout: head height, room under it, section boxes, staff lines that fit */
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const sc = root.closest('.tt-app__page') as HTMLElement | null;
    function measure(): void {
      if (!root) return;
      const vh = sc ? sc.clientHeight : window.innerHeight;
      let padB = 0;
      let padT = 0;
      if (sc) {
        const cs = getComputedStyle(sc);
        padT = parseFloat(cs.paddingTop) || 0;
        padB = parseFloat(cs.paddingBottom) || 0;
      }
      const hd = root.querySelector('.tt-editor__head');
      const gap = 12;
      const hh = hd ? hd.getBoundingClientRect().height : 0;
      const v = Math.max(300, Math.round(vh - hh - gap - padB));
      setTopH((p) => (Math.abs(p - v) > 1 ? v : p));
      setHeadH((p) => (Math.abs(p - hh) > 1 ? Math.round(hh) : p));
      root.style.setProperty('--head-h', Math.round(hh) + 'px');
      const bodyEl = root.querySelector('.tt-editor__body') || root.querySelector('.tt-editor__read');
      let st = Math.round(hh - padT + gap);
      if (bodyEl && sc) {
        const sr = sc.getBoundingClientRect();
        const br = bodyEl.getBoundingClientRect();
        st = br.top - sr.top + sc.scrollTop - padT;
      }
      root.style.setProperty('--stick-top', st + 'px');
      if (sc) sc.style.scrollPaddingTop = Math.max(0, st + padT) + 'px';
      const body = root.querySelector('.tt-editor__body');
      const next: Sizes = { bw: body ? body.clientWidth : 1200, staff: [0, 0], grid: [0, 0], kit: [0, 0] };
      (['staff', 'grid', 'kit'] as const).forEach((id) => {
        const el = root.querySelector('[data-m="' + id + '"]');
        if (el) next[id] = [el.clientWidth, el.clientHeight];
      });
      setSizes((p) => {
        const same =
          Math.abs(p.bw - next.bw) < 2 &&
          (['staff', 'grid', 'kit'] as const).every(
            (id) => Math.abs(p[id][0] - next[id][0]) < 2 && Math.abs(p[id][1] - next[id][1]) < 2,
          );
        return same ? p : next;
      });
      const svg = root.querySelector('[data-m="staff"] .tt-staff__svg');
      const sb = root.querySelector('[data-m="staff"]');
      if (svg && sb) {
        const lh = svg.getBoundingClientRect().height;
        const fit = Math.max(1, Math.floor((sb.clientHeight - 34 + 8) / (lh + 8)));
        setStaffFit((p) => (p !== fit ? fit : p));
      }
    }
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro) {
      if (sc) ro.observe(sc);
      ro.observe(root);
    }
    window.addEventListener('resize', measure);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', measure);
      if (sc) sc.style.scrollPaddingTop = '';
    };
  }, [
    mode,
    reading,
    hiddenP.join(','),
    L.a,
    L.b,
    L.c,
    L.sideW,
    L.topF,
    L.staffBpl,
    L.padBars,
    L.headHidden,
    live ? JSON.stringify(live) : '',
    L.padsW,
    doc.bars,
    doc.meter,
    bpl,
  ]);
  /* resizing */
  const defKit = Math.round(
    Math.max(300, Math.min(620, (typeof window !== 'undefined' ? window.innerWidth : 1440) * 0.3)),
  );
  const sideDefault = mode === 'tri' && L.b !== 'kit' ? Math.round(SZ.bw * 0.42) : defKit;
  const sideW = Math.max(
    260,
    Math.min(Math.max(300, SZ.bw - 380), live && live.sideW != null ? live.sideW : L.sideW || sideDefault),
  );
  /* default split leaves the bottom slot room for ten pad rows at ~24px (or a fair share for the staff or kit) */
  const topDefault = L.c === 'grid' ? Math.max(0.3, Math.min(0.62, (TH - 12 - 430) / Math.max(1, TH - 12))) : 0.55;
  const topF = live && live.topF != null ? live.topF : L.topF || topDefault;
  /* key: which size the splitter drives — sideW (right column), padsW (pinned pads), topF (row split) */
  function startSplit(kind: 'x' | 'y', e: RPointerEvent<HTMLDivElement>, key?: SplitKey): void {
    if (e.button != null && e.button !== 0) return;
    e.preventDefault();
    const k: SplitKey = key || (kind === 'x' ? 'sideW' : 'topF');
    const sx = e.clientX;
    const sy = e.clientY;
    const w0 = k === 'padsW' ? padsW : sideW;
    const f0 = topF;
    const bw = SZ.bw;
    const mv = (ev: PointerEvent): void => {
      const nv: Live = {};
      if (k === 'topF') nv.topF = Math.max(0.25, Math.min(0.8, f0 + (ev.clientY - sy) / Math.max(240, TH)));
      else nv[k] = Math.max(260, Math.min(bw - 380, w0 - (ev.clientX - sx)));
      liveRef.current = nv;
      setLive(nv);
    };
    const up = (): void => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      if (liveRef.current) setL(liveRef.current);
      liveRef.current = null;
      setLive(null);
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  }
  function splitKey(kind: 'x' | 'y', e: RKeyboardEvent<HTMLDivElement>, key?: SplitKey): void {
    const k: SplitKey = key || (kind === 'x' ? 'sideW' : 'topF');
    const d = ({ ArrowLeft: 1, ArrowRight: -1, ArrowUp: -1, ArrowDown: 1 } as Record<string, number>)[e.key];
    if (e.key === 'Home') {
      e.preventDefault();
      setL({ [k]: null });
      return;
    }
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    if (kind === 'x' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'))
      setL({ [k]: Math.max(260, Math.min(SZ.bw - 380, (k === 'padsW' ? padsW : sideW) + d * 24)) });
    if (kind === 'y' && (e.key === 'ArrowUp' || e.key === 'ArrowDown'))
      setL({ topF: Math.max(0.25, Math.min(0.8, topF + d * 0.04)) });
  }
  function splitter(kind: 'x' | 'y', area: string, key?: SplitKey, st?: CSSProperties): ReactNode {
    const k: SplitKey = key || (kind === 'x' ? 'sideW' : 'topF');
    return (
      <div
        key={'split-' + area}
        className={cx('tt-split', 'tt-split--' + kind, live && 'is-live')}
        style={{ gridArea: area, ...st }}
        role="separator"
        tabIndex={0}
        aria-orientation={kind === 'x' ? 'vertical' : 'horizontal'}
        aria-label={c.resize}
        title={c.resize}
        onPointerDown={(e) => startSplit(kind, e, k)}
        onKeyDown={(e) => splitKey(kind, e, k)}
        onDoubleClick={() => setL({ [k]: null })}
      >
        <span className="tt-split__grip" aria-hidden />
      </div>
    );
  }
  /* drag a card by its grip onto another to swap their slots (all three shown) */
  const [cardDrag, setCardDrag] = useState<{ id: EditorPanel; x: number; y: number; over: EditorPanel | null } | null>(
    null,
  );
  function startCardDrag(id: EditorPanel, e: RPointerEvent<HTMLButtonElement>): void {
    if (e.button != null && e.button !== 0) return;
    e.preventDefault();
    const sx = e.clientX;
    const sy = e.clientY;
    let moved = false;
    let over: EditorPanel | null = null;
    const mv = (ev: PointerEvent): void => {
      if (!moved && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 5) return;
      moved = true;
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      const card = el && el.closest ? el.closest('.tt-editor__card') : null;
      const tid = card ? (card.getAttribute('data-sec') as EditorPanel | null) : null;
      over = tid && tid !== id ? tid : null;
      setDropOver(over);
      setCardDrag({ id, x: ev.clientX, y: ev.clientY, over });
    };
    const done = (): void => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('keydown', esc, true);
      document.documentElement.classList.remove('tt-dragging');
      setCardDrag(null);
      setDropOver(null);
    };
    const up = (): void => {
      const o = over;
      done();
      if (moved && o) swap(id, o);
    };
    const esc = (ev: KeyboardEvent): void => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        done();
      }
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
    window.addEventListener('keydown', esc, true);
    document.documentElement.classList.add('tt-dragging');
  }
  function swap(id1: EditorPanel, id2: EditorPanel): void {
    if (id1 === id2) return;
    const s1 = slotOf[id1];
    const s2 = slotOf[id2];
    if (!s1 || !s2) return;
    setL({ [s1]: id2, [s2]: id1 });
  }
  function moveByKey(id: EditorPanel, key: string): void {
    const slot = slotOf[id];
    if (!slot) return;
    const map: Record<'a' | 'b' | 'c', Record<string, 'a' | 'b' | 'c'>> = {
      a: { ArrowRight: 'b', ArrowDown: 'c' },
      b: { ArrowLeft: 'a', ArrowDown: 'c' },
      c: { ArrowUp: 'a' },
    };
    const target = map[slot][key];
    if (target) swap(id, L[target]);
  }
  /* each section folds toward its own edge and leaves a rail there: staff ←, drum kit →, pads ↓ */
  function panel(
    id: EditorPanel,
    area: string | undefined,
    extraHead: ReactNode,
    content: ReactNode,
    opt?: PanelOpt,
  ): ReactNode {
    const tri = mode === 'tri';
    return (
      <section
        key={id}
        data-sec={id}
        data-drop={dropOver === id ? c.dropHere : undefined}
        className={cx(
          'tt-editor__card',
          'tt-editor__' + id,
          opt?.cls,
          dropOver === id && 'is-drop',
          cardDrag && cardDrag.id === id && 'is-dragged',
        )}
        style={{ gridArea: area, ...opt?.style }}
        aria-label={PANEL_NAMES[id]}
      >
        <div className="tt-panelhead">
          {tri ? (
            <button
              type="button"
              className="tt-panelhead__grip"
              data-tip={c.moveShort}
              aria-label={c.move + ' · ' + PANEL_NAMES[id]}
              onPointerDown={(e) => startCardDrag(id, e)}
              onKeyDown={(e) => {
                if (/^Arrow/.test(e.key)) {
                  e.preventDefault();
                  e.stopPropagation();
                  moveByKey(id, e.key);
                }
              }}
            >
              <Icon name="grip" size={16} />
            </button>
          ) : null}
          <h2>{PANEL_NAMES[id]}</h2>
          {extraHead}
          <IconButton
            icon={FOLD[id][0]}
            size="sm"
            className="tt-panelhead__toggle"
            label={c.hide + ' · ' + PANEL_NAMES[id]}
            onClick={() => setHidden(id, true)}
          />
        </div>
        <div className="tt-editor__content" data-m={id}>
          {content}
        </div>
        {opt?.float ? <div className="tt-editor__float">{opt.float}</div> : null}
      </section>
    );
  }
  function rail(id: EditorPanel, area?: string, cls?: string): ReactNode {
    return (
      <button
        key={'rail-' + id}
        type="button"
        className={cx('tt-rail', id === 'grid' ? 'tt-rail--h' : 'tt-rail--v', 'tt-rail--' + id, cls)}
        style={area ? { gridArea: area } : undefined}
        aria-label={c.show + ' · ' + PANEL_NAMES[id]}
        onClick={() => setHidden(id, false)}
      >
        <Icon name={FOLD[id][1]} size={18} />
        <span className="tt-rail__label">{PANEL_NAMES[id]}</span>
      </button>
    );
  }
  function pager(start: number, per: number, set: (v: number) => void): ReactNode {
    if (doc.bars <= per) return null;
    const end = Math.min(doc.bars, start + per);
    return (
      <span key="pager" className="tt-pager">
        <IconButton
          icon="chevron-left"
          size="sm"
          label={c.prevBars}
          disabled={start <= 0}
          onClick={() => set(Math.max(0, start - per))}
        />
        <span className="tt-pager__lbl">{start + 1 + (end > start + 1 ? '–' + end : '') + ' / ' + doc.bars}</span>
        <IconButton
          icon="chevron-right"
          size="sm"
          label={c.nextBars}
          disabled={end >= doc.bars}
          onClick={() => set(start + per)}
        />
      </span>
    );
  }
  function barsCtl(key: 'staffBpl' | 'padBars', label: string): ReactNode {
    const v = String(L[key] || 'auto');
    return (
      <span key={'ctl-' + key} className="tt-barsctl">
        <span className="tt-barsctl__lbl">{label}</span>
        <SegmentedControl<string>
          size="sm"
          label={label}
          value={v}
          onChange={(x) => setL({ [key]: x === 'auto' ? 'auto' : (+x as 1 | 2 | 3 | 4) })}
          options={['auto', '1', '2', '3', '4'].map((o) => ({ value: o, label: o === 'auto' ? c.auto : o }))}
        />
      </span>
    );
  }
  const staffEl = (o: { bpl: number; from?: number; count?: number }): ReactNode => (
    <DrumStaff
      value={doc.pattern}
      marks={doc.marks}
      repeats={doc.repeats}
      beatsPerBar={g.beats}
      stepsPerBeat={g.spb}
      bars={doc.bars}
      meter={doc.meter}
      playhead={head}
      cursor={reading ? null : cursor}
      stepWidth={stepW}
      barsPerLine={o.bpl}
      fromBar={o.from}
      barCount={o.count}
      editable={!reading}
      onPick={(step, lane) => toggleAt(lane, step)}
      onCursor={(step) => setCursor(step)}
      onContext={reading ? undefined : openMenu}
      hoverText={{ add: c.hoverAdd, remove: c.hoverRemove }}
      label={c.staffLabel}
    />
  );
  const padsEl = (o: { cell: number; cellH?: number; from: number; count: number; bpl: number }): ReactNode => (
    <DrumPadGrid
      onContext={openMenu}
      className="tt-grid--compact"
      cell={o.cell}
      cellH={o.cellH}
      showKeys={shortcuts && o.cell >= 20}
      fromBar={o.from}
      barCount={o.count}
      barsPerLine={o.bpl}
      barLabel={c.bar}
      value={doc.pattern}
      marks={doc.marks}
      repeats={doc.repeats}
      beatsPerBar={g.beats}
      stepsPerBeat={g.spb}
      bars={doc.bars}
      playhead={head}
      cursor={cursor}
      onCursorChange={setCursor}
      onEdit={(p, m) => commit({ pattern: p, marks: m })}
      label={c.padsLabel}
      openLabel={c.openHihat}
    />
  );
  const posLabel = (
    <span key="pos" className="tt-editor__pos">
      {c.bar +
        ' ' +
        (curBar + 1) +
        ' · ' +
        countLabel(cursor % g.spb, g.spb, (Math.floor(cursor / g.spb) % g.beats) + 1)}
    </span>
  );
  const legend = (
    <span key="lg" className="tt-legend" aria-label={c.legend}>
      {(
        [
          ['>', 'accent'],
          ['G', 'ghost'],
          ['F', 'flam'],
          ['OH', 'open'],
        ] as [string, Articulation][]
      ).map((m) => (
        <span key={m[1]} className="tt-legend__item">
          <kbd>{m[0]}</kbd>
          {c.marks[m[1]]}
        </span>
      ))}
    </span>
  );
  function staffPanel(area: string, opt?: PanelOpt): ReactNode {
    const paged = mode === 'tri';
    /* pages sit in the section's bottom-right corner, faint until hovered */
    const o2: PanelOpt = { ...opt, float: paged ? pager(stFrom, stPer, setStaffStart) : null };
    return panel(
      'staff',
      area,
      [posLabel, barsCtl('staffBpl', c.perLine)],
      staffEl(paged ? { bpl, from: stFrom, count: Math.min(stPer, doc.bars - stFrom) } : { bpl }),
      o2,
    );
  }
  function padsPanel(area: string, opt?: PanelOpt): ReactNode {
    const strip = mode === 'tri';
    const pinned = mode === 'sp';
    const extra = pinned
      ? []
      : [
          <span key="hint" className="tt-panelhead__hint">
            {c.ctxHint}
          </span>,
          legend,
          strip ? null : barsCtl('padBars', c.perLine),
        ];
    const o2: PanelOpt = { ...opt, float: pinned ? pager(padFrom, padN, setPadStart) : null };
    return panel(
      'grid',
      area,
      extra,
      padsEl({ cell: padCell, cellH: padCellH || undefined, from: padFrom, count: padCount, bpl: padBpl }),
      o2,
    );
  }
  function kitPanel(area?: string, opt?: PanelOpt): ReactNode {
    const recBtn = reading ? null : (
      <Button
        key="rec"
        size="sm"
        variant={rec ? 'danger' : 'secondary'}
        icon={rec ? 'stop' : 'record'}
        className={cx('tt-kit__rec', rec && 'is-rec')}
        aria-keyshortcuts={shortcuts ? 'R' : undefined}
        aria-pressed={rec}
        onClick={toggleRec}
      >
        {rec ? c.recStop : c.rec}
        {shortcuts ? <kbd className="tt-seg__key">R</kbd> : null}
      </Button>
    );
    /* a narrow kit panel (a side column) has no room for the hint next to the Record button: it gets its own line
       under the head instead of being cut off */
    const narrow = sizes.kit[0] < 560;
    const hint = (
      <span key="hint" className={cx('tt-panelhead__hint', narrow && 'tt-kit__hint', rec && 'is-rec')}>
        {rec ? c.kitHintRec : c.kitHintIdle}
      </span>
    );
    return panel(
      'kit',
      area,
      [recBtn, narrow ? null : hint],
      <>
        {narrow ? hint : null}
        <DrumKit
          active={litLanes}
          activeKey={head == null ? null : head}
          onHit={(id) => hitKit(id)}
          sound={!props.mute}
          pulse={pulse}
          showKeys={shortcuts}
          label={c.kitLabel}
        />
      </>,
      opt,
    );
  }
  const RAIL = 44;
  const pin: PanelOpt = { cls: 'is-pinned', style: { height: TH + 'px' } };
  let bodyKids: ReactNode[] = [];
  let tpl: { areas: string; cols: string; rows: string } = { areas: '"x"', cols: '1fr', rows: 'auto' };
  /* folded pads leave a rail: right under the drum kit, as wide as the kit, when the kit is shown;
     otherwise a strip across the bottom of the page */
  const padsRail = !P && mode !== 'tri' && mode !== 'read';
  const bottomRail = padsRail && !K;
  const bottomH = bottomRail ? RAIL + 12 : 0;
  /* the drum kit with the folded pads' rail under it: one column of the pinned height */
  const kitCol = (area: string, pinned: boolean): ReactNode => (
    <div
      key="kitcol"
      className={cx('tt-editor__kitcol', pinned && 'is-pinned')}
      style={{ gridArea: area, height: TH + 'px' }}
    >
      {kitPanel()}
      {rail('grid', undefined, 'tt-rail--under')}
    </div>
  );
  if (mode === 'tri') {
    /* two screens: slots a | b fill the window under the head; slot c is its own screen below (the page snaps between them) */
    const bySlot: Record<EditorPanel, (area: string, opt?: PanelOpt) => ReactNode> = {
      staff: staffPanel,
      kit: kitPanel,
      grid: padsPanel,
    };
    tpl = { areas: '"a sx b" "c c c"', cols: 'minmax(0, 1fr) 12px ' + sideW + 'px', rows: TH + 'px ' + TH + 'px' };
    bodyKids = [
      bySlot[L.a]('a', { cls: 'is-screen' }),
      splitter('x', 'sx'),
      bySlot[L.b]('b', { cls: 'is-screen' }),
      bySlot[L.c]('c', { cls: 'is-screen' }),
    ];
  } else if (mode === 'side') {
    tpl = {
      areas: '"' + (!S ? 'rl ' : '') + 'x sx k"',
      cols: (!S ? RAIL + 'px ' : '') + 'minmax(0, 1fr) 12px ' + sideW + 'px',
      rows: 'auto',
    };
    bodyKids = [
      !S ? rail('staff', 'rl', 'is-pinned') : null,
      S
        ? staffPanel('x', { cls: 'is-flow', style: { minHeight: TH + 'px' } })
        : padsPanel('x', { cls: 'is-flow', style: { minHeight: TH + 'px' } }),
      splitter('x', 'sx', undefined, { height: TH + 'px' }),
      padsRail ? kitCol('k', true) : kitPanel('k', { cls: 'is-pinned', style: { height: TH + 'px' } }),
    ];
  } else if (mode === 'sp') {
    tpl = {
      areas: '"x sx p rr"',
      cols: 'minmax(0, 1fr) 12px ' + Math.round(padsW) + 'px ' + (RAIL + 12) + 'px',
      rows: 'auto',
    };
    bodyKids = [
      staffPanel('x', { cls: 'is-flow', style: { minHeight: TH + 'px' } }),
      splitter('x', 'sx', 'padsW'),
      padsPanel('p', pin),
      rail('kit', 'rr', 'is-pinned'),
    ];
  } else if (mode === 'staff') {
    tpl = { areas: '"x rr"', cols: 'minmax(0, 1fr) ' + RAIL + 'px', rows: 'auto' };
    bodyKids = [
      staffPanel('x', { cls: 'is-flow', style: { minHeight: TH - bottomH + 'px' } }),
      rail('kit', 'rr', 'is-pinned'),
    ];
  } else if (mode === 'pads') {
    tpl = { areas: '"rl x rr"', cols: RAIL + 'px minmax(0, 1fr) ' + RAIL + 'px', rows: 'auto' };
    bodyKids = [
      rail('staff', 'rl', 'is-pinned'),
      padsPanel('x', { cls: 'is-flow', style: { minHeight: TH + 'px' } }),
      rail('kit', 'rr', 'is-pinned'),
    ];
  } else if (mode === 'kit') {
    tpl = { areas: '"rl k"', cols: RAIL + 'px minmax(0, 1fr)', rows: TH + 'px' };
    bodyKids = [rail('staff', 'rl'), kitCol('k', false)];
  } else if (mode === 'none') {
    tpl = { areas: '"rl m rr"', cols: RAIL + 'px minmax(0, 1fr) ' + RAIL + 'px', rows: TH - bottomH + 'px' };
    bodyKids = [
      rail('staff', 'rl'),
      <p key="m" className="tt-editor__allhidden" style={{ gridArea: 'm' }}>
        {c.allHidden}
      </p>,
      rail('kit', 'rr'),
    ];
  }
  const pinStyle = { '--pin-h': TH + 'px' } as CSSProperties;
  const headHidden = !!L.headHidden;
  const menuLaneLabel = menu ? laneById(menu.lane)?.label || '' : '';
  return (
    <div
      ref={rootRef}
      className={cx(
        'tt-editor',
        reading && 'is-reading',
        'is-' + mode,
        flow && 'is-flow',
        headHidden && 'is-headless',
        props.className,
      )}
      style={pinStyle}
    >
      {headHidden ? (
        <div className="tt-editor__head tt-editor__head--mini">
          <Button
            variant="ghost"
            size="sm"
            icon="arrow-left"
            className="tt-editor__back tt-editor__miniback"
            onClick={props.onBack}
          >
            {c.back}
          </Button>
          <PlayButton
            size={40}
            playing={playing}
            onChange={setPlaying}
            playLabel={c.play}
            stopLabel={c.stop}
            className="tt-editor__miniplay"
          />
          <IconButton
            icon="tostart"
            variant="outline"
            label={c.fromStart}
            className="tt-editor__fromstart"
            onClick={playFromStart}
          />
          <IconButton
            icon="metronome"
            variant={L.click ? 'accent' : 'outline'}
            label={c.clickTip}
            className={cx('tt-editor__click', L.click && 'is-on')}
            aria-pressed={!!L.click}
            onClick={() => setL({ click: !L.click })}
          />
          <span className="tt-editor__minititle" title={doc.title}>
            {doc.title}
          </span>
          {rec ? (
            <Badge tone="danger" icon="record">
              {c.recording}
            </Badge>
          ) : null}
          <span className="tt-editor__spacer" />
          <Button
            variant="accent"
            size="sm"
            icon="chevron-down"
            className="tt-editor__showbar"
            onClick={() => setL({ headHidden: false })}
          >
            {c.showBar}
          </Button>
        </div>
      ) : null}
      {/* Toolbar, two rows with one job each.
          Row 1 — the document: Back · title · save state | history (Undo, Redo) · output (Export, Print) | view (Reading mode, Hide).
          Row 2 — playing and editing: transport (Play, Metronome) · tempo · meter | edit (Repeat bar, Clear all, Add bar). */}
      {headHidden ? null : (
        <div className="tt-editor__head">
          <div className="tt-editor__bar">
            <div className="tt-editor__left">
              <Button variant="ghost" size="sm" icon="arrow-left" className="tt-editor__back" onClick={props.onBack}>
                {c.back}
              </Button>
              <input
                className="tt-editor__title"
                aria-label={c.name}
                title={doc.title}
                value={doc.title}
                maxLength={80}
                onChange={(e) => commit({ title: e.target.value })}
              />
              {save === 'saving' ? (
                <Badge tone="neutral" icon="clock">
                  {c.saving}
                </Badge>
              ) : save === 'error' ? (
                <Badge tone="danger" icon="alert">
                  {c.saveErr.split('.')[0]}
                </Badge>
              ) : (
                <Badge tone="accent" icon="check">
                  {c.saved}
                </Badge>
              )}
            </div>
            <div className="tt-editor__right">
              <div className="tt-editor__group" role="group" aria-label={c.undo + ' / ' + c.redo}>
                <IconButton
                  icon="undo"
                  variant="outline"
                  label={c.undo}
                  shortcut={shortcuts ? KEY_UNDO : undefined}
                  disabled={!hist.past.length}
                  onClick={undo}
                />
                <IconButton
                  icon="redo"
                  variant="outline"
                  label={c.redo}
                  shortcut={shortcuts ? KEY_REDO : undefined}
                  disabled={!hist.future.length}
                  onClick={redo}
                />
              </div>
              <span className="tt-editor__sep" aria-hidden />
              <Button variant="secondary" size="sm" icon="download" onClick={() => exportSheet(doc)}>
                {c.exp}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon="printer"
                onClick={() => {
                  try {
                    window.print();
                  } catch {
                    /* print unavailable */
                  }
                }}
              >
                {c.print}
              </Button>
              <span className="tt-editor__sep" aria-hidden />
              <Switch label={c.reading} checked={reading} onChange={setReading} />
              <IconButton
                icon="chevron-up"
                variant="accent"
                label={c.hideBar}
                className="tt-editor__hidebar"
                onClick={() => setL({ headHidden: true })}
              />
            </div>
          </div>
          <div className="tt-editor__tools">
            <div className="tt-editor__group tt-editor__transport">
              <PlayButton
                size={40}
                playing={playing}
                onChange={setPlaying}
                playLabel={c.play}
                stopLabel={c.stop}
                shortcut={shortcuts ? 'Space' : undefined}
              />
              <IconButton
                icon="tostart"
                variant="outline"
                label={c.fromStart}
                className="tt-editor__fromstart"
                shortcut={shortcuts ? '⇧Space' : undefined}
                onClick={playFromStart}
              />
              <IconButton
                icon="metronome"
                variant={L.click ? 'accent' : 'outline'}
                label={c.clickTip}
                className={cx('tt-editor__click', L.click && 'is-on')}
                aria-pressed={!!L.click}
                shortcut={shortcuts ? 'M' : undefined}
                onClick={() => setL({ click: !L.click })}
              />
            </div>
            <span className="tt-editor__sep" aria-hidden />
            <div className="tt-editor__tempo">
              <IconButton
                icon="minus"
                variant="outline"
                label={c.slower}
                disabled={doc.bpm <= BPM_MIN}
                {...tempoPress.props(-1)}
              />
              <output className="tt-editor__bpm" aria-label={c.tempo}>
                {doc.bpm}
                <small> BPM</small>
              </output>
              <IconButton
                icon="plus"
                variant="outline"
                label={c.faster}
                disabled={doc.bpm >= BPM_MAX}
                {...tempoPress.props(1)}
              />
            </div>
            <SegmentedControl<Meter>
              label={c.meter}
              value={doc.meter}
              onChange={(v) => {
                commit({ meter: v });
                setCursor(0);
              }}
              options={(['2/4', '3/4', '4/4', '6/8'] as Meter[]).map((m) => ({ value: m, label: m }))}
            />
            {reading ? null : <span className="tt-editor__spacer" aria-hidden />}
            {reading ? null : (
              <div className="tt-editor__group tt-editor__edit">
                <Button
                  variant={doc.repeats.includes(curBar) ? 'primary' : 'secondary'}
                  size="sm"
                  icon="repeat"
                  disabled={curBar < 1}
                  aria-pressed={doc.repeats.includes(curBar)}
                  onClick={toggleRepeat}
                >
                  {c.repeat}
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  icon="trash"
                  className="tt-editor__clear"
                  disabled={!hasNotes}
                  onClick={() => setConfirmClear(true)}
                >
                  {c.clear}
                </Button>
                <Button
                  variant="accent"
                  size="sm"
                  icon="plus"
                  className="tt-editor__addbar"
                  onClick={() => commit({ bars: doc.bars + 1 })}
                >
                  {c.addBar}
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
      {reading ? (
        <div className="tt-editor__read" data-m="staff">
          {staffEl({ bpl: readBpl })}
        </div>
      ) : (
        <div
          className={cx('tt-editor__body', 'is-' + mode, live && 'is-resizing')}
          style={{ gridTemplateAreas: tpl.areas, gridTemplateColumns: tpl.cols, gridTemplateRows: tpl.rows }}
        >
          {bodyKids}
        </div>
      )}
      {bottomRail ? <div className="tt-editor__bottomrail">{rail('grid')}</div> : null}
      {menu ? (
        <NoteMenu
          key={menu.lane + menu.step + ':' + menu.x + ',' + menu.y}
          x={menu.x}
          y={menu.y}
          title={
            menuLaneLabel +
            ' · ' +
            c.bar +
            ' ' +
            (Math.floor(menu.step / perBar) + 1) +
            ' · ' +
            countLabel(menu.step % g.spb, g.spb, (Math.floor(menu.step / g.spb) % g.beats) + 1)
          }
          items={menuItems(menu.lane, menu.step)}
          onClose={() => setMenu(null)}
          onPick={(id) => {
            applyMark(menu.lane, menu.step, id);
            setMenu(null);
          }}
        />
      ) : null}
      {cardDrag
        ? toBody(
            <div
              className={cx(
                'tt-dragchip',
                cardDrag.over && 'is-over',
                cardDrag.x > window.innerWidth - 320 && 'is-left',
                cardDrag.y > window.innerHeight - 70 && 'is-up',
              )}
              aria-hidden
              style={{ left: cardDrag.x + 'px', top: cardDrag.y + 'px' }}
            >
              <span className="tt-dragchip__dot" />
              <span className="tt-dragchip__body">
                <Icon name="grip" size={16} />
                <strong>{PANEL_NAMES[cardDrag.id]}</strong>
                <span>{cardDrag.over ? '⇄ ' + PANEL_NAMES[cardDrag.over] : c.dragHint}</span>
              </span>
            </div>,
          )
        : null}
      {sToast
        ? toBody(
            <div
              key={sToast.n}
              className={cx('tt-savetoast', !sToast.ok && 'is-error')}
              role="status"
              aria-live="polite"
            >
              <Icon name={sToast.ok ? 'check' : 'alert'} size={16} />
              {sToast.ok ? c.savedToast : c.saveErr}
            </div>,
          )
        : null}
      <Dialog
        open={confirmClear}
        tone="danger"
        title={c.clearTitle}
        confirmLabel={c.clear}
        confirmIcon="trash"
        cancelLabel={c.cancel}
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          commit({ pattern: {}, marks: {}, repeats: [] });
          setCursor(0);
          setConfirmClear(false);
        }}
      >
        <div className="tt-dialog__lines">
          {c.clearLines.map((ln, k) => (
            <p key={k}>
              {typeof ln === 'string' ? (
                ln
              ) : (
                <>
                  {ln[0]}
                  <kbd className="tt-nowrap">{ln[1]}</kbd>
                  {ln[2]}
                </>
              )}
            </p>
          ))}
        </div>
      </Dialog>
    </div>
  );
}

/** Sizes used for marks on pads (exported for tests). */
export const PAD_MARKS = ARTIC;
