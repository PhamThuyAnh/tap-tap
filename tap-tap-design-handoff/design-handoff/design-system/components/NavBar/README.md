# NavBar

The 64px top bar: wordmark top-left, then two uppercase tabs — METRONOME and SHEETS — the EN/VI switch and, on desktop, the keyboard-shortcuts button.

- **Provide:** `page` + `onPageChange` (`metronome` | `sheets`), `lang` + `onLangChange` (default: the browser language when it is Vietnamese or English, otherwise English), `onShortcutsClick` to show the shortcuts button.
- The active tab sits on a `primary-soft` pill (`radius-sm`, `shadow-btn`) that slides to the chosen tab in 300ms; the page under it slides the same way (`AppShell`). Arrow keys move between tabs.
- Tab labels stay METRONOME and SHEETS in both languages (music terms stay English). They are the only uppercase text (`nav` style).
- **Look menu** (palette button): a popover with the six colour themes as swatch tiles (radio group; the chosen tile has a 2px `ink` border and the `selected` background — no check mark) and a "Show shortcuts on buttons" switch. Shown when `onThemeChange` is given; pass `theme`, `showKeys`, `onShowKeysChange` too. Esc or a click outside closes it.
- There is no sign-in, profile or mobile menu in v1: the app targets desktop and tablet (768px and up).
- **Logo:** clicking the wordmark reloads the app (like F5); it is a real button (focusable, Enter/Space) with the label "tap&tap — reload". `onLogoClick` replaces the action; `homeHref` makes it a plain link instead.
