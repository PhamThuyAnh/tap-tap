import { useEffect, useRef } from 'react';
import { isTouch, reducedMotion } from '@/lib/dom';

/* trail glyphs: quarter, eighth, sixteenth, thirty-second, beamed eighths, beamed sixteenths, sharp, flat, natural */
const NOTE_KINDS = 9;
function drawNote(ctx: CanvasRenderingContext2D, kind: number): void {
  const head = (x: number, y: number): void => {
    ctx.beginPath();
    ctx.ellipse(x, y, 4.2, 3.2, -0.35, 0, Math.PI * 2);
    ctx.fill();
  };
  const stem = (x: number, y1: number, y2: number): void => {
    ctx.fillRect(x, y1, 1.6, y2 - y1);
  };
  const flags = (x: number, y: number, n: number): void => {
    for (let k = 0; k < n; k++) {
      const yy = y + k * 4.2;
      ctx.beginPath();
      ctx.moveTo(x + 1.6, yy);
      ctx.bezierCurveTo(x + 1.6, yy + 3.4, x + 7.6, yy + 4, x + 6.6, yy + 8.6);
      ctx.bezierCurveTo(x + 6, yy + 5.8, x + 3.6, yy + 4.8, x + 1.6, yy + 4.4);
      ctx.fill();
    }
  };
  const beam = (x1: number, y1: number, x2: number, y2: number): void => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x2, y2 + 3);
    ctx.lineTo(x1, y1 + 3);
    ctx.closePath();
    ctx.fill();
  };
  switch (kind) {
    case 0:
      head(-3, 6);
      stem(-0.2, -9, 6);
      break;
    case 1:
      head(-3, 6);
      stem(-0.2, -9, 6);
      flags(-0.2, -9, 1);
      break;
    case 2:
      head(-3, 6);
      stem(-0.2, -11, 6);
      flags(-0.2, -11, 2);
      break;
    case 3:
      head(-3, 6);
      stem(-0.2, -13, 6);
      flags(-0.2, -13, 3);
      break;
    case 4:
      head(-3, 6);
      head(8, 3);
      stem(-0.2, -9, 6);
      stem(10.8, -12, 3);
      beam(-0.2, -9, 12.4, -12);
      break;
    case 5:
      head(-3, 6);
      head(8, 3);
      stem(-0.2, -9, 6);
      stem(10.8, -12, 3);
      beam(-0.2, -9, 12.4, -12);
      beam(-0.2, -4.6, 12.4, -7.6);
      break;
    case 6:
      ctx.fillRect(-2.6, -8, 1.3, 16);
      ctx.fillRect(1.6, -9, 1.3, 16);
      beam(-5.2, -1.6, 5.4, -4);
      beam(-5.2, 3.6, 5.4, 1.2);
      break;
    case 7:
      ctx.fillRect(-3, -11, 1.4, 17.5);
      ctx.save();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = ctx.fillStyle;
      ctx.beginPath();
      ctx.moveTo(-2, 1.2);
      ctx.bezierCurveTo(2.4, -3, 7, 0.4, -2, 6.2);
      ctx.stroke();
      ctx.restore();
      break;
    default:
      ctx.fillRect(-3, -10, 1.3, 15);
      ctx.fillRect(2, -5, 1.3, 15);
      beam(-3, -1.6, 3.3, -3);
      beam(-3, 3.4, 3.3, 2);
      break;
  }
}
/* Music glyphs for the trail (Unicode musical symbols, drawn with the "Noto Music" font): notes, beamed notes, clefs,
   accidentals, rests, hairpins and articulated notes — the same set as a printed symbol chart.
   s = size factor, w = how often it appears, flip = stem down (for a mark above the head), m = mark drawn above. */
interface Glyph {
  g: string;
  s: number;
  w: number;
  flip?: boolean;
  m?: string;
}
const TRAIL_GLYPHS: Glyph[] = [
  { g: '𝅝', s: 1.5, w: 2 },
  { g: '𝅗𝅥', s: 1.15, w: 3 },
  { g: '𝅘𝅥', s: 1.15, w: 5 },
  { g: '𝅘𝅥𝅮', s: 1.15, w: 5 },
  { g: '𝅘𝅥𝅯', s: 1.1, w: 4 },
  { g: '𝅘𝅥𝅰', s: 1.05, w: 2 },
  { g: '♫', s: 1.55, w: 5 },
  { g: '♬', s: 1.55, w: 4 },
  { g: '𝄞', s: 0.85, w: 2 },
  { g: '𝄢', s: 1, w: 2 },
  { g: '𝄡', s: 0.95, w: 1 },
  { g: '♯', s: 1.6, w: 2 },
  { g: '♭', s: 1.6, w: 2 },
  { g: '𝄫', s: 1.5, w: 1 },
  { g: '♮', s: 1.6, w: 1 },
  { g: '𝄪', s: 1.6, w: 1 },
  { g: '𝄻', s: 1.6, w: 1 },
  { g: '𝄼', s: 1.6, w: 1 },
  { g: '𝄽', s: 1.3, w: 1 },
  { g: '𝄾', s: 1.3, w: 1 },
  { g: '𝄿', s: 1.25, w: 1 },
  { g: '𝅀', s: 1.2, w: 1 },
  { g: '𝆒', s: 1.2, w: 1 },
  { g: '𝆓', s: 1.2, w: 1 },
  { g: '𝄐', s: 1.4, w: 1 },
  { g: '𝅘𝅥', s: 1.15, w: 1, flip: true, m: '•' },
  { g: '𝅘𝅥', s: 1.15, w: 1, flip: true, m: '–' },
  { g: '𝅘𝅥', s: 1.15, w: 1, flip: true, m: '>' },
  { g: '𝅘𝅥', s: 1.15, w: 1, flip: true, m: '^' },
];

type RGB = [number, number, number];

/* Hidden score: the whole background is one sheet of music (staves, clefs, bar lines, notes, rests, accidentals) that
   stays still and is invisible. Where the pointer goes it is lit up through a soft round spotlight that fades towards its
   edge; the places just passed keep a fading glow for a moment. */
function buildScore(w: number, h: number, dpr: number, color: string, haveFont: boolean): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(w * dpr));
  off.height = Math.max(1, Math.round(h * dpr));
  const c = off.getContext('2d');
  if (!c) return off;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.strokeStyle = color;
  c.fillStyle = color;
  c.lineWidth = 1;
  c.lineCap = 'round';
  let seed = 20261112;
  const rnd = (): number => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const S = 7.5; /* staff line spacing: a little smaller than the demo's 9 */
  const FS = S * 4;
  const K = S / 9; /* scales the hand-drawn fallback glyphs with the staff */
  const sys = S * 4 + 70;
  let row = 0;
  const NOTES = [2, 3, 3, 3, 4, 4, 5, 1];
  const RESTS = [18, 19, 20, 21];
  const ACC = [11, 12, 14];
  const glyph = (k: number, x: number, y: number, scale: number): void => {
    if (haveFont) {
      const G = TRAIL_GLYPHS[k]!;
      c.font = Math.round(FS * (scale || 1)) + 'px "Noto Music", serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(G.g, x, y);
    } else {
      c.save();
      c.translate(x, y);
      c.scale(1.4 * K * (scale || 1), 1.4 * K * (scale || 1));
      drawNote(c, k % NOTE_KINDS);
      c.restore();
    }
  };
  for (let y0 = 46; y0 < h + sys; y0 += sys, row++) {
    const x0 = 28 + (row % 2) * 14;
    const x1 = w - 28;
    c.globalAlpha = 0.9;
    for (let l = 0; l < 5; l++) {
      c.beginPath();
      c.moveTo(x0, y0 + l * S + 0.5);
      c.lineTo(x1, y0 + l * S + 0.5);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x0, y0 + 4 * S);
    c.stroke();
    c.globalAlpha = 1;
    glyph(row % 3 === 2 ? 9 : 8, x0 + 20, y0 + 2 * S + (row % 3 === 2 ? -S * 0.5 : S * 0.2), row % 3 === 2 ? 1.05 : 1);
    let x = x0 + 58;
    let nextBar = x + 210 + rnd() * 90;
    while (x < x1 - 30) {
      const r = rnd();
      const p = Math.floor(rnd() * 11) - 1;
      const y = y0 + (p * S) / 2;
      if (r < 0.1) {
        glyph(RESTS[Math.floor(rnd() * RESTS.length)]!, x, y0 + 2 * S, 1);
        x += 30;
      } else if (r < 0.28) {
        glyph(rnd() < 0.5 ? 6 : 7, x + 8, y, 1.5);
        x += 50;
      } else {
        if (r > 0.9) {
          glyph(ACC[Math.floor(rnd() * ACC.length)]!, x - 2, y, 1.15);
          x += 14;
        }
        glyph(NOTES[Math.floor(rnd() * NOTES.length)]!, x, y, 1);
        if (p <= -1) {
          c.beginPath();
          c.moveTo(x - 9, y0 - S);
          c.lineTo(x + 7, y0 - S);
          c.stroke();
        }
        if (p >= 9) {
          c.beginPath();
          c.moveTo(x - 9, y0 + 5 * S);
          c.lineTo(x + 7, y0 + 5 * S);
          c.stroke();
        }
        x += 26 + rnd() * 16;
      }
      if (x > nextBar && x < x1 - 40) {
        c.beginPath();
        c.moveTo(x, y0);
        c.lineTo(x, y0 + 4 * S);
        c.stroke();
        x += 24;
        nextBar = x + 210 + rnd() * 90;
      }
    }
    c.beginPath();
    c.moveTo(x1, y0);
    c.lineTo(x1, y0 + 4 * S);
    c.stroke();
  }
  return off;
}

interface Spot {
  x: number;
  y: number;
  t: number;
  ink: string;
}

/** Music notes lit up around the mouse pointer, drawn under the glass. Off on touch and under reduced motion. */
export function CursorTrail() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (reducedMotion() || isTouch()) return;
    const cv = ref.current;
    if (!cv || !cv.getContext) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = cv.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return;
    const canvas: HTMLCanvasElement = cv;
    const R = 60;
    const TRAIL = 900; /* the trail fades faster than the demo's 1.6 s */
    const PEAK = 0.85;
    let lastSpot: Spot | null = null;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let W = 0;
    let H = 0;
    let score: HTMLCanvasElement | null = null;
    let color = '';
    let haveFont = false;
    let colorT = 0;
    let cur: { x: number; y: number; inside: boolean } | null = null;
    let curA = 0;
    let spots: Spot[] = [];
    let raf = 0;
    let lastT = 0;
    let lastMove = 0;
    let pos: { x: number; y: number } | null = null;
    const size = (): void => {
      const r = cv.getBoundingClientRect();
      W = r.width;
      H = r.height;
      cv.width = Math.max(1, Math.round(W * dpr));
      cv.height = Math.max(1, Math.round(H * dpr));
      score = null;
    };
    /* The score is drawn once in plain white and tinted per light spot with the theme colour that stands out most against
       the backdrop right there: the backdrop colour at a point is estimated from the page background and the blurred colour
       blobs (their real positions, sizes, colours and opacity), and the candidate colours are the theme's art, primary,
       accent, ink and background colours: of those that stand out (≥ 2.5:1) the most colourful wins. */
    let pal: RGB[] = [];
    let bgRGB: RGB = [0, 0, 0];
    let blobs: Array<{ x: number; y: number; r: number; c: RGB; a: number }> = [];
    let blobT = 0;
    const tmp = document.createElement('canvas');
    const tctx = tmp.getContext('2d');
    if (!tctx) return;
    const rgbOf = (str: string): RGB => {
      tctx.fillStyle = '#000';
      tctx.fillStyle = str;
      const s = String(tctx.fillStyle);
      if (s[0] === '#') return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
      const m = s.match(/[\d.]+/g);
      return m ? [+m[0]!, +m[1]!, +m[2]!] : [0, 0, 0];
    };
    const lum = (c: RGB): number => {
      const a = c.map((v) => {
        v /= 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * a[0]! + 0.7152 * a[1]! + 0.0722 * a[2]!;
    };
    const contrast = (a: RGB, b: RGB): number => {
      const x = lum(a);
      const y = lum(b);
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    };
    const chroma = (c: RGB): number => (Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2])) / 255;
    const readTheme = (): void => {
      const cs = getComputedStyle(document.documentElement);
      const seen: Record<string, 1> = {};
      pal = ['--art-1', '--art-2', '--art-3', '--primary', '--accent', '--ink', '--bg']
        .map((v) => (cs.getPropertyValue(v) || '').trim())
        .filter((v) => v && !seen[v] && (seen[v] = 1))
        .map(rgbOf);
      bgRGB = rgbOf((cs.getPropertyValue('--bg') || '#000').trim());
    };
    const readBlobs = (now: number): void => {
      if (now - blobT < 120) return;
      blobT = now;
      const art = document.querySelector('.tt-art');
      if (!art) {
        blobs = [];
        return;
      }
      const ao = parseFloat(getComputedStyle(art).opacity) || 1;
      const cr = cv.getBoundingClientRect();
      blobs = Array.from(art.children).map((el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return {
          x: r.left + r.width / 2 - cr.left,
          y: r.top + r.height / 2 - cr.top,
          r: r.width / 2,
          c: rgbOf(s.backgroundColor),
          a: (parseFloat(s.opacity) || 1) * ao,
        };
      });
    };
    const backdropAt = (x: number, y: number): RGB => {
      const c: RGB = [bgRGB[0], bgRGB[1], bgRGB[2]];
      blobs.forEach((b) => {
        const d = Math.hypot(x - b.x, y - b.y);
        const k = Math.max(0, Math.min(1, (b.r + 90 - d) / 180)) * b.a;
        for (let i = 0; i < 3; i++) c[i] = c[i]! * (1 - k) + b.c[i]! * k;
      });
      return c;
    };
    const inkAt = (x: number, y: number): string => {
      /* among colours that clearly stand out (≥ 2.5:1), the most colourful wins (contrast counts up to 4.5:1);
         if none stands out, the highest contrast wins */
      const bg = backdropAt(x, y);
      const acc: { best: RGB | null; bs: number; hi: RGB | null; hc: number } = { best: null, bs: -1, hi: null, hc: 0 };
      pal.forEach((p) => {
        const k = contrast(p, bg);
        if (k > acc.hc) {
          acc.hc = k;
          acc.hi = p;
        }
        if (k >= 2.5) {
          const s = Math.min(4.5, k) * (0.15 + chroma(p));
          if (s > acc.bs) {
            acc.bs = s;
            acc.best = p;
          }
        }
      });
      const pick: RGB | null = acc.best || acc.hi;
      return pick ? 'rgb(' + pick.map(Math.round).join(',') + ')' : 'rgba(0,0,0,.5)';
    };
    const ensureScore = (now: number): void => {
      if (now - colorT > 600 || !color) {
        const cs = getComputedStyle(document.documentElement);
        const key = cs.getPropertyValue('--art-2') + cs.getPropertyValue('--bg');
        colorT = now;
        if (key !== color) {
          color = key;
          readTheme();
        }
      }
      if (!score) score = buildScore(W, H, dpr, '#fff', haveFont);
    };
    const kick = (): void => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    try {
      if (document.fonts && document.fonts.load)
        document.fonts.load('24px "Noto Music"', '𝄞♫').then(
          (l) => {
            haveFont = !!(l && l.length);
            score = null;
            kick();
          },
          () => {},
        );
    } catch {
      /* no font API */
    }
    size();
    /* one light spot: soft round mask × the score × the contrasting ink, drawn through a small scratch canvas */
    const spot = (x: number, y: number, a: number, rad: number, ink: string): void => {
      if (!score || !ctx) return;
      const S = Math.ceil(rad * 2 * dpr);
      if (tmp.width !== S) {
        tmp.width = S;
        tmp.height = S;
      }
      tctx.setTransform(1, 0, 0, 1, 0, 0);
      tctx.globalCompositeOperation = 'source-over';
      tctx.clearRect(0, 0, S, S);
      const g = tctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      /* a soft round light: brightest in the middle and fading smoothly to nothing at the rim (gaussian-like), no solid core */
      (
        [
          [0, 1],
          [0.18, 0.86],
          [0.36, 0.6],
          [0.54, 0.34],
          [0.72, 0.14],
          [0.86, 0.04],
          [1, 0],
        ] as Array<[number, number]>
      ).forEach((s) => g.addColorStop(s[0], 'rgba(0,0,0,' + (a * s[1]).toFixed(3) + ')'));
      tctx.fillStyle = g;
      tctx.fillRect(0, 0, S, S);
      tctx.globalCompositeOperation = 'source-in';
      tctx.drawImage(score, Math.round((x - rad) * dpr), Math.round((y - rad) * dpr), S, S, 0, 0, S, S);
      tctx.fillStyle = ink;
      tctx.fillRect(0, 0, S, S);
      ctx.drawImage(tmp, Math.round((x - rad) * dpr), Math.round((y - rad) * dpr));
    };
    function frame(now: number): void {
      if (!ctx) return;
      const dt = lastT ? now - lastT : 16;
      lastT = now;
      ensureScore(now);
      /* the light only lives while the pointer moves: it eases in on movement and, once the pointer rests
         (about 0.15 s without moving) or leaves, it fades away over roughly half a second */
      if (curA < 0.004 && !(cur && cur.inside && now - lastMove < 150)) pos = null;
      const target = cur && cur.inside && now - lastMove < 150 ? 1 : 0;
      curA += (target - curA) * Math.min(1, dt / (target ? 60 : 180));
      spots = spots.filter((s) => now - s.t < TRAIL);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      readBlobs(now);
      spots.forEach((s) => {
        const f = 1 - (now - s.t) / TRAIL;
        const e2 = f * f * (3 - 2 * f);
        spot(s.x, s.y, PEAK * 0.62 * e2, R * 1.1 * (0.8 + 0.2 * e2), s.ink);
      });
      if (cur) {
        if (!pos) pos = { x: cur.x, y: cur.y };
        const k = Math.min(1, dt / 40);
        pos.x += (cur.x - pos.x) * k;
        pos.y += (cur.y - pos.y) * k;
      }
      if (cur && pos && curA > 0.004) spot(pos.x, pos.y, PEAK * curA, R * 1.15, inkAt(pos.x, pos.y));
      const moving = spots.length > 0 || Math.abs(target - curA) > 0.004 || target === 1;
      if (moving) raf = requestAnimationFrame(frame);
      else {
        raf = 0;
        lastT = 0;
      }
    }
    const onMove = (e: PointerEvent): void => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      const r = cv.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const inside = x >= 0 && y >= 0 && x <= r.width && y <= r.height;
      const now = performance.now();
      /* a trail of soft lights along the path, spaced ~0.65 radius apart so neighbours only overlap at their faint rims:
         a long stroke leaves a smooth band that fades out over ~0.9 s, never a solid streak */
      if (inside && (!lastSpot || Math.hypot(x - lastSpot.x, y - lastSpot.y) > R * 0.65)) {
        lastSpot = { x, y, t: now, ink: inkAt(x, y) };
        spots.push(lastSpot);
      }
      if (spots.length > 80) spots.splice(0, spots.length - 80);
      cur = { x, y, inside };
      lastMove = now;
      kick();
    };
    const onLeave = (): void => {
      if (cur) {
        cur.inside = false;
        kick();
      }
    };
    const onHide = (): void => {
      if (document.hidden) {
        spots = [];
        if (cur) cur.inside = false;
        curA = 0;
        kick();
      }
    };
    /* the score is rebuilt once the size settles (a browser pane opening resizes the window many times a second; the
       rebuild is costly and must not stall the audio scheduler) */
    let sizeT: ReturnType<typeof setTimeout> | undefined;
    const sizeSoon = (): void => {
      clearTimeout(sizeT);
      sizeT = setTimeout(() => {
        size();
        kick();
      }, 200);
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sizeSoon) : null;
    if (ro) ro.observe(cv);
    window.addEventListener('pointermove', onMove, { passive: true });
    const onOut = (e: MouseEvent): void => {
      if (!e.relatedTarget) onLeave();
    };
    window.addEventListener('mouseout', onOut);
    window.addEventListener('blur', onLeave);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('resize', sizeSoon);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('mouseout', onOut);
      window.removeEventListener('blur', onLeave);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('resize', sizeSoon);
      clearTimeout(sizeT);
      if (ro) ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return <canvas ref={ref} className="tt-trail" aria-hidden />;
}
