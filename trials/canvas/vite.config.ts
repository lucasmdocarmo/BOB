import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { excalidrawFonts, mermaidStub } from "./scripts/excalidraw-build.mjs";

export default defineConfig({
  plugins: [react(), excalidrawFonts()],
  clearScreen: false,
  resolve: {
    alias: { "@excalidraw/mermaid-to-excalidraw": mermaidStub },
  },
  // Owl uses 1420, so both can run at once. Tauri expects the port to stay the same.
  server: { port: 1430, strictPort: true, watch: { ignored: ["**/src-tauri/**"] } },
  build: { target: "es2022", chunkSizeWarningLimit: 4000 },
});
