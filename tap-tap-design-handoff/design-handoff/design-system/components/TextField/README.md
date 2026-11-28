# TextField

A labelled single-line input with optional leading icon, hint, error and a trailing action slot — used for the sheet name in the rename dialog.

- **Provide:** `label` (always visible), the usual input props, `hint` or `error`, `icon`, `action`.
- Errors say what to do: "Give the sheet a name." / "Hãy đặt tên cho sheet." Sheet names are capped at 80 characters.
- Input text is 16px so tablet browsers do not zoom on focus.
