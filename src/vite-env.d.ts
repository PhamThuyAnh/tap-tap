/// <reference types="vite/client" />

/** Set at build time in vite.config.ts */
declare const __APP_VERSION__: string;
declare const __BUILD_DATE__: string;

/** The update history, made from git at build time (vite.config.ts → src/lib/changelog.ts). */
declare module 'virtual:changelog' {
  import type { ChangeEntry } from '@/lib/changelog';
  const entries: ChangeEntry[];
  export default entries;
}
