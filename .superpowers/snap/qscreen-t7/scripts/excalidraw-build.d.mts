import type { Plugin } from "vite";
export declare const mermaidStub: string;
export declare function excalidrawFonts(): Plugin;
export declare function keepStylesPanel(code: string): { code: string; shown: number; styles: number; extra: number; picks: number; types: number };
export declare function ownGrabPoints(code: string): { code: string; keys: number };
export declare function excalidrawStylesPanel(): Plugin;
