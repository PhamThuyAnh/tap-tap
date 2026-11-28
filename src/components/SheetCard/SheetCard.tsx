import { cx } from '@/lib/cx';
import { fmtDate } from '@/data/sheetFile';
import { t } from '@/i18n';
import { type DrumPattern, type Lang } from '@/data/types';
import { IconButton } from '../IconButton/IconButton';

/** Three rows for the first bar: cymbals and hats, snare and toms (cross stick too), kick and hi-hat pedal. */
export function MiniPattern({ pattern }: { pattern?: DrumPattern | number[][] }) {
  const p = pattern || {};
  const join = (ids: string[]): number[] => {
    const out: number[] = [];
    if (Array.isArray(p)) return out;
    ids.forEach((id) => (p[id] || []).forEach((s) => s < 16 && !out.includes(s) && out.push(s)));
    return out;
  };
  const rows: number[][] = Array.isArray(p)
    ? p
    : [
        join(['hihat', 'ride', 'ridebell', 'crash', 'crash2']),
        join(['snare', 'xstick', 'tom1', 'tom2', 'floor']),
        join(['kick', 'hhpedal']),
      ];
  const tones = ['hihat', 'snare', 'kick'];
  return (
    <div className="tt-mini" aria-hidden>
      {rows.slice(0, 3).map((r, i) => {
        const cells = [];
        for (let s = 0; s < 16; s++)
          cells.push(<span key={s} className={cx('tt-mini__c', r.includes(s) && 'is-on tt-tone--' + tones[i])} />);
        return (
          <div key={i} className="tt-mini__r">
            {cells}
          </div>
        );
      })}
    </div>
  );
}

export interface SheetCardProps {
  title: string;
  bpm?: number;
  timeSignature?: string;
  bars?: number;
  created?: string;
  updated?: string;
  pattern?: DrumPattern | number[][];
  href?: string;
  lang?: Lang;
  onOpen?: () => void;
  onRename?: () => void;
  onDuplicate?: () => void;
  onExport?: () => void;
  onDelete?: () => void;
  className?: string;
}

/** A sheet in the library: mini pattern, title (opens it), metadata, and rename / duplicate / export / delete. */
export function SheetCard({
  title,
  bpm,
  timeSignature,
  bars,
  created,
  updated,
  pattern,
  href,
  lang = 'en',
  onOpen,
  onRename,
  onDuplicate,
  onExport,
  onDelete,
  className,
}: SheetCardProps) {
  const c = t(lang).card;
  const meta = [bpm ? bpm + ' BPM' : null, timeSignature, bars ? bars + (bars === 1 ? c.bar : c.bars) : null]
    .filter(Boolean)
    .join(' · ');
  const dates = [
    created ? c.created + ' ' + fmtDate(created, lang) : null,
    updated ? c.updated + ' ' + fmtDate(updated, lang) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <article className={cx('tt-scard', className)}>
      <MiniPattern pattern={pattern} />
      <div className="tt-scard__body">
        <h3 className="tt-scard__title">
          <a
            href={href || '#'}
            className="tt-scard__link"
            onClick={
              onOpen
                ? (e) => {
                    e.preventDefault();
                    onOpen();
                  }
                : undefined
            }
          >
            {title}
          </a>
        </h3>
        <p className="tt-scard__meta">{meta}</p>
        {dates ? <p className="tt-scard__time">{dates}</p> : null}
      </div>
      <div className="tt-scard__actions">
        <IconButton icon="pencil" label={c.rename} onClick={onRename} />
        <IconButton icon="copy" label={c.duplicate} onClick={onDuplicate} />
        <IconButton icon="download" label={c.exp} onClick={onExport} />
        <IconButton icon="trash" label={c.del} className="tt-iconbtn--danger" onClick={onDelete} />
      </div>
    </article>
  );
}
