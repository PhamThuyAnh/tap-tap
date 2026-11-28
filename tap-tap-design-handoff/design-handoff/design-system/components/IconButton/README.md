# IconButton

A 44px rounded-square button showing only an icon, for compact controls: tempo −/+, undo/redo, rename, duplicate, export, delete, shortcut help.

- **Provide:** `icon`, `label` (required — accessible name and tooltip), `variant` (`ghost` default, `outline` beside readouts and in toolbars, `solid` for a primary tool), `active`, `size="sm"` (36px) for dense rows. Add `className="tt-iconbtn--danger"` for delete.
- Shape `radius-sm`, never a circle. Outline and solid variants carry the button shadows and the same hover lift / press sink as `Button`.
- `shortcut` adds a small keycap badge on the corner (e.g. ↑, ↓, Ctrl Z) and `aria-keyshortcuts`.
- Hover (after ~350ms) or keyboard focus shows a dark tooltip with the label and shortcut, built from `data-tip` — no native `title`, so it matches the theme.
- If the action is not universally recognisable from the icon, use a `Button` with text.
