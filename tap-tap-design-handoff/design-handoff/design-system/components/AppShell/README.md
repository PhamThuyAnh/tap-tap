# AppShell

The app frame: `NavBar` on top and the two pages side by side on a track that slides horizontally (320ms) when the tab changes — Metronome to Sheets slides left, back slides right.

- **Provide:** `metronome` and `sheets` (nodes, or functions of `lang`), optional `page`/`onPageChange`, `lang`/`onLangChange`, `theme`/`onThemeChange` (sets `data-theme` on `<html>` unless `applyTheme={false}`; `themes={false}` hides the menu), `showKeys`/`onShowKeysChange` (false adds `tt-keys-off`, hiding every keycap and the shortcut bar), `onShortcutsClick`, `height`.
- Behind both pages sits the backdrop: a slowly drifting blurred colour wash (`art-1..3`), and the cursor trail canvas (music notes in `art-note`) — all under the glass, all paused under reduced motion.
- The hidden page is `inert` and `aria-hidden`, so focus and screen readers stay on the visible one.
- Under `prefers-reduced-motion` the page switches without sliding.
- Blocks the browser's right-click menu everywhere except text fields (`nativeContextMenu` turns this off); features that use right-click (pads, staff notes) open their own menu.
