// The light of the newest explanation, for the board that is open. It ends when the learner turns to something else there.
import { useEffect } from "react";
import type { OpenAttempt } from "../challenge/attempt.ts";
import type { Chat } from "./asking.ts";
import { createLighting, type Lighting } from "./lighting.ts";

/** One for each chat, which stays while its board is closed. */
const lights = new WeakMap<Chat, Lighting>();
function lightingOf(chat: Chat): Lighting {
  const light = lights.get(chat) ?? createLighting(chat);
  lights.set(chat, light);
  return light;
}

export function useLighting(chat: Chat, attempt: OpenAttempt): Lighting {
  const light = lightingOf(chat);
  useEffect(() => {
    let stage = attempt.get().attempt?.stage;
    const stop = attempt.watch(() => {
      const now = attempt.get().attempt?.stage;
      // The library can tell the stage a moment after the board is there.
      if (stage !== undefined && now !== stage) light.off();
      stage = now;
    });
    // Before the canvas hears of it, and whatever that does with it. The palette is no part of the drawing.
    const onPress = ({ target }: PointerEvent) => {
      if (target instanceof Element && target.closest(".workspace") && !target.closest(".palette")) light.off();
    };
    addEventListener("pointerdown", onPress, true);
    return () => {
      stop();
      removeEventListener("pointerdown", onPress, true);
      light.off();
    };
  }, [light, attempt]);
  return light;
}
