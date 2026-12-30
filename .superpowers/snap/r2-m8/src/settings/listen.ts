// What Rust tells the page that has to do with Settings and the connection to Claude.
import { getCurrentWindow } from "@tauri-apps/api/window";
import { claude } from "../claude/status.ts";
import { openSettings } from "./store.ts";

/** Once, for the life of the page: the listeners are never removed (see `onCloseRequested` in src/main.tsx). */
export function listenForSettings(): void {
  const appWindow = getCurrentWindow();
  void appWindow.listen("open-settings", () => openSettings());
  // Coming back from Terminal is enough to see that the sign-in is done.
  void appWindow.onFocusChanged(({ payload: focused }) => {
    if (focused) claude.focused();
  });
}
