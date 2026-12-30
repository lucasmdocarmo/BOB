import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { excalidrawFonts, excalidrawStylesPanel, mermaidStub } from "./scripts/excalidraw-build.mjs";

export default defineConfig({
  plugins: [react(), excalidrawFonts(), excalidrawStylesPanel()],
  // The dev server uses a pre-bundled copy of Excalidraw, made without the plugins above.
  optimizeDeps: { rolldownOptions: { plugins: [excalidrawStylesPanel()] } },
  clearScreen: false,
  resolve: {
    alias: { "@excalidraw/mermaid-to-excalidraw": mermaidStub },
  },
  // Owl uses 1420 and the canvas trial 1430, so all can run at once. Tauri expects the port to stay the same.
  server: {
    port: 1440,
    strictPort: true,
    watch: { ignored: ["**/src-tauri/**", "**/crates/**", "**/target/**", "**/trials/**"] },
  },
  build: { target: "es2022", chunkSizeWarningLimit: 4000 },
});
