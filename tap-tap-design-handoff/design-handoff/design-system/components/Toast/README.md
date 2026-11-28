# Toast

A short message that confirms or explains what just happened — file imported, import failed.

- **Provide:** `tone` (`success` | `danger` | `info`), `title`, `message`, optional `icon`, `onClose`.
- Import error: "Couldn’t import the file" — "It isn’t a tap&tap sheet or it is damaged. Your sheets haven’t changed." / "Không thể nhập file" — "File không phải sheet tap&tap hoặc đã bị hỏng. Dữ liệu hiện có không bị thay đổi."
- Toasts sit bottom-right and leave after about 4 seconds; danger toasts are announced with `role="alert"`.
