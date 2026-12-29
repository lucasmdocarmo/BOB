// Five plain icons drawn for this trial. The real app has its own set.
import type { Kind } from "./model.ts";

const svg = (colour: string, lines: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 48 48"><rect x="1" y="1" width="46" height="46" rx="11" fill="${colour}"/><g fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${lines}</g></svg>`;

const DRAWN: Record<Kind, string> = {
  service: svg("#4263eb", `<rect x="12" y="12" width="24" height="10" rx="2.5"/><rect x="12" y="26" width="24" height="10" rx="2.5"/><path d="M17 17h.1M17 31h.1M23 17h8M23 31h8"/>`),
  database: svg("#2b8a3e", `<ellipse cx="24" cy="14.5" rx="11" ry="4.5"/><path d="M13 14.5v19c0 2.5 4.9 4.5 11 4.5s11-2 11-4.5v-19M13 24c0 2.5 4.9 4.5 11 4.5s11-2 11-4.5"/>`),
  cache: svg("#c2255c", `<path d="M26 10 14 27h9l-1 11 12-17h-9z"/>`),
  queue: svg("#9c5a00", `<rect x="10" y="17" width="7" height="14" rx="1.5"/><rect x="20.5" y="17" width="7" height="14" rx="1.5"/><path d="M32 24h8M36.5 20l4 4-4 4"/>`),
  gateway: svg("#6741d9", `<path d="M14 37V17a10 10 0 0 1 20 0v20M10 37h28M24 37V25M24 25l-4 4M24 25l4 4"/>`),
};

export const PALETTE: { kind: Kind; name: string; icon: string }[] = (
  [
    ["service", "Service"],
    ["database", "SQL database"],
    ["cache", "Cache"],
    ["queue", "Queue"],
    ["gateway", "Gateway"],
  ] as const
).map(([kind, name]) => ({ kind, name, icon: `data:image/svg+xml;base64,${btoa(DRAWN[kind])}` }));

/** The icons as Excalidraw keeps pictures: once for each kind, however many pieces show it. */
export const iconFiles = () => PALETTE.map((p) => ({ id: `icon-${p.kind}`, mimeType: "image/svg+xml", dataURL: p.icon, created: Date.now() }));
