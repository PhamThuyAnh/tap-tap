# KeyHint

A label joined to a keycap, showing which key does what; the cap turns terracotta while active.

- **Provide:** `keyLabel`, `label`, `tone` (adds a lane colour square), `active`.
- Use it in shortcut help and inline hints ("Press <KeyHint keyLabel="Space"/> to play"). Drum keys are shown on the kit and lane names in the editor.
- Listen to `KeyboardEvent.code` so Vietnamese input methods (Telex, VNI) do not swallow the keys.
