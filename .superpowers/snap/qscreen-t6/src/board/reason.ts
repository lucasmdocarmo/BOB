import type { Reason } from "../api/types.ts";

const TEXTS: Record<Reason, string> = {
  auto: "Kept while you were drawing",
  shrunk: "Before much was erased",
  replaced: 'Replaced when "Keep mine" was chosen',
  set_aside: "Not used, because the board had changed on another screen",
  before_restore: "Before going back to an earlier version",
};

/** Why the library kept an earlier version, in the words of the list. */
export function reasonText(reason: Reason): string {
  return TEXTS[reason];
}
