import { useMemo } from "react";
import type { Bob } from "../canvas/bob.ts";
import type { OpenAttempt } from "./attempt.ts";
import { createStates, type States } from "./states.ts";

/** The states of the nine stages. Who shows them watches them itself: the screen would draw the canvas anew with each of their changes. */
export const useStageState = (attempt: OpenAttempt, bob: Bob | null): States => useMemo(() => createStates(attempt, bob), [attempt, bob]);
