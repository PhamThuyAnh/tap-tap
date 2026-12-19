import { createElement, type SVGProps } from 'react';
import { cx } from '@/lib/cx';

/* 24px outline set, 2px stroke, round caps and joins, drawn in currentColor. Filled shapes only for state (play, stop…). */
type Part = [tag: 'path' | 'circle' | 'rect', attrs: Record<string, string | number>];
const ICONS = {
  tostart: [
    ['path', { d: 'M6.5 5v14' }],
    ['path', { d: 'M19 5.5v13l-10-6.5z', fill: 'currentColor', stroke: 'none' }],
  ],
  play: [['path', { d: 'M7 4.5v15l12.5-7.5z', fill: 'currentColor', stroke: 'none' }]],
  stop: [['rect', { x: 6, y: 6, width: 12, height: 12, rx: 2, fill: 'currentColor', stroke: 'none' }]],
  pause: [
    ['rect', { x: 6, y: 5, width: 4, height: 14, rx: 1, fill: 'currentColor', stroke: 'none' }],
    ['rect', { x: 14, y: 5, width: 4, height: 14, rx: 1, fill: 'currentColor', stroke: 'none' }],
  ],
  plus: [['path', { d: 'M12 5v14M5 12h14' }]],
  minus: [['path', { d: 'M5 12h14' }]],
  'arrow-right': [['path', { d: 'M5 12h14M13 6l6 6-6 6' }]],
  'arrow-left': [['path', { d: 'M19 12H5M11 6l-6 6 6 6' }]],
  check: [['path', { d: 'M5 12.5l4.5 4.5L19 7.5' }]],
  x: [['path', { d: 'M6 6l12 12M18 6L6 18' }]],
  record: [['circle', { cx: 12, cy: 12, r: 6.5, fill: 'currentColor', stroke: 'none' }]],
  restore: [
    ['path', { d: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3' }],
    ['path', { d: 'M4.5 4.5v4h4' }],
  ],
  help: [
    ['circle', { cx: 12, cy: 12, r: 9 }],
    ['path', { d: 'M9.6 9.4a2.5 2.5 0 0 1 4.8 1c0 1.7-2.4 2.1-2.4 3.6' }],
    ['circle', { cx: 12, cy: 17.2, r: 1.1, fill: 'currentColor', stroke: 'none' }],
  ],
  list: [
    ['path', { d: 'M8.5 6.5h11M8.5 12h11M8.5 17.5h11' }],
    ['circle', { cx: 4.8, cy: 6.5, r: 1.1, fill: 'currentColor', stroke: 'none' }],
    ['circle', { cx: 4.8, cy: 12, r: 1.1, fill: 'currentColor', stroke: 'none' }],
    ['circle', { cx: 4.8, cy: 17.5, r: 1.1, fill: 'currentColor', stroke: 'none' }],
  ],
  grid: [
    ['rect', { x: 4, y: 4, width: 7, height: 7, rx: 1.5 }],
    ['rect', { x: 13, y: 4, width: 7, height: 7, rx: 1.5 }],
    ['rect', { x: 4, y: 13, width: 7, height: 7, rx: 1.5 }],
    ['rect', { x: 13, y: 13, width: 7, height: 7, rx: 1.5 }],
  ],
  pencil: [
    ['path', { d: 'M15.5 4.5l4 4L8 20H4v-4z' }],
    ['path', { d: 'M13 7l4 4' }],
  ],
  copy: [
    ['rect', { x: 9, y: 9, width: 11, height: 11, rx: 2 }],
    ['path', { d: 'M5 15V6a2 2 0 0 1 2-2h8' }],
  ],
  download: [['path', { d: 'M12 4v11M7 10.5l5 5 5-5M5 20h14' }]],
  upload: [['path', { d: 'M12 16V5M7 9.5l5-5 5 5M5 20h14' }]],
  wave: [['path', { d: 'M4 10v4M8 7v10M12 4v16M16 8v8M20 10.5v3' }]],
  printer: [
    ['path', { d: 'M7 9V4h10v5' }],
    ['rect', { x: 4, y: 9, width: 16, height: 8, rx: 2 }],
    ['path', { d: 'M7 14h10v6H7z' }],
  ],
  trash: [
    ['path', { d: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13' }],
    ['path', { d: 'M10.5 11v5M13.5 11v5' }],
  ],
  undo: [
    ['path', { d: 'M9 14L4.5 9.5 9 5' }],
    ['path', { d: 'M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3' }],
  ],
  redo: [
    ['path', { d: 'M15 14l4.5-4.5L15 5' }],
    ['path', { d: 'M19.5 9.5H10a5.5 5.5 0 0 0 0 11h3' }],
  ],
  repeat: [
    ['path', { d: 'M17 3.5l3 3-3 3' }],
    ['path', { d: 'M4 11.5v-1a4 4 0 0 1 4-4h12' }],
    ['path', { d: 'M7 20.5l-3-3 3-3' }],
    ['path', { d: 'M20 12.5v1a4 4 0 0 1-4 4H4' }],
  ],
  save: [
    ['path', { d: 'M5 4h11l3 3v13H5z' }],
    ['path', { d: 'M8 4v5h7V4M8 20v-6h8v6' }],
  ],
  globe: [
    ['circle', { cx: 12, cy: 12, r: 9 }],
    ['path', { d: 'M3 12h18M12 3c2.5 2.7 3.5 5.7 3.5 9s-1 6.3-3.5 9c-2.5-2.7-3.5-5.7-3.5-9s1-6.3 3.5-9z' }],
  ],
  metronome: [
    ['path', { d: 'M9 3.5h6L19 20.5H5z' }],
    ['path', { d: 'M12 16l5-9' }],
    ['path', { d: 'M7.5 16h9' }],
  ],
  sheet: [
    ['path', { d: 'M9 17.5V5.5l11-2v12' }],
    ['circle', { cx: 6.5, cy: 17.5, r: 2.5 }],
    ['circle', { cx: 17.5, cy: 15.5, r: 2.5 }],
  ],
  pads: [
    ['rect', { x: 4, y: 4, width: 7, height: 7, rx: 1.5 }],
    ['rect', { x: 13, y: 4, width: 7, height: 7, rx: 1.5 }],
    ['rect', { x: 4, y: 13, width: 7, height: 7, rx: 1.5 }],
    ['rect', { x: 13, y: 13, width: 7, height: 7, rx: 1.5, fill: 'currentColor' }],
  ],
  palette: [
    [
      'path',
      {
        d: 'M12 3.5a8.5 8.5 0 0 0 0 17c1.4 0 2-.9 2-1.9 0-1.2-1-1.6-1-2.6 0-.9.7-1.5 1.7-1.5H17a3.5 3.5 0 0 0 3.5-3.5c0-4.1-3.8-7.5-8.5-7.5z',
      },
    ],
    ['circle', { cx: 7.5, cy: 11, r: 1.2, fill: 'currentColor' }],
    ['circle', { cx: 10.5, cy: 7.5, r: 1.2, fill: 'currentColor' }],
    ['circle', { cx: 15, cy: 7.8, r: 1.2, fill: 'currentColor' }],
  ],
  branch: [
    ['circle', { cx: 6, cy: 6, r: 2.2 }],
    ['circle', { cx: 6, cy: 18, r: 2.2 }],
    ['circle', { cx: 18, cy: 7, r: 2.2 }],
    ['path', { d: 'M6 8.2v7.6M18 9.2c0 4.5-6 3.6-11.2 6.9' }],
  ],
  briefcase: [
    ['rect', { x: 3, y: 7, width: 18, height: 13, rx: 2.5 }],
    ['path', { d: 'M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12.5h18' }],
  ],
  bug: [
    ['rect', { x: 7, y: 7, width: 10, height: 13, rx: 5 }],
    [
      'path',
      { d: 'M12 11v9M7 12H3.5M20.5 12H17M7.5 17l-3 2M16.5 17l3 2M7.5 8.5 5 6M16.5 8.5 19 6M9.5 7a2.5 2.5 0 0 1 5 0' },
    ],
  ],
  keyboard: [
    ['rect', { x: 2.5, y: 6, width: 19, height: 12, rx: 2 }],
    ['path', { d: 'M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M8 14h8' }],
  ],
  clock: [
    ['circle', { cx: 12, cy: 12, r: 9 }],
    ['path', { d: 'M12 7v5l3 2' }],
  ],
  tap: [
    ['circle', { cx: 12, cy: 12, r: 3 }],
    ['path', { d: 'M12 3.5a8.5 8.5 0 0 1 8.5 8.5M12 20.5A8.5 8.5 0 0 1 3.5 12' }],
  ],
  'eye-off': [
    ['path', { d: 'M3 3l18 18' }],
    [
      'path',
      {
        d: 'M10.6 5.7A10.6 10.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17.6 17.6 0 0 1-3.2 4M6.6 6.7C3.9 8.4 2.5 12 2.5 12S6 18.5 12 18.5c1.8 0 3.4-.6 4.7-1.4',
      },
    ],
    ['path', { d: 'M9.9 9.9a3 3 0 0 0 4.2 4.2' }],
  ],
  'chevron-left': [['path', { d: 'M15 6l-6 6 6 6' }]],
  'chevron-right': [['path', { d: 'M9 6l6 6-6 6' }]],
  'chevron-up': [['path', { d: 'M6 15l6-6 6 6' }]],
  'chevron-down': [['path', { d: 'M6 9l6 6 6-6' }]],
  grip: [
    ['circle', { cx: 9, cy: 6, r: 1.3, fill: 'currentColor', stroke: 'none' }],
    ['circle', { cx: 15, cy: 6, r: 1.3, fill: 'currentColor', stroke: 'none' }],
    ['circle', { cx: 9, cy: 12, r: 1.3, fill: 'currentColor', stroke: 'none' }],
    ['circle', { cx: 15, cy: 12, r: 1.3, fill: 'currentColor', stroke: 'none' }],
    ['circle', { cx: 9, cy: 18, r: 1.3, fill: 'currentColor', stroke: 'none' }],
    ['circle', { cx: 15, cy: 18, r: 1.3, fill: 'currentColor', stroke: 'none' }],
  ],
  eye: [
    ['path', { d: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z' }],
    ['circle', { cx: 12, cy: 12, r: 3 }],
  ],
  info: [
    ['circle', { cx: 12, cy: 12, r: 9 }],
    ['path', { d: 'M12 11v6M12 7.5h.01' }],
  ],
  alert: [
    ['path', { d: 'M12 3.5l9.5 16.5h-19z' }],
    ['path', { d: 'M12 10v4.5M12 17.5h.01' }],
  ],
} satisfies Record<string, Part[]>;

export type IconName = keyof typeof ICONS;
export const ICON_NAMES = Object.keys(ICONS) as IconName[];

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName;
  size?: number;
  /** Only when the icon stands alone and carries meaning. */
  label?: string;
}

export function Icon({ name, size = 20, label, className, ...rest }: IconProps) {
  const parts: Part[] = ICONS[name] || ICONS.info;
  return (
    <svg
      className={cx('tt-icon', className)}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      {...rest}
    >
      {parts.map((p, i) => createElement(p[0], { key: i, ...p[1] }))}
    </svg>
  );
}
