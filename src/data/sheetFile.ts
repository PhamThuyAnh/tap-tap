import { clampBpm, isMeter } from './lanes';
import { type Lang, type Sheet, type SheetData } from './types';

/** Version of the exported .taptap.json file. */
export const FILE_FORMAT = 1;
export const FILE_EXT = '.taptap.json';

interface SheetFile {
  app: 'tap&tap';
  format: number;
  sheet: SheetData;
}

/** The exported file never carries the browser id. */
export function sheetToJson(sheet: SheetData | Sheet): string {
  const { id: _id, ...data } = sheet as Sheet;
  return JSON.stringify({ app: 'tap&tap', format: FILE_FORMAT, sheet: data } satisfies SheetFile, null, 2);
}

/** Returns a sheet or throws; never touches existing data. */
export function sheetFromJson(text: string): SheetData {
  const d = JSON.parse(text) as Partial<SheetFile> | null;
  if (!d || d.app !== 'tap&tap' || typeof d.format !== 'number' || !d.sheet) throw new Error('not a tap&tap sheet');
  if (d.format > FILE_FORMAT) throw new Error('made by a newer version');
  const s = d.sheet as Partial<SheetData>;
  if (
    typeof s.title !== 'string' ||
    typeof s.bpm !== 'number' ||
    !isMeter(s.meter) ||
    typeof s.pattern !== 'object' ||
    !s.pattern
  )
    throw new Error('missing fields');
  return {
    title: s.title,
    bpm: clampBpm(s.bpm),
    meter: s.meter,
    bars: Math.max(1, (s.bars ?? 1) | 0),
    pattern: s.pattern,
    marks: s.marks || {},
    repeats: s.repeats || [],
    created: s.created,
    updated: s.updated,
  };
}

export function safeFileName(title: string | undefined): string {
  return (title || 'sheet').replace(/[\\/:*?"<>|]+/g, '-') + FILE_EXT;
}

/** Saves the sheet as a .taptap.json download. */
export function exportSheet(sheet: SheetData | Sheet): void {
  try {
    const blob = new Blob([sheetToJson(sheet)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = safeFileName(sheet.title);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  } catch {
    /* download unavailable */
  }
}

export function fmtDate(iso: string | undefined, lang: Lang): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  try {
    return d.toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

let sid = 0;
export function newId(): string {
  return 's' + Date.now().toString(36) + ++sid;
}
