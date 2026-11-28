# Metronome

The metronome page's panel: a swinging `MetronomeArt`, BPM readout with −/+, Play, tempo slider (50–250), beat circles, rows for time signature, subdivision and accent sound, and Tap tempo.

- **Provide:** controlled or default values for `bpm` (50–250, default 120), `meter` (`2/4` `3/4` `4/4` `6/8`, default `4/4`), `subdivision` (1 = 1/4, 2 = 1/8, 3 = 1/8 triplets, 4 = 1/16), `accentSound` (`click` default metronome click, `wood` woodblock), `playing`; `lang`; `shortcuts={false}` on touch screens; `mute`.
- Beat 1 is always accented; the user only picks its sound. There is no volume control.
- Subdivision does not apply in 6/8: the control is disabled with "Not used in 6/8." / "Không áp dụng cho 6/8."
- Changing BPM, time signature or subdivision while playing takes effect from the next bar; the panel says so ("New settings start on the next bar." / "Thay đổi áp dụng từ ô nhịp tiếp theo.").
- Tap tempo needs two taps within 2.5 s; the average gap sets the BPM.
- Keyboard (desktop): Space play/stop · ↑/↓ ±1, held ±10 repeatedly · ←/→ accent sound · Q W E R time signature · A S D F subdivision (1/4, 1/8, 1/8T, 1/16) · T tap.
- The BPM block (− number +) is centred between the metronome drawing and Play.
- **Count display:** a full-width sunken strip under the tempo — the large beat circles (`BeatIndicator size="lg"`) and, after a divider, the bar number in 52px mono. It is the part a drummer watches while playing, so it is the largest, highest-contrast element on the page.
- **Bar counter** inside the count display: starts at 1 on the first downbeat after Play and adds one each time the count returns to beat 1 (4/4: after 4 beats; 6/8: after 6). It resets on the next Play and shows "–" before the first bar; the number keeps its last value, greyed, while stopped.
- Wraps itself in a size container: from 880px wide the panel lays out sideways (art, tempo, slider and beats on the left; settings on the right; note and Tap tempo underneath), so the page fits a laptop screen without scrolling.
- The real app should schedule clicks ahead with the Web Audio clock (look-ahead scheduler), not timers; this bundle's timer loop is for previews.
- Labels stay English for music terms in Vietnamese too (Time signature, Subdivision, Accent sound, Tap tempo).
- **Settings:** the three controls share one width; time signature and subdivision split it into equal options, accent sound lets each option take the width its name needs. Accent sound: Click, Woodblock, Drumstick (← → cycles). A setting that does not apply greys out and explains itself in a tooltip on its row (subdivision in 6/8); nothing is added inline.
- **BPM:** click the number to type a tempo; Enter applies, Esc cancels.
- **Tempo press** (↑ / ↓ or the − / + buttons): tap (released within 0.5s) → ±1 on release; hold 0.5s → ±10 once, no ±1; keep holding another 0.5s → ±10 every 0.2s until released. Moving the pointer off a button cancels. Enter/Space on a focused button is ±1.
- **Narrow layouts:** the tempo row sizes itself to its own width (container units), so the BPM number, the art and Play shrink together and − / + (with their key badges) never sit under Play.
- **Sound** (← →) picks a whole set — Click, Woodblock or Voice — used for every beat: beat 1 is the higher, louder accent of that set, the other beats and the subdivisions use the same set's softer voices.
- **Drumstick** set: beat 1 is a bright, loud two-layer "tock"; the other beats are a dull, soft tap — clearly different by pitch and level.
- **First Play:** the browser's audio clock starts suspended; the beat loop waits until it is running (and audio is warmed up on the first tap or key anywhere), so the first beats are not bunched together. The sheet player does the same.
- **Timing:** every click is scheduled on the audio clock a little ahead (0.12 s; 1.6 s while the tab is hidden, where browsers slow timers to about once a second), so the tempo stays exact in a background tab. The beat display and the arm follow when each click is heard. The sheet player uses the same clock.
- **Voice:** every bar is counted aloud with the click still sounding underneath. Beat 1 is an emphatic "ONE!" (its own recording, about +5 dB over the other numbers); the count follows the subdivision — 1/4 "one two three four"; 1/8 "one and two and …"; 1/8T "one trip let …"; 1/16 "one e and a …" (2/4, 3/4, 6/8 count to two, three, six); syllables sit a little lower than the numbers. Each word starts early by its measured vowel onset so it lands on the click, and is cut to just under its step. Voice: Piper neural TTS with the "Lessac" narrator voice (smooth, audiobook-like), ~48 KB of MP3s built in. Note: the Lessac voice comes from the Blizzard 2013 dataset, whose licence should be checked before any commercial use. A saved "Drumstick" choice opens as Voice.
