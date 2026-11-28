# SegmentedControl

A row of 2–6 mutually exclusive options on a translucent sunken track (`glass-sunken`, 1px `line`); the chosen one rises as a `surface` pill with `shadow-pill`, `ink` text and weight 600 (others 500, `ink-muted`).

- **Provide:** `options` (`{value, label?, icon?, title?, key?}`), `value` + `onChange`, `label`, `size="sm"` for toolbars and the language switch, `block`, `disabled`, `showKeys`.
- `key` draws a small keycap after the label for its desktop shortcut (Q W E R, A S D F, ← →). Keycaps hide on touch screens.
- Use it for time signature, subdivision (disabled in 6/8 with the note "Not used in 6/8."), accent sound, the editor tool and EN/VI.
- Keyboard: arrow keys move and select, as a radio group.
