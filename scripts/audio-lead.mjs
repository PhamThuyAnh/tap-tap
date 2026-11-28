/* Audio scheduling probe: plays a sheet in headless Chromium while the browser is stressed, and reports how far ahead
   of the audio clock every drum hit was scheduled (a negative lead means the hit sounded late, on top of its
   neighbours), plus the main-thread long tasks meanwhile.
   Usage: node scripts/audio-lead.mjs <app url> [card index] [stress]
     stress: comma-separated: mouse (pointer sweeps the editor), resize (the window width changes every 0.4 s, as when a
     browser side pane opens), tabs (another tab is brought to the front and back every 1.2 s); default none.
   e.g. node scripts/audio-lead.mjs http://localhost:5173/tap-tap/ 0 mouse,resize,tabs */
import { chromium } from '@playwright/test';

const url = process.argv[2];
const idx = Number(process.argv[3] || 0);
const stress = new Set((process.argv[4] || '').split(',').filter(Boolean));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
await page.addInitScript(() => {
  const lead = [];
  const long = [];
  const t0 = performance.now();
  const wrap = (P) => {
    const S = P.start;
    P.start = function (when, ...r) {
      if (when) lead.push([(performance.now() - t0) | 0, ((when - this.context.currentTime) * 1000) | 0]);
      return S.call(this, when, ...r);
    };
  };
  wrap(AudioBufferSourceNode.prototype);
  wrap(OscillatorNode.prototype);
  new PerformanceObserver((l) =>
    l.getEntries().forEach((e) => long.push([(e.startTime - t0) | 0, e.duration | 0])),
  ).observe({ entryTypes: ['longtask'] });
  window.__m = { lead, long, t0 };
});
await page.goto(url);
await page.waitForSelector('.tt-metro');
await page.click('[data-page="sheets"]');
await page.waitForTimeout(1200);
await page.click(`.tt-scard__link >> nth=${idx}`);
await page.waitForSelector('.tt-editor');
await page.waitForTimeout(800);
await page.keyboard.press('KeyM');
const tPlay = await page.evaluate(() => performance.now() - window.__m.t0);
await page.keyboard.press('Space');

const other = stress.has('tabs') ? await context.newPage() : null;
if (other) await page.bringToFront();
const t1 = Date.now();
let i = 0;
while (Date.now() - t1 < 8000) {
  if (stress.has('mouse')) await page.mouse.move(200 + ((i * 37) % 1000), 150 + ((i * 53) % 600));
  if (stress.has('resize') && i % 8 === 0)
    await page.setViewportSize({ width: i % 16 === 0 ? 1100 : 1440, height: 900 });
  if (other && i % 24 === 0) await (i % 48 === 0 ? other : page).bringToFront();
  await page.waitForTimeout(50);
  i++;
}
if (other) await page.bringToFront();
await page.keyboard.press('Space');
const m = await page.evaluate(() => window.__m);
const leads = m.lead
  .filter(([t]) => t > tPlay)
  .map(([, l]) => l)
  .sort((a, b) => a - b);
const late = m.lead.filter(([t, l]) => t > tPlay && l < 20);
const tasks = m.long.filter(([t]) => t > tPlay);
console.log(
  `${url} card ${idx} stress=[${[...stress].join(',') || 'none'}]: ${leads.length} hits, lead min ${leads[0]} p5 ${
    leads[(leads.length * 0.05) | 0]
  } median ${leads[leads.length >> 1]} ms; late (<20 ms): ${late.length}; long tasks: ${tasks.length} (max ${Math.max(
    0,
    ...tasks.map(([, d]) => d),
  )} ms)`,
);
await browser.close();
