# Button

Text buttons for every action, drawn as rounded rectangles that sit on a soft shadow, lift 1px on hover and sink 1px on press; `primary` is terracotta and appears at most once per view (New sheet, Play).

- **Provide:** `children` (the label), `variant` (`primary` | `secondary` | `ghost` | `danger`), optional `size` (`sm` 36px in toolbars, `md` 44px default, `lg` 56px), `icon`/`iconRight`, `block` for full width.
- Shape: `radius-md` (md, lg) or `radius-sm` (sm). No pill or circular buttons anywhere in the product.
- Depth: rest `shadow-btn` (primary: `shadow-primary`), hover `shadow-btn-hover` + translateY(-1px), press `shadow-press` + translateY(1px). Ghost buttons stay flat and only tint. Under reduced motion the shadows change but nothing moves.
- Labels: verb first, sentence case, 1–3 words — "New sheet", "Export JSON", "Print / PDF" / "Sheet mới", "Xuất JSON", "In / PDF". Only the nav bar is uppercase.
- Text on primary is `on-primary` (dark), never white.
- `danger` only for Delete, always followed by a `Dialog`.
