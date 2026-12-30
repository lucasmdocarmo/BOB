// What the keys do: BOB's own (src/pieces/keys.ts and src-tauri/src/menu.rs) and the useful ones of Excalidraw. Keep in
// step with those; tests/screen/settings.test.mjs checks what BOB takes. Two spaces part keys that do the same.

export const SHORTCUTS: readonly { does: string; keys: string }[] = [
  { does: "Settings", keys: "⌘," },
  { does: "Undo, redo", keys: "⌘Z  ⌘⇧Z" },
  { does: "Select all", keys: "⌘A" },
  { does: "Copy, paste", keys: "⌘C  ⌘V" },
  { does: "Cut", keys: "⌘X" },
  { does: "Duplicate", keys: "⌘D" },
  { does: "Rename the selected piece or group", keys: "Enter" },
  { does: "Delete what is selected", keys: "Delete  Backspace" },
  { does: "Put a group around what is selected", keys: "⌘G" },
  { does: "Align the left or right edges", keys: "⌘⇧←  ⌘⇧→" },
  { does: "Align the top or bottom edges", keys: "⌘⇧↑  ⌘⇧↓" },
  { does: "Line up the centres across, or down", keys: "⌥H  ⌥V" },
  { does: "Select, move the view", keys: "V  H" },
  { does: "Rectangle, diamond, ellipse", keys: "R  D  O" },
  { does: "Arrow, line, pen", keys: "A  L  P" },
  { does: "Text, eraser", keys: "T  E" },
  { does: "Send backward, bring forward", keys: "⌘[  ⌘]" },
  { does: "Zoom in, zoom out, back to 100%", keys: "⌘=  ⌘-  ⌘0" },
  { does: "See the whole drawing", keys: "⇧1" },
  { does: "Move the view with any tool", keys: "Space and drag" },
  { does: "Close a menu or this window", keys: "Esc" },
  { does: "In the chat box: send", keys: "Enter" },
  { does: "In the chat box: new line", keys: "⇧Enter" },
];
