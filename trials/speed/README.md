# The speed trial

It answers one question before BOB is built: is Claude, on your own plan, fast and sharp enough to check a design while you draw it?

It sends the same kind of request that BOB would send: a design of a URL shortener with three planted flaws. Sonnet and Haiku each check it five times with a new run of Claude Code for every request, and five times in one session kept open. That is 20 requests, one after another, and the trial never repeats one. Claude Code itself may: when a server is busy or a connection drops, it sends the request again, up to 10 times. The table shows how often that happened, as far as the trial can tell.

The five designs differ in one harmless detail each. The three flaws are the same in all of them, so in a session kept open Claude can repeat its earlier answer. The flaw count of an open session mostly shows whether its first answer was right. Judge sharpness by the new sessions.

This is a throwaway. It has no dependencies and needs Node 22.

## Run it

Only you can run it, in a terminal, from the folder of the project:

```sh
node trials/speed/run.mjs
```

**It uses your Claude plan.** The 20 requests count towards your plan's limits. It goes on only when Claude Code is signed in with a claude.ai plan, never with a Console account or an API key, and only after you type `yes`.

Before you type it, open Settings > Usage in Claude. Note the usage shown there, and turn usage credits off if they are on. Look at the usage again after the run: the difference is what 20 checks cost, and BOB's daily allowance will be based on it.

A request gets 90 seconds, so the whole run takes at most half an hour. When Claude reports an error, such as your plan's limit, the run stops and keeps what it has. It also stops as soon as Claude Code says that usage credits are paying, but by then one or two requests may have been paid with them. That is why you turn them off first.

## What it measures

| Column | Meaning |
|---|---|
| Whole answers of 5 | Requests that were answered to the end |
| First finding | Time until the first whole finding could be shown (the middle value of the requests) |
| Last finding | Time until the last one |
| First message | Sessions kept open only: the first request, which also waits for Claude Code to start. The two columns before it leave this one out. |
| Flaws found | Out of three for each whole answer. A flaw counts when a warning, a mistake or a critical finding names the right part and uses one of the expected words. |
| Skipped lines | Lines that were not in the form that Claude was asked for |
| Sent again | At least how often Claude Code repeated a request by itself, and for how many requests |
| Errors | Requests without a whole answer, and why |

In the middle values, a request that brought no finding counts as slower than all others, and "none" means that the middle one brought none. Requests that Claude Code sent again, or that an error other than the 90 seconds cut short, say nothing about Claude's speed and are left out. A "-" means that no request was left to measure.

The table and the full answers are saved in `trials/speed/results/`, on this computer only. Nothing about your account is saved.

**Confirm the count of flaws before you use it.** It goes by words, so it can miss a flaw that Claude described differently, or count a complaint about something else. The `.md` file lists every finding with the flaw it was counted for, or "not counted". Read the titles and correct the count.

## What the result decides

Take the fastest combination that finds the flaws reliably, and look at its first finding. If a new session is fast enough, it wins over one kept open, because it is simpler.

| First finding | What happens |
|---|---|
| Within about 5 seconds | BOB is built as designed |
| Up to about 10 seconds | BOB is built, with checks that start a little later and cover larger steps |
| Slower | Stop and decide together. Your ChatGPT plan is one option. |

These limits come from section 15 of the [design](../../docs/superpowers/specs/2026-12-22-system-design-trainer-design.md).

## Test it

```sh
node --test trials/speed/test/*.test.mjs
```

The tests use a stand-in, `test/fake-claude.mjs`. They never start the real Claude Code and never use your plan.
