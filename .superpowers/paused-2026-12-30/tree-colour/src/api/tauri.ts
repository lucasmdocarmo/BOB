import { invoke } from "@tauri-apps/api/core";
import { caller } from "./commands.ts";

export const call = caller((name, args) => invoke(name, args));

/** Rust's errors arrive as plain strings. */
export const errorText = (e: unknown): string => (typeof e === "string" ? e : e instanceof Error ? e.message : String(e));
