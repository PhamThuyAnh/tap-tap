# Icon

Outline icons on a 24px grid, 2px stroke, round caps and joins, drawn in `currentColor` so they take the text colour around them.

- **Provide:** `name` (see the list in the preview), optional `size` (16 in badges and small buttons, 18–20 in buttons and fields, 24 standalone).
- Decorative by default (`aria-hidden`). Pass `label` only when the icon stands alone and means something; icon-only buttons get their name from `IconButton`'s `label` instead.
- Filled glyphs are reserved for state: `play`/`stop`/`pause` on transport controls.
- Never use emoji as icons. For new icons in the app, use Lucide (same grid and stroke) so additions match.
