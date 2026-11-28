# PlayButton

The terracotta transport control that starts and stops playback in the metronome and the sheet editor — a rounded square, not a circle; while playing it shows a stop square and the `shadow-play` halo.

- **Provide:** `playing` + `onChange` (or leave uncontrolled), optional `size` (`size-play` 72px default with `radius-md`; 48px in the editor toolbar with `radius-sm`), `playLabel`/`stopLabel` for Vietnamese ("Bắt đầu" / "Dừng").
- Rest `shadow-primary`, hover lifts 1px with `shadow-primary-hover`, press sinks 1px.
- `shortcut="Space"` adds a keycap badge under the button on desktop.
- One per screen. Space toggles it at page level (not inside text fields).
