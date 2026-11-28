# DrumKit

A real five-piece kit seen from the drummer's seat, looking down: kick in front of the stool with its pedal, toms mounted on the kick, snare between the knees, hi-hat and its pedal on the left, floor tom on the right, crash 1, crash 2 and ride above. Click a piece to add a note; pieces light up during playback.

- Names sit just outside each piece as haloed text (17px `ink` with a `surface` halo) so they never cover the drawing: above Crash 1, the toms and the hi-hat; beside the kick pedal; below the rest. Each name is followed by its keycap (Crash 1 T, Crash 2 8, Ride I, Hi-hat F + G for open, Tom 1 Y, Tom 2 U, Snare H, Floor tom K, Kick J, Pedal B); `showKeys={false}` hides them.
- A mouse press does not move focus to the piece (keyboard focus still works), and hits change colour instantly, so the labels never re-render or shift weight when you play. `pulse` (`{id, n}`) lights a piece struck from the keyboard.
- **Provide:** `onHit(id)` (the editor adds a note for that lane at the cursor and moves the cursor one step), `active` (lane ids sounding now), `sound={false}` to stay silent, `showLabels={false}` to hide the name tags, optional `pieces` (`TapTap.KIT`).
- Drawn flat in the system's palette: shells in their lane tone (`pad-tom`, `pad-snare`, `pad-kick`), `surface` heads inside `line-strong` hoops with lugs, cymbals as `pad-cymbal` / `pad-hihat` discs with faint grooves, a bell and a nut. No photos, no gradients.
- A hit fills the drum head with its tone (cymbals flash apricot) and shows a `primary-text` halo; hover shows a faint halo. Pieces are focusable; Enter/Space strikes the focused one.
- The sheet editor maps the drum keys; the kit itself does not listen to the keyboard.
- **Sound:** each piece has its own voice — three toms at different pitches; crash 1, crash 2 and ride clearly different (bright splash / darker long crash / bell-like ping); hi-hat closed, open and pedal.
- Recorded one-shots can replace any voice with `TapTap.setDrumSamples(...)` (see the main README).
- **Hits blink one by one:** every strike lights the piece for ~95ms; if it is struck again while still lit, it goes dark for ~35ms first, so repeated notes (16th hi-hats, double kicks) read as separate blinks. With `activeKey` (the playback step) the pieces in `active` blink once per step instead of staying lit.
- **Labels:** each name sits just outside its piece on the side with room — cymbals, hi-hat, toms and snare above; ride and floor tom below; kick to the right; pedal and cross stick underneath — so no label touches another piece or label (checked with and without key caps). Label widths are measured from the rendered text, so key caps always sit ~8px after the name.
