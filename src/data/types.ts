export type Lang = 'en' | 'vi';
export type Page = 'metronome' | 'sheets' | 'audio';
/** The tabs, in order (NavBar) and the pages on the sliding track (AppShell). */
export const PAGES: readonly Page[] = ['metronome', 'sheets', 'audio'];
export type ThemeId = 'light' | 'dark' | 'neon' | 'royal' | 'volt' | 'orchid';
export type PadTone = 'cymbal' | 'hihat' | 'snare' | 'tom' | 'kick';
export type Meter = '2/4' | '3/4' | '4/4' | '6/8';
export type Articulation = 'accent' | 'ghost' | 'flam' | 'open';
export type EditorTool = 'note' | Articulation;

/** A lane of the pad grid / a voice on the staff. pos = staff position in half-spaces below the top line
   (F5 = 0, kick F4 = 7, hi-hat pedal D4 = 9). head: x = cymbal cross, n = normal, d = diamond (ride bell), xc = circled x (cross stick). */
export interface DrumLane {
  id: string;
  label: string;
  tone: PadTone;
  pos: number;
  head: 'x' | 'n' | 'd' | 'xc';
  key?: string;
  key2?: string;
  foot?: boolean;
  /** The lane it shares a staff position with (ride ↔ ride bell, snare ↔ cross stick). */
  alt?: string;
}
/** Pattern: lane id → sorted step indices (0-based across all bars, 1/16 steps). */
export type DrumPattern = Record<string, number[]>;
/** Marks: "laneId:step" → articulation. */
export type DrumMarks = Record<string, Articulation>;

/** The content of a sheet (what the editor edits and the JSON file carries). */
export interface SheetData {
  title: string;
  bpm: number;
  meter: Meter;
  bars: number;
  pattern: DrumPattern;
  marks: DrumMarks;
  repeats: number[];
  created?: string;
  updated?: string;
}
/** A sheet as kept in the library and in IndexedDB. */
export interface Sheet extends SheetData {
  id: string;
}

/** A piece of the top-down kit (viewBox 640×420, drummer at the bottom). */
export interface KitPiece {
  id: string;
  keys?: string[];
  label: string;
  tone: PadTone;
  kind: 'cymbal' | 'hihat' | 'drum' | 'kick' | 'pedal' | 'bell' | 'stick';
  /** label anchor */
  lx: number;
  ly: number;
  la: 'start' | 'middle';
  x: number;
  y: number;
  r?: number;
  w?: number;
  h?: number;
  lugs?: number;
  len?: number;
  ang?: number;
}

export type EditorPanel = 'grid' | 'staff' | 'kit';
export type BarsPerLine = 'auto' | 1 | 2 | 3 | 4;
export interface EditorLayout {
  a: EditorPanel;
  b: EditorPanel;
  c: EditorPanel;
  sideW?: number | null;
  padsW?: number | null;
  topF?: number | null;
  staffBpl?: BarsPerLine;
  padBars?: BarsPerLine;
  headHidden?: boolean;
  /** metronome click while the sheet plays */
  click?: boolean;
}
