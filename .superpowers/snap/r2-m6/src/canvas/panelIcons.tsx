// The small drawings on the buttons of BOB's sections in the style panel.
import type { ReactNode } from "react";
import type { How } from "../pieces/align.ts";

/** The shapes by their ids, as Owl draws them. */
const SHAPES: Readonly<Record<string, ReactNode>> = {
  container: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="1" />
      <path d="M3 8.5h18" />
    </>
  ),
  hcontainer: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="1" />
      <path d="M7.5 4v16" />
    </>
  ),
  list: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="1" />
      <path d="M4 7.5h16M7 11.5h8M7 14.5h8M7 17.5h8" />
    </>
  ),
  diamond: <path d="M12 3l9 9-9 9-9-9z" />,
  process: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="1" />
      <path d="M6.5 6v12M17.5 6v12" />
    </>
  ),
  cylinder: (
    <>
      <ellipse cx="12" cy="6" rx="7" ry="2.5" />
      <path d="M5 6v12a7 2.5 0 0 0 14 0V6" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="7.5" r="3.5" />
      <path d="M5 20v-2a7 6 0 0 1 14 0v2z" />
    </>
  ),
  datastore: (
    <>
      <ellipse cx="12" cy="6" rx="7" ry="2.5" />
      <path d="M5 6v12a7 2.5 0 0 0 14 0V6M5 9a7 2.5 0 0 0 14 0M5 12a7 2.5 0 0 0 14 0" />
    </>
  ),
  annotation: <path d="M16 4h-4v16h4M5 12h7" />,
  bracket: <path d="M16 4h-6v16h6" />,
  parallel: (
    <>
      <path d="M3 7h18M3 17h18" />
      <path d="M7 10l2 2-2 2-2-2zM12 10l2 2-2 2-2-2zM17 10l2 2-2 2-2-2z" fill="#ffd43b" strokeWidth="1" />
    </>
  ),
  transfer: <path d="M3 9h10V5l8 7-8 7v-4H3z" />,
};

/** Excalidraw's own symbols for lining up, which it does not give away: from its `icons.tsx`, under its MIT licence. */
const ALIGNS: Readonly<Record<How, string>> = {
  left: "M3.333 3.333v13.334M15.208 4.792H8.125c-.92 0-1.667.746-1.667 1.666v.417c0 .92.747 1.667 1.667 1.667h7.083c.92 0 1.667-.747 1.667-1.667v-.417c0-.92-.746-1.666-1.667-1.666ZM12.516 11.458H8.125c-.92 0-1.667.746-1.667 1.667v.417c0 .92.747 1.666 1.667 1.666h4.391c.92 0 1.667-.746 1.667-1.666v-.417c0-.92-.746-1.667-1.667-1.667Z",
  centre: "M10 18.333v-2.916M10 11.667V8.333M10 4.583V1.667M4.792 13.125v.417c0 .92.746 1.666 1.666 1.666h7.084c.92 0 1.666-.746 1.666-1.666v-.417c0-.92-.746-1.667-1.666-1.667H6.458c-.92 0-1.666.746-1.666 1.667ZM6.458 6.458v.417c0 .92.747 1.667 1.667 1.667h3.75c.92 0 1.667-.747 1.667-1.667v-.417c0-.92-.746-1.666-1.667-1.666h-3.75c-.92 0-1.667.746-1.667 1.666Z",
  right: "M16.667 3.333v13.334M11.875 4.792H4.792c-.92 0-1.667.746-1.667 1.666v.417c0 .92.746 1.667 1.667 1.667h7.083c.92 0 1.667-.747 1.667-1.667v-.417c0-.92-.746-1.666-1.667-1.666ZM11.683 11.458H7.292c-.92 0-1.667.746-1.667 1.667v.417c0 .92.746 1.666 1.667 1.666h4.39c.921 0 1.667-.746 1.667-1.666v-.417c0-.92-.746-1.667-1.666-1.667Z",
  across: "M16.667 3.333v13.334M3.333 3.333v13.334M14.375 10.208v-.416c0-.92-.746-1.667-1.667-1.667H7.292c-.92 0-1.667.746-1.667 1.667v.416c0 .92.746 1.667 1.667 1.667h5.416c.92 0 1.667-.746 1.667-1.667Z",
  top: "M3.333 3.333h13.334M13.542 6.458h-.417c-.92 0-1.667.747-1.667 1.667v7.083c0 .92.746 1.667 1.667 1.667h.417c.92 0 1.666-.746 1.666-1.667V8.125c0-.92-.746-1.667-1.666-1.667ZM6.875 6.458h-.417c-.92 0-1.666.747-1.666 1.667v3.75c0 .92.746 1.667 1.666 1.667h.417c.92 0 1.667-.746 1.667-1.667v-3.75c0-.92-.747-1.667-1.667-1.667Z",
  middle: "M1.667 10h2.916M8.333 10h3.334M15.417 10h2.916M6.875 4.792h-.417c-.92 0-1.666.746-1.666 1.666v7.084c0 .92.746 1.666 1.666 1.666h.417c.92 0 1.667-.746 1.667-1.666V6.458c0-.92-.747-1.666-1.667-1.666ZM13.542 6.458h-.417c-.92 0-1.667.747-1.667 1.667v3.75c0 .92.746 1.667 1.667 1.667h.417c.92 0 1.666-.746 1.666-1.667v-3.75c0-.92-.746-1.667-1.666-1.667Z",
  bottom: "M3.333 16.667h13.334M6.875 3.125h-.417c-.92 0-1.666.746-1.666 1.667v7.083c0 .92.746 1.667 1.666 1.667h.417c.92 0 1.667-.746 1.667-1.667V4.792c0-.92-.747-1.667-1.667-1.667ZM13.542 5.817h-.417c-.92 0-1.667.747-1.667 1.667v4.391c0 .92.746 1.667 1.667 1.667h.417c.92 0 1.666-.746 1.666-1.667V7.484c0-.92-.746-1.667-1.666-1.667Z",
  down: "M3.333 3.333h13.334M3.333 16.667h13.334M10.208 5.625h-.416c-.92 0-1.667.746-1.667 1.667v5.416c0 .92.746 1.667 1.667 1.667h.416c.92 0 1.667-.746 1.667-1.667V7.292c0-.92-.746-1.667-1.667-1.667Z",
};

const LINES = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export const ShapeIcon = ({ shape }: { shape: string }): ReactNode => (
  <svg viewBox="0 0 24 24" strokeWidth="1.5" {...LINES}>
    {SHAPES[shape]}
  </svg>
);

export const AlignIcon = ({ how }: { how: How }): ReactNode => (
  <svg viewBox="0 0 20 20" strokeWidth="1.25" {...LINES}>
    <path d={ALIGNS[how]} />
  </svg>
);

/** A window with a panel at its left. */
export const PanelIcon = (): ReactNode => (
  <svg viewBox="0 0 24 24" width="16" height="16" strokeWidth="1.8" {...LINES}>
    <rect x="3.5" y="5" width="17" height="14" rx="2" />
    <path d="M9.5 5v14" />
  </svg>
);
