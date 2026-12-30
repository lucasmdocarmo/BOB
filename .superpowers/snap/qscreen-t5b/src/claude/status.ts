// What the screens know of the connection to Claude, in words, and the one place that asks for it. The Settings window and
// the chat show the same.
import { call, errorText } from "../api/tauri.ts";
import type { ClaudeStatus, SignIn, Tested } from "../api/types.ts";

export type ClaudeWords = { ready: boolean; title: string; help: string; steps: { done: boolean; text: string }[] };

/** What to do when the plan may not have paid. For whoever could not be seen there is nothing that the learner can do. */
function mayNotHavePaid({ paid_by }: ClaudeStatus): string {
  if (paid_by === "credits") return "BOB stopped at once, because usage credits were paying. Turn usage credits off (step 3 in Settings), then press Try again in Settings.";
  if (paid_by === "key") return "BOB stopped at once, because an API key was paying. Sign out and in again (step 2 in Settings), then press Try again in Settings.";
  return "BOB could not see who paid. Claude Code may have changed with an update, and BOB has to be adapted to it first. After an update of BOB, press Try again in Settings. Before that, BOB lets only one more question through.";
}

/** The title and the help for each way of being signed in that is not a plan. The chat shows them too, and it has no steps. */
const NOT_READY: Record<Exclude<SignIn["is"], "plan">, [string, string]> = {
  signed_out: ["Signed out of Claude Code", "Sign in with your Claude plan (step 2 in Settings)."],
  not_a_plan: [
    "Not a Claude plan",
    "BOB works with a Claude plan only: Pro, Max or Team. It uses nothing else, so that nothing is billed beyond your plan. Sign in with that account (step 2 in Settings).",
  ],
  key_beside: [
    "Claude Code has an API key too",
    "It could use the key in place of your plan, so BOB asks nothing. Sign out and in again (step 2 in Settings). If this message stays, the key is in Claude Code's own settings: remove it there.",
  ],
  unknown: ["Sign-in not known", "Claude Code did not say how it is signed in. Press Check again in step 2 in Settings."],
};

// The commands stand between backquotes. `claude auth logout` leaves every account, a saved key too.
const SIGN_IN = "Open Terminal, type `claude auth login` and sign in with your Claude account.";
const SIGN_IN_PLAN = "Open Terminal, type `claude auth login` and sign in with the account that has your plan.";
const SIGN_IN_AGAIN = "Open Terminal and type `claude auth logout`. Then type `claude auth login` and sign in with your Claude account.";

/** What step 2 says to do in Terminal, or nothing when there is nothing to do there. */
export function signInWords(status: ClaudeStatus | null): string {
  // Signing out takes a saved key away. It changes nothing for whoever could not be seen, and credits are for step 3.
  if (status?.credits && status.paid_by === "key") return SIGN_IN_AGAIN;
  if (status?.credits && status.paid_by !== "credits") return "";
  const is = status?.sign_in?.is;
  if (is === "plan") return "";
  if (is === "key_beside") return SIGN_IN_AGAIN;
  return is === "not_a_plan" ? SIGN_IN_PLAN : SIGN_IN;
}

function standing(status: ClaudeStatus): [string, string] {
  const { program, sign_in } = status;
  if (status.credits) return ["Your plan may not have paid", mayNotHavePaid(status)];
  if (program === null) {
    return ["Claude Code is not installed", "BOB asks Claude through the Claude Code program. Install it (step 1 in Settings), then press Check again in step 2."];
  }
  if (sign_in?.is === "plan") return ["In use", `Claude ${sign_in.plan}. BOB asks through this plan.`];
  return NOT_READY[sign_in?.is ?? "unknown"];
}

/** Null: there is no answer yet. A step that is done is one that BOB can see is done, so never the one about credits. */
export function claudeWords(status: ClaudeStatus | null): ClaudeWords {
  const installed = status !== null && status.program !== null;
  const signedIn = installed && status.sign_in?.is === "plan";
  const [title, help] = status ? standing(status) : ["Looking for Claude...", ""];
  return {
    ready: signedIn && !status?.credits,
    title,
    help,
    steps: [
      { done: installed, text: "Install Claude Code" },
      { done: signedIn, text: "Sign in with your Claude plan" },
      { done: false, text: "Turn usage credits off" },
    ],
  };
}

const seconds = (ms: number) => (ms / 1000).toFixed(1);

/** What answered a test, and how long it took. The program names the model in full, as "claude-sonnet-5-6". */
export function testedWords({ model, checked_ms, answered_ms }: Tested): string {
  const name = ["Sonnet", "Opus", "Haiku"].find((n) => model?.includes(n.toLowerCase())) ?? model ?? "Claude";
  return `${name} answered in ${seconds(answered_ms)} seconds. The sign-in check took ${seconds(checked_ms)} seconds.`;
}

/** Who paid for a test. BOB can only tell what Claude Code said about it. */
function paidWords({ plan_confirmed }: Tested): string {
  if (plan_confirmed) return "Claude Code confirmed that your plan paid for this.";
  return "Claude Code did not say who paid. Check Settings > Usage on claude.ai.";
}

type Asks = { status: () => Promise<ClaudeStatus>; retry: () => Promise<ClaudeStatus>; test: () => Promise<Tested>; now: () => number };

/** A test of the connection. It is kept here, so that closing the window does not let a second one start. */
export type Testing = { busy: boolean; said: string; paid: string; failed: string };

/** How long the window's focus waits between two askings: each one starts Claude Code. */
const APART_MS = 5000;

export function claudeStore(ask: Asks) {
  let status: ClaudeStatus | null = null;
  let failure = "";
  let testing: Testing = { busy: false, said: "", paid: "", failed: "" };
  let underWay: Promise<void> | null = null;
  // Asked in this very turn of the page, so after whatever anybody who asks now has seen.
  let justAsked = false;
  let waiting: Promise<void> | null = null;
  let retrying: Promise<void> | null = null;
  // Only the newest question's answer counts: an older one may say that credits pay after "Try again".
  let newest = 0;
  let askedAt = -Infinity;
  const watchers = new Set<() => void>();
  const tell = () => watchers.forEach((changed) => changed());

  const fetch = (question: () => Promise<ClaudeStatus>): Promise<void> => {
    const mine = ++newest;
    askedAt = ask.now();
    justAsked = true;
    queueMicrotask(() => (justAsked = false));
    const done: Promise<void> = question()
      .then(
        (next) => {
          if (mine !== newest) return;
          status = next;
          failure = "";
        },
        (e: unknown) => {
          if (mine === newest) failure = errorText(e);
        },
      )
      .then(() => {
        if (underWay !== done) return;
        underWay = null;
        tell();
      });
    underWay = done;
    tell();
    return done;
  };
  /** After everything that is on its way, a "Try again" that came meanwhile too. */
  const follow = async () => {
    while (underWay) await underWay;
    waiting = null;
    return fetch(ask.status);
  };
  /** A status that was asked for after now. One that was sent before may not know what has happened since. */
  const refresh = (): Promise<void> => {
    if (!underWay) return fetch(ask.status);
    return justAsked ? underWay : (waiting ??= follow());
  };

  return {
    /** The last status that was had, also while a new one is on its way. Null until the first. */
    get: () => status,
    looking: () => underWay !== null,
    /** Why the last asking gave nothing, or nothing. */
    failure: () => failure,
    tested: () => testing,
    watch(changed: () => void): () => void {
      watchers.add(changed);
      return () => void watchers.delete(changed);
    },
    refresh,
    /** For the learner's own button only: it forgets that the plan may not have paid. */
    retry: (): Promise<void> => (retrying ??= fetch(ask.retry).finally(() => (retrying = null))),
    /** The window has the focus again, perhaps from Terminal. */
    focused(): void {
      if (status && claudeWords(status).ready) return;
      if (ask.now() - askedAt >= APART_MS) void refresh();
    },
    async test(): Promise<void> {
      if (testing.busy) return;
      testing = { busy: true, said: "", paid: "", failed: "" };
      tell();
      try {
        const tested = await ask.test();
        testing = { busy: false, said: testedWords(tested), paid: paidWords(tested), failed: "" };
      } catch (e) {
        testing = { busy: false, said: "", paid: "", failed: errorText(e) };
      }
      tell();
      // A failure can change how Claude stands, and an answer the count of today.
      void refresh();
    },
  };
}

export const claude = claudeStore({
  status: () => call("claude_status"),
  retry: () => call("retry_claude"),
  test: () => call("test_claude"),
  now: () => Date.now(),
});
