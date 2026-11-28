# Wordmark

The tap&tap name set in Bricolage Grotesque ExtraBold with the ampersand in `primary-text` — the product's only logo.

- **Provide:** `size` (`sm` 20px in compact headers, `md` 28px in the nav bar, `lg` 48px for large headers) and `href` when it links home.
- Always lowercase, no spaces: `tap&tap`. Never "Tap & Tap", "TAP&TAP" or "taptap" in UI copy.
- Pin it to the top-left of the nav bar, aligned to the page gutter (`space-6`) — it is the first thing in tab order.
- Do not recolour the letters, outline it, or put it on `primary`/`accent` fills; it sits on `bg` or `surface` only.
- No drawn mark exists yet. If one is made, add it under `assets/Logos/` and keep this wordmark for text-only contexts.
- Set in **Bricolage Grotesque** 800 (`--font-brand`), the project's original logo face, regardless of the heading font.
- `onClick` renders it as a button (hover grows it slightly, press shrinks it, focus ring on keyboard focus); `href` renders a link; `label`/`title` set its accessible name and tooltip.
