# Tour

A guided walkthrough: a spotlight on one control at a time with a short card (step count, title, one or two sentences, Skip · Back · Next/Done).

- **Provide:** `steps` (`[{ page, target, title, text }]` — `target` is a CSS selector), `lang`, `onClose`. Steps whose target is missing, hidden or in an inactive page are skipped. `TOUR_STEPS.en/vi` hold the app's steps for the metronome page, the sheet list and the editor.
- AppShell shows a ? button in the nav (`tt-nav__help`) that starts the tour for the current page; pass `tour={false}` to remove it or `tourSteps` to replace the steps.
- Keyboard: → next, ← back, Esc close; focus starts on Next. The spotlight follows the control when the page scrolls or resizes.
- The page is dimmed (62%) except the spotlit control (ring + glow in `focus-ring`); the card is placed below, above, right or left of it — the first that fits without covering it, otherwise wherever it covers least. The control is scrolled to the middle first. Card on `glass-overlay`. Under reduced motion it jumps between steps.
