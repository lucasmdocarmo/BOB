import type { ReactNode } from "react";
import { cleanDetails, listName } from "../pieces/details.ts";
import type { Form } from "../pieces/outline.ts";
import { Note } from "./Note.tsx";

/** What a piece does or keeps, a line for each. It is kept as a note is. */
export function Details({ details, form, onKeep }: { details: readonly string[]; form: Form; onKeep: (details: string[]) => void }): ReactNode {
  const name = listName(form) ?? "";
  return <Note note={details.join("\n")} onKeep={(typed) => onKeep(cleanDetails(typed, form))} says={name} hint={name === "Keeps" ? "What it keeps, one per line" : "What it does, one per line"} />;
}
