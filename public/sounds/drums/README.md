# Drum samples

Twelve recorded one-shots, one per kit piece; `manifest.json` maps each piece to its file: kick, snare, cross stick
(`xstick`), tom 1, tom 2, floor tom, closed and open hi-hat, crash 1, crash 2, ride, ride bell. The hi-hat pedal
("chick") reuses the closed hi-hat, played lower.

**Source.** The SampleFocus collection [Acoustic Drum Kit](https://samplefocus.com/collections/acoustic-drum-kit), under SampleFocus' standard licence. The
titles and uploaders of the individual samples were not recorded when the kit was put together.

**Processing.** Done once for the web demo (`tap-tap-design-handoff/design-handoff/reference/taptap-demo.html`, where
they are embedded as base64): trimmed, faded out, peak-normalised, mono MP3 at 96 kbps, about 250 KB in all.
`npm run sounds` (`scripts/extract-sounds.mjs`) decodes them from the demo without changing them. Levels between
pieces are balanced in code (`SAMPLE_MIX` in `src/audio/drums.ts`), not in the files.

**Licence.** The design hand-off read the standard licence as "use inside the app, not offered as downloadable
files". On 19 Dec 2026 the owner chose to ship them with the public site; see `DECISIONS.md`, "Licences".
