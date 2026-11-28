# SheetCard

One row on the Sheets page: a pad thumbnail, title, tempo · meter · length, created and edited dates, and four icon actions.

- **Provide:** `title`, `bpm`, `timeSignature`, `bars`, `created`, `updated` (ISO dates, shown dd/mm/yyyy), `pattern` (hi-hat/snare/kick steps for the thumbnail), `lang`, and `onOpen`, `onRename`, `onDuplicate`, `onExport`, `onDelete`.
- The whole card opens the sheet; Rename, Duplicate, Export JSON and Delete are separate icon buttons (Delete in danger tone, confirmed by a `Dialog`).
- Rest `shadow-sm`; hover lifts 2px to `shadow-md`.
- **Preview:** three rows for the first bar — cymbals & hi-hat (incl. ride, ride bell, both crashes), snare & toms (incl. cross stick), kick & hi-hat pedal. A sheet with nothing in a row shows that row empty (no placeholder pattern).
