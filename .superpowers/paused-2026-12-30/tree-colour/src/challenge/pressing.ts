import type { Chat } from "../chat/asking.ts";
import { solutionIn, waitingIn } from "../chat/talk.ts";
import type { By } from "../chat/useAsking.ts";
import { STILL_ANSWERING, WAITS } from "../chat/words.ts";
import type { OpenAttempt } from "./attempt.ts";
import { asked, checked, taughtBy } from "./stages.ts";

/** What the screen of the board does for a press. */
type Screen = {
  attempt: Pick<OpenAttempt, "get">;
  chat: Pick<Chat, "get">;
  /** The question has a lesson, which knows the solutions and needs no Claude. */
  canTeach: boolean;
  isAnswering: boolean;
  /** False while the board is being left. */
  canAsk: boolean;
  ask: (question: string, by: By) => void;
  /** Under the buttons. */
  say: (why: string) => void;
  /** Shows the chat, and in it the message with this id. */
  goTo: (message: string) => void;
  /** First the learner says what they would do. Nothing goes out by either. */
  askGuess: (stage: number) => void;
  askBeforeLesson: (stage: number) => void;
  /** `isSolving`: the learner wants this stage solved, and does not only read the lesson again. */
  teach: (stage: number, isSolving: boolean) => void;
  /** Whether all that the lesson would put on the board for this stage is there. */
  hasLessons: (stage: number) => boolean;
  markSolved: (stage: number) => void;
  open: (stage: number) => void;
  finish: () => void;
};

/** What the buttons of the open stage do, and the ways on in the chat. Nothing of it asks Claude twice for the same thing. */
export function pressing(screen: Screen) {
  const { attempt, chat, canTeach, say, teach } = screen;
  /** For the stage that is open at the press. */
  const inStage = (then: (stage: number) => void) => () => {
    const stage = attempt.get().attempt?.stage;
    if (stage !== undefined) then(stage);
  };
  const ask = (question: string, by: By) => {
    if (screen.canAsk) screen.ask(question, by);
  };
  /** Asks Claude for something about the open stage. The chat has the answer, or the reason why there is none. */
  const askAbout = (aim: "review" | "compare" | "solve", guess?: string, another?: "another") =>
    inStage((stage) => ask(asked(aim, stage, guess, another), { aim, another: another !== undefined }))();
  /** Goes to the solution that waits in the chat for a yes or a no, if there is one: nothing is asked again then. */
  const isWaiting = (stage: number): boolean => {
    const said = waitingIn(chat.get().messages, stage);
    if (!said) return false;
    screen.goTo(said.id);
    say(WAITS);
    return true;
  };
  /** Asks for the solution. After one that the learner has discarded they want a different one. */
  const askSolution = (guess?: string) =>
    inStage((stage) => {
      if (!isWaiting(stage)) askAbout("solve", guess, solutionIn(chat.get().messages, stage)?.state === "discarded" ? "another" : undefined);
    })();
  return {
    askAbout,
    askSolution,
    check: (stage: number, text: string) => ask(checked(stage, text), { aim: "ask" }),
    onSolve: inStage((stage) => {
      if (isWaiting(stage)) return;
      // The lesson's answer was put there before BOB kept that a stage is solved.
      if (canTeach && screen.hasLessons(stage)) {
        screen.markSolved(stage);
        return teach(stage, false);
      }
      if (canTeach) return screen.askBeforeLesson(stage);
      if (screen.isAnswering) return say(STILL_ANSWERING);
      if (screen.canAsk) screen.askGuess(stage);
    }),
    /** Without a guess: the learner has the solution, or was judged already. */
    onTeach: inStage((stage) => (canTeach ? teach(stage, false) : ask(taughtBy(stage), { aim: "ask" }))),
    /** From a review of the learner's own answer, so there is no guess to ask for. */
    onAnswer: inStage((stage) => {
      if (!canTeach) return askSolution();
      if (!isWaiting(stage)) teach(stage, true);
    }),
    onSubmit: () => askAbout("review"),
    onNext: inStage((stage) => screen.open(stage + 1)),
    onFinish: () => screen.finish(),
    onResult: () => say("Question finished"),
  };
}
