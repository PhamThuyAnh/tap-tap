# BeatIndicator

A row of numbered circles, one per beat in the bar (6 in 6/8); the sounding beat fills — terracotta on the downbeat, mist on the others — and grows slightly.

- **Provide:** `beats` (numerator of the time signature), `current` (0-based, −1 when stopped).
- Beat 1 is always accented in v1, so its ring is always `primary-text`, even when stopped.
- These circles are indicators, not buttons, so they keep their round shape. With reduced motion the fill still changes but the scale does not.
- `size="lg"` (the metronome's count display): 64px circles with 24px numbers. The sounding beat is a solid `ink` circle (beat 1: solid `primary`) with a halo, beats already played in this bar are lightly filled, the rest stay open — so the position in the bar reads at a glance from across a drum kit.
- In `size="lg"` the sounding beat grows to 1.28× and fills solid (`ink`, beat 1 `primary`) with a soft halo; the size eases in over 80ms, the fill changes at once so it lands on the click. Played beats in the bar are lightly filled, the rest stay open. Circles sit 16px apart so the grown one never touches its neighbours.
