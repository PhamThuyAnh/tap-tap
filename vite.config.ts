/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const BASE = '/tap-tap/';
const PRIVATE_SOUNDS = path.join(ROOT, 'sounds-private');
const SOUNDS_URL = 'sounds/drums/';

/**
 * Recorded drum samples live in `sounds-private/` (git-ignored, SampleFocus standard licence: in-app use only).
 * In dev they are served under `/tap-tap/sounds/drums/`; `vite build` copies them into `dist/` when the folder
 * exists. The public build (GitHub Actions) has no such folder, so the app falls back to its synth drum voices.
 */
function privateSounds(): Plugin {
  const mime: Record<string, string> = {
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.json': 'application/json',
  };
  return {
    name: 'tap-tap-private-sounds',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0] ?? '';
        const prefixes = [BASE + SOUNDS_URL, '/' + SOUNDS_URL];
        const prefix = prefixes.find((p) => url.startsWith(p));
        if (!prefix) return next();
        const name = path.basename(url.slice(prefix.length));
        const file = path.join(PRIVATE_SOUNDS, name);
        /* not in sounds-private/: fall through to public/ (the empty placeholder manifest) */
        if (!name || !fs.existsSync(file)) return next();
        res.setHeader('Content-Type', mime[path.extname(name)] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-store');
        fs.createReadStream(file).pipe(res);
      });
    },
    closeBundle() {
      /* TAPTAP_PUBLIC=1 builds exactly what GitHub Pages gets: no private samples, the placeholder manifest only */
      if (process.env.TAPTAP_PUBLIC || !fs.existsSync(PRIVATE_SOUNDS)) return;
      const out = path.join(ROOT, 'dist', SOUNDS_URL);
      fs.mkdirSync(out, { recursive: true });
      for (const f of fs.readdirSync(PRIVATE_SOUNDS)) fs.copyFileSync(path.join(PRIVATE_SOUNDS, f), path.join(out, f));
    },
  };
}

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { version: string };

export default defineConfig({
  base: BASE,
  plugins: [react(), privateSounds()],
  resolve: { alias: { '@': path.join(ROOT, 'src') } },
  define: {
    __APP_VERSION__: JSON.stringify('v' + pkg.version),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  build: { target: 'es2022', sourcemap: false },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
  },
});
