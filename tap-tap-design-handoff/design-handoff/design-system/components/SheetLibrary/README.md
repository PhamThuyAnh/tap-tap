# SheetLibrary

The Sheets page: title, the local-storage note, Import JSON and New sheet, then the list of `SheetCard`s, with the rename and delete dialogs and import toasts built in.

- **Provide:** `sheets` + `onSheetsChange` (or `defaultSheets`), `lang`, `onOpen(id)`, optional `onCreate`, `inlineDialogs` for previews.
- Sheets live in the browser (IndexedDB) and save automatically; there is no account and no sharing by link. Export JSON is the backup; Import JSON always adds a new sheet and never overwrites one.
- An invalid or damaged file shows the danger toast and changes nothing.
- Empty state: "No sheets yet. Start a sheet →" / "Chưa có sheet nào. Soạn sheet mới →".
- File format: `{ "app": "tap&tap", "format": 1, "sheet": { title, bpm, meter, bars, pattern, marks, repeats, created, updated } }` (`TapTap.sheetToJson` / `sheetFromJson`).
- **List or grid:** a List / Grid switch in the header (`view`, `defaultView` — **grid** by default, `onViewChange`); grid shows cards (pattern on top, title, meta, actions) in columns of at least 260px.
- **Import:** only files named `*.taptap.json` are accepted (anything else shows an error toast and changes nothing); an imported sheet whose name is already used becomes "Name (1)", "Name (2)" …
- `samples` (array of sheets) adds a **Restore sample sheets** button (restore icon) to the header: after confirming, every sample goes back to how it shipped (deleted ones come back, edited ones are reset) and the user's own sheets are left alone. `onRestoreSamples` is called afterwards.
- **Arrival animation:** on the app's `tt:page` event for `sheets`, the metronome panel is cut into tiles (one per visible card, in the cards' grid) that fly to the cards with a bounce, then the cards appear.
