# Dialog

A modal card on a scrim for decisions that need a confirm: delete a sheet, rename a sheet.

- **Provide:** `open`, `title`, children (body text or a field), `confirmLabel`, `cancelLabel`, `onConfirm`, `onCancel`, `tone="danger"` for destructive actions (renders as `alertdialog` with a danger button), `confirmIcon`, `inline` to place it inside a positioned container instead of the viewport.
- Delete copy: "Delete “{name}”?" — "The sheet is removed from this browser and can’t be restored. Export JSON first if you want a backup." / "Xoá “{tên}”?" — "Sheet sẽ bị xoá khỏi trình duyệt này và không thể khôi phục. Hãy xuất JSON trước nếu muốn giữ bản sao lưu."
- Renders into `<body>` (a portal) so it always centres on the screen, even inside the sliding pages; pass `inline` to keep it inside a container.
- Focus moves into the card on open and back on close; Esc and the scrim cancel.
