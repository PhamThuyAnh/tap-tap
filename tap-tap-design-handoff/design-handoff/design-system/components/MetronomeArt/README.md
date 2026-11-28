# MetronomeArt

A drawn pyramid metronome whose pendulum swings to one side on every beat, in time with the click; it sits at the left of the `Metronome` panel.

- **Provide:** `playing`, `beatN` (beats since Play: 1 = first), `beatT` (the click's `performance.now()`), `beatMs` (one beat in ms), `bpm` (moves the terracotta weight: low tempo high on the rod, high tempo near the pivot), `down` (beat 1 flashes the weight), `size` (height in px), `label`.
- **Timing:** the arm is driven every frame from the beat clock, not by a CSS transition: on each click it is exactly at one end of its swing and moves on a cosine to the other end, arriving on the next click (first beat after Play swings out from the centre). Stopping eases it back to the centre; under reduced motion it stays still.
- Drawn in the system's line style: 3px `ink` strokes with round joins, a `glass-strong` body, a `surface-sunken` base, a `primary` weight. It is an illustration, not a control.
- Under `prefers-reduced-motion` the arm stays upright; the weight still flashes on the downbeat.
