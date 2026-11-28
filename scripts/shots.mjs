/* Visual comparison: screenshots of the app (dev server) and the reference demo (file://) at the sizes the hand-off
   asks for, in the light theme and Espresso. Usage: node scripts/shots.mjs [outDir] — needs the dev server on :4173. */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2] || path.join(ROOT, 'e2e/.screenshots');
const APP = process.env.APP_URL || 'http://localhost:4173/tap-tap/';
const DEMO = pathToFileURL(path.join(ROOT, 'tap-tap-design-handoff/design-handoff/reference/taptap-demo.html')).href;
const SIZES = [
  [1440, 900],
  [1280, 720],
];
const THEMES = ['light', 'dark'];
const PAGES = process.env.PAGES ? process.env.PAGES.split(',') : ['metronome', 'sheets', 'editor'];
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
for (const [target, url] of [
  ['app', APP],
  ['demo', DEMO],
]) {
  if (process.env.ONLY && process.env.ONLY !== target) continue;
  for (const [w, h] of SIZES) {
    for (const theme of THEMES) {
      const ctx = await browser.newContext({
        viewport: { width: w, height: h },
        locale: 'en-GB',
        colorScheme: 'light',
      });
      const page = await ctx.newPage();
      page.on('console', (m) => m.type() === 'error' && errors.push(`${target} ${w}x${h} ${theme}: ${m.text()}`));
      page.on('pageerror', (e) => errors.push(`${target} ${w}x${h} ${theme}: ${e.message}`));
      await page.addInitScript(
        ([key, t]) => {
          localStorage.setItem(key, JSON.stringify({ theme: t, keys: true }));
        },
        [target === 'app' ? 'taptap.prefs.v1' : 'taptap.demo.prefs.v1', theme],
      );
      await page.goto(url);
      await page.waitForSelector('.tt-metro');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      const name = (p) => path.join(OUT, `${target}-${p}-${w}x${h}-${theme}.png`);
      if (PAGES.includes('metronome')) await page.screenshot({ path: name('metronome') });
      if (PAGES.includes('sheets') || PAGES.includes('editor')) {
        await page.click('[data-page="sheets"]');
        await page.waitForTimeout(1600);
        if (PAGES.includes('sheets')) await page.screenshot({ path: name('sheets') });
        if (PAGES.includes('editor')) {
          await page.click('.tt-scard__link >> nth=0');
          await page.waitForSelector('.tt-editor');
          await page.waitForTimeout(500);
          await page.screenshot({ path: name('editor') });
        }
      }
      await ctx.close();
    }
  }
}
await browser.close();
if (errors.length) {
  console.log('console errors:\n' + errors.join('\n'));
  process.exitCode = 1;
} else console.log('no console errors');
console.log('screenshots in ' + OUT);
