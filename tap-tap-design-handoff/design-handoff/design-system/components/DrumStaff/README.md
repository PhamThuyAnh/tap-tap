# DrumStaff

A five-line percussion staff that draws the current pattern: x noteheads for cymbals and hi-hat, filled heads for drums, hands stemmed up, kick and hi-hat pedal stemmed down, beamed per beat, with counts underneath, a playhead band and an insert cursor.

- `barsPerLine` starts a new line (system) after that many bars: the clef repeats, the time signature shows only on the first line, later lines carry the bar number, and lines are split by a hairline. The editor uses 1, so adding bars never shrinks the notation.
- **Provide:** the same `value`, `marks`, `repeats`, `beatsPerBar`, `stepsPerBeat`, `bars` as the grid; `playhead` (reading mode and playback), `cursor`; optional `title`, `meter`, `showCounts`, `stepWidth`.
- Staff positions: crash 1 A5 (ledger), crash 2 B5, hi-hat G5, ride F5, tom 1 E5, tom 2 D5, snare C5, floor tom A4, kick F4, hi-hat pedal D4 (x below the staff).
- Articulations: accent > and open-hi-hat ○ in one row above the beams, ghost notes in parentheses, flams with a slashed grace note; a repeated bar shows the simile sign.
- Time signature and tempo are fixed for the whole sheet.
- Print / PDF uses the browser's print: A4 portrait, light theme, toolbars hidden.
- **Ranges:** `fromBar` + `barCount` show a page; every line is laid out for `barsPerLine` bars so all lines share one scale (a short last line just ends early).
- **Editing:** with `editable`, a click on a line or space calls `onPick(step, laneId)`; a click above/below the staff or a drag of the cursor handle calls `onCursor(step)`; hovering shows a faint note where a click would add one.
- `onContext(laneId, step, x, y)` — right-click on a line or space.
- **Hover label:** while editing, the drum under the pointer is named in a small dark label (15px name + 12px hint, `hoverText.add` / `hoverText.remove`) just above-right of the faint preview note, flipping left near the edge. It is HTML, not part of the drawing, so it stays the same size however small the staff is scaled.
- **Cursor:** a lit slot around the current step, from above the staff down through its count — `cursor-glow` fill at 40% with a soft glow (mist, cyan, blue, gold or orange by theme), drawn behind the lines and notes. Click or drag outside the lines (above the staff or along the count row) to move it.
