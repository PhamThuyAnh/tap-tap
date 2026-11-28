# DrumPadGrid

The step grid of the sheet editor: one row per instrument, one pad per 1/16 step, grouped by beat with the count (1 e & a) above; toggling a pad writes or removes that note on the staff.

- **Provide:** `value` + `onChange` (lane id → step indices across all bars), `marks` + `onMarksChange` (`"laneId:step"` → `accent` | `ghost` | `flam` | `open`) or one `onEdit(pattern, marks)`, `tool` (`note` default, or an articulation), `beatsPerBar`, `stepsPerBeat` (4 in x/4, 2 in 6/8 — the smallest note is always 1/16), `bars`, `repeats` (bar indices drawn as repeat-previous, disabled), `playhead`, `cursor` + `onCursorChange`, optional `lanes`.
- Lanes (`TapTap.LANES`): Crash 1, Crash 2, Ride, Hi-hat, Tom 1, Tom 2, Snare, Floor tom, Kick, Hi-hat pedal. Open hi-hat is an articulation on the Hi-hat lane.
- Marks on pads: > accent, G ghost, F flam (snare and toms), OH open hi-hat.
- Pad colours come from the lane tone; in light theme an active pad is also rimmed with `pad-edge`. The cursor column is outlined in `focus-ring`.
- Each lane name shows its drum key on the right (Hi-hat shows F and G); `showKeys={false}` hides them.
- The count row (1 e & a …) stays pinned at the top when the grid scrolls down, on one opaque band with the corner, so counts never sink under the pads. The lane column is 136px (132px compact).
- Lane names stay pinned on the left while the grid scrolls sideways: each sits on an opaque `surface` tab with a hairline edge and a soft shadow, so pads never show through the names.
- Keyboard: arrows move between pads, Enter/Space toggles.
- **Ranges and wrapping:** `fromBar` + `barCount` show a page of bars; `barsPerLine` stacks them in blocks (each with its own count row and a "Bar n" corner label); `cell` sets the pad size in px so a page fits without scrollbars.
- `onContext(laneId, step, x, y)` — right-click, long-press (touch) or Menu key / Shift+F10 on a pad; the editor opens its note menu there.
- `cellH` (px, optional) — pad height when it should differ from `cell`. The editor does not use it: pads stay square.
- **Marks in pads** (>, G, F, OH) are about half the pad size, 11–17px and extra bold; only on very small pads (under ~18px) they shrink further so "OH" still fits.
