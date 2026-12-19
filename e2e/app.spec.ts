import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SAMPLE_SHEETS } from '../src/data/presets';
import { encodeWav, renderFixture } from '../src/transcribe/fixtures';

/* A fresh browser context per test = a fresh IndexedDB and localStorage: every test starts on first run (samples seeded). */
async function open(page: Page, prefs?: Record<string, unknown>): Promise<void> {
  if (prefs) await page.addInitScript((p) => localStorage.setItem('taptap.prefs.v1', JSON.stringify(p)), prefs);
  await page.goto('./');
  await expect(page.locator('.tt-metro')).toBeVisible();
}

test.describe('metronome', () => {
  test('plays and stops with the button and Space; arrow keys and Q W E R change the settings', async ({ page }) => {
    await open(page);
    const play = page.locator('#tt-page-metronome .tt-metro__top .tt-play');
    await expect(play).toHaveAttribute('aria-pressed', 'false');
    await play.click();
    await expect(play).toHaveAttribute('aria-pressed', 'true');
    await expect(play).toHaveClass(/is-playing/);
    /* the beat strip lights up and the bar counter starts at 1 */
    await expect(page.locator('.tt-beat.is-now')).toHaveCount(1, { timeout: 5000 });
    await expect(page.locator('.tt-metro__barsnum')).toHaveText('1');
    await page.keyboard.press('Space');
    await expect(play).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.tt-beat.is-now')).toHaveCount(0);

    /* tempo keys: ↑ ↓ ±1 on a short press */
    const bpm = page.locator('.tt-metro__bpmbtn');
    await expect(bpm).toHaveText('120');
    await page.keyboard.press('ArrowUp');
    await expect(bpm).toHaveText('121');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(bpm).toHaveText('119');
    /* held ↑: +10 after half a second */
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(650);
    await page.keyboard.up('ArrowUp');
    await expect(bpm).toHaveText('129');
    /* typed tempo */
    await bpm.click();
    const input = page.locator('.tt-metro__bpmin');
    await input.fill('96');
    await input.press('Enter');
    await expect(bpm).toHaveText('96');

    /* Q W E R time signature, A S D F subdivision (off in 6/8), ← → sound */
    await page.keyboard.press('KeyR');
    await expect(page.locator('.tt-metro__grid [role=radio][aria-checked=true]').nth(0)).toHaveText(/6\/8/);
    await expect(page.locator('.tt-beat')).toHaveCount(6);
    const subGroup = page.locator('.tt-metro__grid .tt-seg').nth(1);
    await expect(subGroup).toHaveClass(/is-disabled/);
    await page.keyboard.press('KeyE');
    await expect(page.locator('.tt-beat')).toHaveCount(4);
    await page.keyboard.press('KeyF');
    await expect(subGroup.locator('[aria-checked=true]')).toHaveText(/1\/16/);
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.tt-metro__grid .tt-seg').nth(2).locator('[aria-checked=true]')).toHaveText(/Woodblock/);
  });

  test('keeps exact tempo while the tab is hidden (look-ahead scheduling)', async ({ page }) => {
    await open(page);
    /* count scheduled steps over one second of audio time via the drum listener's sibling: the beat display follows the clock */
    await page.locator('#tt-page-metronome .tt-metro__top .tt-play').click();
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(2200);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    /* 120 BPM: after ~2.2 s the bar counter is on bar 2 (beats 5–8) */
    await expect(page.locator('.tt-metro__barsnum')).toHaveText('2');
    await page.keyboard.press('Space');
  });
});

test.describe('sheets', () => {
  test('creates a sheet, writes notes with the pads, the staff and the drum keys, plays it and undoes', async ({
    page,
  }) => {
    await open(page);
    await page.click('[data-page="sheets"]');
    await expect(page.locator('.tt-scard')).toHaveCount(4);
    await page.getByRole('button', { name: 'New sheet' }).click();
    await expect(page.locator('.tt-editor')).toBeVisible();
    await expect(page.locator('.tt-editor__title')).toHaveValue('Untitled sheet');

    /* pads: kick on beat 1 and 3 (steps 0 and 8) */
    const pad = (r: number, c: number) => page.locator(`.tt-pad[data-r="${r}"][data-c="${c}"]`).first();
    await pad(10, 0).click();
    await pad(10, 8).click();
    await expect(pad(10, 0)).toHaveAttribute('aria-pressed', 'true');
    await expect(pad(10, 8)).toHaveAttribute('aria-pressed', 'true');
    /* right-click → accent (letter A) */
    await pad(10, 0).click({ button: 'right' });
    await expect(page.locator('.tt-menu')).toBeVisible();
    await page.keyboard.press('a');
    await expect(pad(10, 0)).toHaveText('>');
    await expect(page.locator('.tt-menu')).toHaveCount(0);

    /* the staff shows two kick heads (ellipses below the staff) and one accent */
    await expect(page.locator('.tt-editor__staff .st-acc')).toHaveCount(1);
    const heads = page.locator('.tt-editor__staff ellipse.st-fill');
    await expect(heads).toHaveCount(2);

    /* drum key H adds a snare at the cursor (step 0, moved there by the pad click) — recorded only while recording, so it sounds; with Record it writes */
    await page.keyboard.press('KeyR');
    await expect(page.locator('.tt-kit__rec')).toHaveClass(/is-rec/);
    await page.waitForTimeout(300);
    await page.keyboard.press('KeyH');
    await page.waitForTimeout(200);
    await page.keyboard.press('KeyR');
    await expect(page.locator('.tt-kit__rec')).not.toHaveClass(/is-rec/);
    await expect(page.locator('.tt-pad.is-on[data-r="7"]')).toHaveCount(1);

    /* play from the start: the playhead moves */
    await page.keyboard.press('Shift+Space');
    await expect(page.locator('.tt-editor__tools .tt-play')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.tt-grid__count.is-now')).toHaveCount(1, { timeout: 5000 });
    await page.keyboard.press('Space');
    await expect(page.locator('.tt-editor__tools .tt-play')).toHaveAttribute('aria-pressed', 'false');

    /* add a bar, undo it */
    await page.getByRole('button', { name: 'Add bar' }).click();
    await expect(page.locator('.tt-editor__staff .st-bar')).toHaveCount(2);
    await page.keyboard.press('Control+z');
    await expect(page.locator('.tt-editor__staff .st-bar')).toHaveCount(1);

    /* autosave: the toast, then the sheet survives a reload */
    await expect(page.locator('.tt-savetoast')).toBeVisible({ timeout: 3000 });
    await page.reload();
    await page.click('[data-page="sheets"]');
    await expect(page.locator('.tt-scard')).toHaveCount(5);
    await expect(page.locator('.tt-scard__link').first()).toHaveText('Untitled sheet');
  });

  test('export → import round trip adds a copy with a unique name', async ({ page }) => {
    await open(page);
    await page.click('[data-page="sheets"]');
    const card = page.locator('.tt-scard').filter({ hasText: 'Funk 16ths' });
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      card.getByRole('button', { name: 'Export JSON' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('Funk 16ths.taptap.json');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'taptap-e2e-'));
    const file = path.join(dir, download.suggestedFilename());
    await download.saveAs(file);
    const json = JSON.parse(fs.readFileSync(file, 'utf8')) as {
      app: string;
      format: number;
      sheet: { title: string; id?: string };
    };
    expect(json.app).toBe('tap&tap');
    expect(json.sheet.title).toBe('Funk 16ths');
    expect(json.sheet.id).toBeUndefined();

    await page.locator('#tt-page-sheets input[type=file]').setInputFiles(file);
    await expect(page.locator('.tt-toast--success')).toContainText('Sheet imported');
    await expect(page.locator('.tt-scard')).toHaveCount(5);
    await expect(page.locator('.tt-scard__link').first()).toHaveText('Funk 16ths (1)');
    /* the copy has the same content */
    await expect(page.locator('.tt-scard').first().locator('.tt-scard__meta')).toHaveText('96 BPM · 4/4 · 2 bars');
    /* a wrong file type is refused with a message and nothing changes */
    const bad = path.join(dir, 'notes.json');
    fs.writeFileSync(bad, '{}');
    await page.locator('#tt-page-sheets input[type=file]').setInputFiles(bad);
    await expect(page.locator('.tt-toast--danger')).toContainText('Only .taptap.json files');
    await expect(page.locator('.tt-scard')).toHaveCount(5);
  });
});

test.describe('import audio', () => {
  /* 8 bars of "Funk 16ths" (96 BPM) played by the synth kit, a little loose, over bass, pad and noise */
  function recording(): string {
    const funk = SAMPLE_SHEETS.find((x) => x.title === 'Funk 16ths')!;
    const doc = { ...funk, bars: 8, repeats: [1, 2, 3, 4, 5, 6, 7] };
    const sr = 22050;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'taptap-audio-'));
    const file = path.join(dir, 'Funk loop.wav');
    fs.writeFileSync(file, encodeWav(renderFixture(doc, sr, { humanise: true, band: 0.25 }), sr));
    return file;
  }

  test('has its own tab: a recording becomes a draft sheet, “Save to Sheets” shows it in Sheets, “Save & open” opens the editor', async ({
    page,
  }) => {
    const file = recording();
    await open(page);
    await page.click('[data-page="sheets"]');
    await expect(page.locator('.tt-scard')).toHaveCount(4);
    /* the Sheets page no longer has an Import audio button: it is a tab beside Metronome and Sheets */
    await expect(page.locator('#tt-page-sheets').getByRole('button', { name: 'Import audio' })).toHaveCount(0);

    await page.click('[data-page="audio"]');
    const card = page.locator('#tt-page-audio').getByRole('region', { name: 'Import audio' });
    await card.getByTestId('audio-file').setInputFiles(file);
    await expect(card.getByText('Funk loop')).toBeVisible();
    await card.getByRole('button', { name: 'Analyse' }).click();
    const summary = card.getByTestId('audio-summary');
    await expect(summary).toContainText('96 BPM · 4/4', { timeout: 30_000 });
    await expect(summary).toContainText('in 8 bars');
    /* the drum model did it (no "basic detector" note) */
    await expect(card.getByTestId('audio-basic')).toHaveCount(0);
    await card.getByRole('button', { name: 'Save to Sheets' }).click();
    /* to the Sheets tab, with a toast and the draft first */
    await expect(page.locator('[data-page="sheets"]')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.tt-toast--success')).toContainText('Saved to Sheets');
    await expect(page.locator('.tt-scard')).toHaveCount(5);
    await expect(page.locator('.tt-scard__link').first()).toHaveText('Funk loop (draft)');
    await expect(page.locator('.tt-scard').first().locator('.tt-scard__meta')).toHaveText('96 BPM · 4/4 · 8 bars');
    /* it stays after a reload (IndexedDB; the write is async, so wait for it first) */
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            new Promise<number>((res) => {
              const r = indexedDB.open('taptap');
              r.onsuccess = () => {
                const q = r.result.transaction('sheets').objectStore('sheets').count();
                q.onsuccess = () => res(q.result);
              };
            }),
        ),
      )
      .toBe(5);
    await page.reload();
    await page.click('[data-page="sheets"]');
    await expect(page.locator('.tt-scard__link').first()).toHaveText('Funk loop (draft)');

    /* the Import audio page started over after the save; the same file again, "Save & open": a unique name, straight
       into the editor with the notes in place */
    await page.click('[data-page="audio"]');
    await expect(card.getByRole('button', { name: 'Choose an audio file' })).toBeVisible();
    await card.getByTestId('audio-file').setInputFiles(file);
    await card.getByRole('button', { name: 'Analyse' }).click();
    await expect(card.getByTestId('audio-summary')).toContainText('96 BPM', { timeout: 30_000 });
    await card.getByRole('button', { name: 'Save & open' }).click();
    await expect(page.locator('[data-page="sheets"]')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.tt-editor')).toBeVisible();
    await expect(page.locator('.tt-editor__title')).toHaveValue('Funk loop (draft) (1)');
    await expect(page.locator('.tt-pad.is-on').first()).toBeVisible();
  });

  test('without the drum model (offline) it falls back to the basic detector and says so', async ({ page }) => {
    const file = recording();
    await page.route('**/models/adtof/frame_rnn.bin', (r) => r.fulfill({ status: 404 }));
    await open(page);
    await page.click('[data-page="audio"]');
    const card = page.locator('#tt-page-audio').getByRole('region', { name: 'Import audio' });
    await card.getByTestId('audio-file').setInputFiles(file);
    await card.getByRole('button', { name: 'Analyse' }).click();
    await expect(card.getByTestId('audio-summary')).toContainText('96 BPM · 4/4', { timeout: 30_000 });
    await expect(card.getByTestId('audio-basic')).toContainText('basic detector');
  });

  test('Back and “Choose another file” save nothing', async ({ page }) => {
    const file = recording();
    await open(page);
    await page.click('[data-page="audio"]');
    const card = page.locator('#tt-page-audio').getByRole('region', { name: 'Import audio' });
    await card.getByTestId('audio-file').setInputFiles(file);
    await card.getByRole('button', { name: 'Analyse' }).click();
    await expect(card.getByTestId('audio-summary')).toBeVisible({ timeout: 30_000 });
    await card.getByRole('button', { name: 'Back' }).click();
    await card.getByRole('button', { name: 'Choose another file' }).click();
    await expect(card.getByRole('button', { name: 'Choose an audio file' })).toBeVisible();
    await page.click('[data-page="sheets"]');
    await expect(page.locator('.tt-scard')).toHaveCount(4);
  });

  test('on a phone the three tabs fit on their own row and the page does not shift', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await page.click('[data-page="audio"]');
    await expect(page.locator('#tt-page-audio .tt-phead__title')).toBeInViewport();
    for (const id of ['metronome', 'sheets', 'audio'])
      await expect(page.locator(`[data-page="${id}"]`)).toBeInViewport({ ratio: 1 });
    const left = await page.locator('.tt-nav__logo').evaluate((e) => e.getBoundingClientRect().left);
    expect(left).toBeGreaterThanOrEqual(0);
  });
});

test.describe('look and language', () => {
  test('switches theme and language, and remembers the theme', async ({ page }) => {
    await open(page);
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-theme', 'light');
    await page.getByRole('button', { name: 'Look' }).click();
    await page.getByRole('radio', { name: 'Volt' }).click();
    await expect(html).toHaveAttribute('data-theme', 'volt');
    const bg = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
    expect(bg).toBe('#030407');
    await page.keyboard.press('Escape');
    /* keycaps switch */
    await page.getByRole('button', { name: 'Look' }).click();
    await page.getByRole('switch', { name: 'Show shortcuts on buttons' }).click();
    await expect(page.locator('.tt-app')).toHaveClass(/tt-keys-off/);
    await page.keyboard.press('Escape');

    /* language: every string flips, music terms stay English */
    await page.getByRole('radio', { name: 'VI' }).click();
    await expect(html).toHaveAttribute('lang', 'vi');
    await expect(page.locator('.tt-metro__foot .tt-btn')).toContainText('Tap tempo');
    await expect(page.locator('.tt-metro__note')).toContainText('Phách 1 luôn được nhấn.');
    await expect(page.locator('.tt-metro__grid .tt-seg').nth(2).locator('[aria-checked=true]')).toHaveText(/Click/);
    await page.click('[data-page="sheets"]');
    await expect(page.locator('#tt-page-sheets .tt-phead__title')).toHaveText('Sheets của bạn');
    await expect(page.getByRole('button', { name: 'Sheet mới' })).toBeVisible();
    await page.getByRole('radio', { name: 'EN' }).click();
    await expect(page.locator('#tt-page-sheets .tt-phead__title')).toHaveText('Your sheets');

    /* the theme survives a reload (and is applied before React mounts) */
    await page.reload();
    await expect(html).toHaveAttribute('data-theme', 'volt');
    await expect(page.locator('.tt-app')).toHaveClass(/tt-keys-off/);
  });

  test('has no LinkedIn link and credits GitHub and the issue tracker', async ({ page }) => {
    await open(page);
    await expect(page.locator('a', { hasText: 'LinkedIn' })).toHaveCount(0);
    await expect(page.locator('.tt-foot__link', { hasText: 'GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/PhamThuyAnh/tap-tap',
    );
    await expect(page.locator('.tt-foot__link', { hasText: 'Report a bug' })).toHaveAttribute(
      'href',
      'https://github.com/PhamThuyAnh/tap-tap/issues',
    );
  });

  test('the version comes from git and shows its updates on hover, with the full history a click away', async ({
    page,
  }) => {
    await open(page);
    const ver = page.locator('.tt-foot__ver');
    /* the dev server marks its version; the patch number is the commit count */
    await expect(ver).toHaveText(/^v\d+\.\d+\.\d+-dev$/);
    await ver.hover();
    const card = page.getByRole('dialog', { name: 'Updates' });
    await expect(card).toContainText('Latest updates');
    await expect(card.locator('.tt-foot__news li').first()).toBeVisible();
    await card.getByRole('button', { name: 'View full update history' }).click();
    const dlg = page.getByRole('dialog', { name: 'Update history' });
    await expect(dlg.locator('.tt-foot__day').first()).toBeVisible();
    /* brief: one line per update, no "feat:" prefixes */
    await expect(dlg.locator('li', { hasText: /^(feat|fix)\b/ })).toHaveCount(0);
    await dlg.getByRole('button', { name: 'Close' }).click();
    await expect(dlg).toBeHidden();
  });
});
