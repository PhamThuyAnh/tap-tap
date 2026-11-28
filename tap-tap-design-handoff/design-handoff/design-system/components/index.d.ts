import type * as React from 'react';

export type Lang = 'en' | 'vi';
export type Page = 'metronome' | 'sheets';
export type PadTone = 'cymbal' | 'hihat' | 'snare' | 'tom' | 'kick';
export type Meter = '2/4' | '3/4' | '4/4' | '6/8';
export type Articulation = 'accent' | 'ghost' | 'flam' | 'open';
export type EditorTool = 'note' | Articulation;
export type IconName = 'play' | 'stop' | 'pause' | 'plus' | 'minus' | 'arrow-right' | 'arrow-left' | 'check' | 'x' | 'pencil' | 'copy' | 'download' | 'upload' | 'printer' | 'trash' | 'undo' | 'redo' | 'repeat' | 'save' | 'globe' | 'metronome' | 'sheet' | 'pads' | 'palette' | 'help' | 'list' | 'grid' | 'branch' | 'briefcase' | 'bug' | 'keyboard' | 'clock' | 'tap' | 'eye' | 'eye-off' | 'chevron-left' | 'chevron-right' | 'chevron-up' | 'chevron-down' | 'grip' | 'info' | 'alert';

/** A lane of the pad grid / a voice on the staff. pos = staff position in half-spaces below the top line (F5 = 0, kick F4 = 7, hi-hat pedal D4 = 9). */
export interface DrumLane { id: string; label: string; tone: PadTone; pos: number; head: 'x' | 'n'; key?: string; key2?: string; foot?: boolean }
/** Pattern: lane id → sorted step indices (0-based across all bars, 1/16 steps). */
export type DrumPattern = Record<string, number[]>;
/** Marks: "laneId:step" → articulation. */
export type DrumMarks = Record<string, Articulation>;
/** A sheet as saved in IndexedDB and in the exported JSON file. */
export interface Sheet { id?: string; title: string; bpm: number; meter: Meter; bars: number; pattern: DrumPattern; marks?: DrumMarks; repeats?: number[]; created?: string; updated?: string }

export interface WordmarkProps { size?: 'sm' | 'md' | 'lg'; href?: string; className?: string }
export declare function Wordmark(props: WordmarkProps): React.ReactElement;

export interface IconProps extends React.SVGProps<SVGSVGElement> { name: IconName; size?: number; /** Only when the icon stands alone and carries meaning. */ label?: string }
export declare function Icon(props: IconProps): React.ReactElement;

/** Rounded-rectangle button with rest shadow, 1px hover lift and 1px press sink. */
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md' | 'lg'; icon?: IconName; iconRight?: IconName; block?: boolean; href?: string; as?: string }
export declare function Button(props: ButtonProps): React.ReactElement;

/** Rounded-square icon-only button. Add className "tt-iconbtn--danger" for delete. */
export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { icon: IconName; /** Keycap badge text, e.g. '↑' or 'Ctrl Z'. */ shortcut?: string; label: string; variant?: 'ghost' | 'outline' | 'solid'; size?: 'sm' | 'md'; active?: boolean }
export declare function IconButton(props: IconButtonProps): React.ReactElement;

export interface NavBarProps { /** Logo click; default reloads the page. */ onLogoClick?: () => void; theme?: ThemeId; onThemeChange?: (t: ThemeId) => void; showKeys?: boolean; onShowKeysChange?: (v: boolean) => void; page?: Page; defaultPage?: Page; onPageChange?: (p: Page) => void; lang?: Lang; defaultLang?: Lang; onLangChange?: (l: Lang) => void; /** Shows the keyboard-shortcuts button (desktop). */ onShortcutsClick?: () => void; homeHref?: string; className?: string }
export declare function NavBar(props: NavBarProps): React.ReactElement;

/** NavBar + the two pages on a track that slides horizontally. */
export type ThemeId = 'light' | 'dark' | 'neon' | 'royal' | 'volt' | 'orchid';
export interface FooterLink { icon?: IconName; label: string; href: string }
export interface AppFooterProps { author?: string; year?: number; version?: string; build?: string; links?: FooterLink[]; repoUrl?: string; lang?: Lang; className?: string }
/** Credit line under both pages. */
export declare function AppFooter(props: AppFooterProps): React.ReactElement;
export interface TourStep { page?: string; target: string; title: string; text: string }
export interface TourProps { steps: TourStep[]; lang?: Lang; onClose: () => void }
/** Guided walkthrough with a spotlight and a step card. */
export declare function Tour(props: TourProps): React.ReactElement | null;
export interface PageHeaderProps { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; className?: string }
export declare function PageHeader(props: PageHeaderProps): React.ReactElement;
/** Music notes drifting up from the mouse pointer, drawn under the glass. Off on touch and under reduced motion. */
export declare function CursorTrail(): React.ReactElement;
export declare const THEMES: { id: ThemeId; name: Record<Lang, string>; sw: [string, string, string] }[];

export interface AppShellProps { /** false hides the ? tour button. */ tour?: boolean; tourSteps?: TourStep[]; /** Keep the browser's right-click menu (default: blocked except in text fields). */ nativeContextMenu?: boolean; footer?: React.ReactNode | ((lang: Lang) => React.ReactNode); theme?: ThemeId; defaultTheme?: ThemeId; onThemeChange?: (t: ThemeId) => void; applyTheme?: boolean; themes?: boolean; showKeys?: boolean; defaultShowKeys?: boolean; onShowKeysChange?: (v: boolean) => void; metronome: React.ReactNode | ((lang: Lang) => React.ReactNode); sheets: React.ReactNode | ((lang: Lang) => React.ReactNode); page?: Page; defaultPage?: Page; onPageChange?: (p: Page) => void; lang?: Lang; defaultLang?: Lang; onLangChange?: (l: Lang) => void; onShortcutsClick?: () => void; height?: string | number; className?: string }
export declare function AppShell(props: AppShellProps): React.ReactElement;

export interface SegmentOption<V> { value: V; label?: React.ReactNode; icon?: IconName; title?: string; /** Desktop shortcut shown as a keycap. */ key?: string }
export interface SegmentedControlProps<V = string> { options: SegmentOption<V>[]; value?: V; defaultValue?: V; onChange?: (v: V) => void; label: string; size?: 'sm' | 'md'; block?: boolean; disabled?: boolean; showKeys?: boolean; className?: string }
export declare function SegmentedControl<V = string>(props: SegmentedControlProps<V>): React.ReactElement;

export interface SwitchProps { label?: React.ReactNode; checked?: boolean; defaultChecked?: boolean; onChange?: (v: boolean) => void; disabled?: boolean; className?: string }
export declare function Switch(props: SwitchProps): React.ReactElement;

export interface BadgeProps { tone?: 'neutral' | 'primary' | 'accent' | 'danger'; icon?: IconName; children: React.ReactNode; className?: string }
export declare function Badge(props: BadgeProps): React.ReactElement;

export interface TextFieldProps extends React.InputHTMLAttributes<HTMLInputElement> { label?: React.ReactNode; hint?: React.ReactNode; error?: React.ReactNode; icon?: IconName; action?: React.ReactNode }
export declare function TextField(props: TextFieldProps): React.ReactElement;

export interface DialogProps { open: boolean; title: React.ReactNode; children?: React.ReactNode; confirmLabel?: string; cancelLabel?: string; confirmIcon?: IconName; tone?: 'default' | 'danger'; onConfirm?: () => void; onCancel?: () => void; /** Position inside the nearest positioned container instead of the viewport. */ inline?: boolean; className?: string }
export declare function Dialog(props: DialogProps): React.ReactElement | null;

export interface ToastProps { tone?: 'success' | 'danger' | 'info'; title: React.ReactNode; message?: React.ReactNode; icon?: IconName; onClose?: () => void; closeLabel?: string; className?: string }
export declare function Toast(props: ToastProps): React.ReactElement;

export interface KeyHintProps { keyLabel: string; label?: React.ReactNode; tone?: PadTone; active?: boolean; className?: string }
export declare function KeyHint(props: KeyHintProps): React.ReactElement;

export interface ShortcutBarProps { lang?: Lang; context?: 'metronome' | 'editor'; items?: [string, string][]; className?: string; style?: React.CSSProperties }
export declare function ShortcutBar(props: ShortcutBarProps): React.ReactElement;

/** Rounded-square Play/Stop. 72px uses radius-md, smaller uses radius-sm. */
export interface PlayButtonProps { /** e.g. 'Space' — shows a keycap badge. */ shortcut?: string; playing?: boolean; onChange?: (playing: boolean) => void; size?: number; playLabel?: string; stopLabel?: string; className?: string }
export declare function PlayButton(props: PlayButtonProps): React.ReactElement;

/** Drawn pyramid metronome; the arm swings to `side` over `swingMs` (one beat). */
export interface MetronomeArtProps { playing?: boolean; /** Beats since Play (1 = first). */ beatN?: number; /** performance.now() of the last click. */ beatT?: number; /** One beat in ms. */ beatMs?: number; bpm?: number; down?: boolean; size?: number; label?: string; className?: string }
export declare function MetronomeArt(props: MetronomeArtProps): React.ReactElement;

export interface BeatIndicatorPropsExtra { /** One beat in ms (lg drop timing). */ stepMs?: number }
export interface BeatIndicatorProps { beats?: number; current?: number; numbers?: boolean; label?: string; className?: string }
export declare function BeatIndicator(props: BeatIndicatorProps): React.ReactElement;

export interface MetronomeProps {
  /** 50–250, default 120. */ bpm?: number; defaultBpm?: number; onBpmChange?: (v: number) => void;
  meter?: Meter; defaultMeter?: Meter; onMeterChange?: (m: Meter) => void;
  /** 1 = 1/4, 2 = 1/8, 3 = 1/8 triplets, 4 = 1/16. Ignored in 6/8. */ subdivision?: 1 | 2 | 3 | 4; defaultSubdivision?: 1 | 2 | 3 | 4; onSubdivisionChange?: (v: number) => void;
  /** Sound of beat 1 (always accented). */ accentSound?: 'click' | 'wood'; defaultAccentSound?: 'click' | 'wood'; onAccentSoundChange?: (v: 'click' | 'wood') => void;
  playing?: boolean; onPlayingChange?: (v: boolean) => void;
  /** Global keyboard shortcuts; pass false on touch screens. */ shortcuts?: boolean; lang?: Lang; mute?: boolean; className?: string;
}
export declare function Metronome(props: MetronomeProps): React.ReactElement;

export interface SheetCardProps { title: string; bpm?: number; timeSignature?: string; bars?: number; created?: string; updated?: string; pattern?: DrumPattern | number[][]; href?: string; lang?: Lang; onOpen?: () => void; onRename?: () => void; onDuplicate?: () => void; onExport?: () => void; onDelete?: () => void; className?: string }
export declare function SheetCard(props: SheetCardProps): React.ReactElement;

export interface SheetLibraryProps { /** Sample sheets that "Restore sample sheets" puts back. */ samples?: Sheet[]; onRestoreSamples?: () => void; sheets?: Sheet[]; defaultSheets?: Sheet[]; onSheetsChange?: (s: Sheet[]) => void; onOpen?: (id: string) => void; onCreate?: () => void; lang?: Lang; inlineDialogs?: boolean; className?: string }
export declare function SheetLibrary(props: SheetLibraryProps): React.ReactElement;

export interface DrumPadGridProps { /** Pad height in px when it differs from cell (the width). */ cellH?: number; onContext?: (laneId: string, step: number, x: number, y: number) => void; showKeys?: boolean; fromBar?: number; barCount?: number; barsPerLine?: number; /** Pad size in px. */ cell?: number; barLabel?: string; value?: DrumPattern; defaultValue?: DrumPattern; onChange?: (p: DrumPattern) => void; marks?: DrumMarks; defaultMarks?: DrumMarks; onMarksChange?: (m: DrumMarks) => void; /** One callback for both. */ onEdit?: (p: DrumPattern, m: DrumMarks) => void; tool?: EditorTool; beatsPerBar?: number; stepsPerBeat?: number; bars?: number; repeats?: number[]; playhead?: number | null; cursor?: number; onCursorChange?: (step: number) => void; lanes?: DrumLane[]; label?: string; className?: string }
export declare function DrumPadGrid(props: DrumPadGridProps): React.ReactElement;

export interface DrumStaffProps { hoverText?: { add: string; remove: string }; onContext?: (laneId: string, step: number, x: number, y: number) => void; /** New line after this many bars. */ barsPerLine?: number; fromBar?: number; barCount?: number; editable?: boolean; onPick?: (step: number, laneId: string) => void; onCursor?: (step: number) => void; value?: DrumPattern; marks?: DrumMarks; repeats?: number[]; beatsPerBar?: number; stepsPerBeat?: number; bars?: number; meter?: string; playhead?: number | null; cursor?: number | null; title?: React.ReactNode; showCounts?: boolean; final?: boolean; space?: number; stepWidth?: number; lanes?: DrumLane[]; label?: string; className?: string }
export declare function DrumStaff(props: DrumStaffProps): React.ReactElement;

/** A piece of the top-down kit (viewBox 640×420, drummer at the bottom). */
export interface KitPiece { id: string; keys?: string[]; label: string; tone: PadTone; kind: 'cymbal' | 'hihat' | 'drum' | 'kick' | 'pedal'; x: number; y: number; r?: number; w?: number; h?: number; lugs?: number }
export interface DrumKitProps { /** Changes every playback step; the pieces in active blink once per step. */ activeKey?: number | null; showKeys?: boolean; pulse?: { id: string | null; n: number }; onHit?: (laneId: string) => void; /** Lane ids sounding now (playback). */ active?: string[]; sound?: boolean; showLabels?: boolean; pieces?: KitPiece[]; label?: string; className?: string }
export declare function DrumKit(props: DrumKitProps): React.ReactElement;

export type EditorPanel = 'grid' | 'staff' | 'kit';
export type EditorSlots = { a: EditorPanel; b: EditorPanel; c: EditorPanel; sideW?: number | null; padsW?: number | null; topF?: number | null; staffBpl?: 'auto' | 1 | 2 | 3 | 4; padBars?: 'auto' | 1 | 2 | 3 | 4 };
export interface SheetEditorProps { /** Persist the sheet; called 600ms after the last edit. Resolve to show the Saved toast, reject to show the error. */ onSave?: (doc: Sheet) => void | Promise<void>; layout?: EditorSlots; defaultLayout?: EditorSlots; onLayoutChange?: (l: EditorSlots & { headHidden?: boolean }) => void; hiddenPanels?: EditorPanel[]; defaultHiddenPanels?: EditorPanel[]; onHiddenPanelsChange?: (p: EditorPanel[]) => void; defaultSheet?: Partial<Sheet>; onChange?: (s: Sheet) => void; onBack?: () => void; lang?: Lang; shortcuts?: boolean; mute?: boolean; className?: string }
export declare function SheetEditor(props: SheetEditorProps): React.ReactElement;

export declare const LANES: DrumLane[];
export declare const KIT: KitPiece[];
export declare function detectLang(): Lang;
export declare function sheetToJson(sheet: Sheet): string;
/** Throws when the text is not a valid tap&tap sheet file. */
export declare function sheetFromJson(text: string): Sheet;
/** One-shot samples per drum voice (data: URI, ArrayBuffer or same-origin URL); missing voices use the synth. */
export declare function setDrumSamples(map: Partial<Record<'kick' | 'snare' | 'tom1' | 'tom2' | 'floor' | 'hihat' | 'hihatOpen' | 'hhpedal' | 'crash' | 'crash2' | 'ride', string | ArrayBuffer>>): void;
/** Called on every drum sound. */
export declare function setDrumListener(fn: ((voice: string, mark: string | null, fromSample: boolean) => void) | null): void;
