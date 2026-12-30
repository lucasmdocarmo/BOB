import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { packs } from "./api/packs.ts";
import { App } from "./App.tsx";
import { inTextField } from "./canvas/scene.ts";
import { chosenInMenu } from "./editMenu.ts";
import { leaving } from "./leaving.ts";
import { listenForSettings } from "./settings/listen.ts";
import { settings, settingsWindow } from "./settings/store.ts";
import { followTheme } from "./settings/theme.ts";
import "./styles/base.css";
import "./styles/home.css";
import "./styles/board.css";

// Before the first board can open. Why it fails is for Home to say, and a board opens without the packs too.
packs.load().catch(() => {});
followTheme(settings);

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

// WebKit's own right-click menu has "Reload" in it, which would throw away what is not saved yet. A text field keeps
// its menu, for copy and paste.
window.addEventListener("contextmenu", (e) => {
  if (!inTextField(e.target)) e.preventDefault();
});

const appWindow = getCurrentWindow();
void appWindow.listen<string>("edit", ({ payload }) => chosenInMenu(payload));
listenForSettings();

// One listener for the life of the page, never removed. Tauri still counts a listener after the page is loaded again,
// and then waits for it to close the window: with one for each board, the window could never be closed again.
void appWindow.onCloseRequested(async (event) => {
  let close = false;
  try {
    close = leaving.ask ? await leaving.ask() : true;
  } catch {
    // Nothing says that the drawing is in safety, so the window stays.
  }
  if (close) return;
  event.preventDefault();
  // Settings would hide the question.
  settingsWindow.close();
  try {
    // The board is asking a question now, and a minimised window would hide it.
    await appWindow.unminimize();
    await appWindow.setFocus();
  } catch {
    // The window stays open either way, which is what matters here.
  }
});
