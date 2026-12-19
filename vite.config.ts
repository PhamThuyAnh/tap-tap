/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appVersion } from './src/lib/appVersion';
import { LOG_FORMAT, parseLog } from './src/lib/changelog';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const BASE = '/tap-tap/';
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { version: string };

/** A git answer, or '' without git (e.g. a downloaded zip). */
function git(...args: string[]): string {
  try {
    return execFileSync('git', args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return '';
  }
}
/* the footer's version moves by itself (see src/lib/appVersion.ts); a shallow clone cannot count the commits, so the
   Pages workflow checks out the whole history */
const shallow = git('rev-parse', '--is-shallow-repository') === 'true';
const commits = shallow ? undefined : Number(git('rev-list', '--count', 'HEAD')) || undefined;
/** Today as YYYY-MM-DD on the build machine's own clock: UTC's date is still yesterday's until 7 am here, while
    the history's days are the commits' own, so the two would disagree every morning. */
const today = (d = new Date()): string =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
/** package.json's version after each commit that changed it (hash -> version), for the history's version tags */
function pkgVersions(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const hash of git('log', '--reverse', '--format=%H', 'HEAD', '--', 'package.json').split('\n')) {
    if (!hash) continue;
    try {
      out[hash] = (JSON.parse(git('show', hash + ':package.json')) as { version: string }).version;
    } catch {
      /* no package.json at that commit, or not JSON: the previous version stays in force */
    }
  }
  return out;
}

/** `virtual:changelog`: the update history (src/lib/changelog.ts), loaded by the footer on first hover. */
function changelog(): Plugin {
  const ID = 'virtual:changelog';
  return {
    name: 'tap-tap-changelog',
    resolveId: (id) => (id === ID ? '\0' + ID : null),
    load(id) {
      if (id !== '\0' + ID) return null;
      const entries = shallow
        ? []
        : parseLog(git('log', '--reverse', '--format=' + LOG_FORMAT, 'HEAD'), pkg.version, pkgVersions());
      return 'export default ' + JSON.stringify(entries) + ';';
    },
  };
}

export default defineConfig(({ command }) => ({
  base: BASE,
  plugins: [react(), changelog()],
  resolve: { alias: { '@': path.join(ROOT, 'src') } },
  define: {
    __APP_VERSION__: JSON.stringify(appVersion({ pkg: pkg.version, commits, dev: command === 'serve' })),
    __BUILD_DATE__: JSON.stringify(today()),
  },
  build: { target: 'es2022', sourcemap: false },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
  },
}));
