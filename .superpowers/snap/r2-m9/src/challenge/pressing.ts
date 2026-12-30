import type { ChatMessage } from "../api/types.ts";
import type { Chat } from "../chat/asking.ts";
import { proposes, solutionIn, waitingIn } from "../chat/talk.ts";
import type { By } from "../chat/useAsking.ts";
import type { CardButton } from "../chat/picked.ts";
import { CHECKED, EXPLAIN, SPENT, STILL_ANSWERING, waitsWords } from "../chat/words.ts";
import type { OpenAttempt } from "./attempt.ts";
import { joinWords } from "./loose.ts";
import { asked, checked } from "./stages.ts";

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
  /** Claude's answer to the same question about the board as it is now, or null. */
  checkedIn: (question: string) => string | null;
  /** Claude's explanation of these changes for the drawing as it is now, or null. */
  explainedIn: (of: string) => string | null;
  /** Claude's answer when it was asked to solve this stage as it is now, or for `another` way, and nothing came of it, or null. */
  spentIn: (stage: number, another: boolean) => string | null;
  /** What the learner can press on the card of this open solution. */
  buttonOf: (message: ChatMessage) => CardButton;
  /** Whether anything of this solution can be done as the drawing is now. */
  fits: (message: ChatMessage) => boolean;
  /** Why Claude cannot be asked at this moment, or "". `ask` tells it. */
  whyNot: () => string;
  /** In the chat, above its box. */
  tell: (why: string) => void;
  /** Lights the parts of the board that this answer names. */
  light: (message: string) => void;
  /** Under the buttons. */
  say: (why: string) => void;
  /** Shows the chat, and in it the message with this id. */
  goTo: (message: string) => void;
  /** First the learner says what they would do. Nothing goes out by either. */
  askGuess: (stage: number) => void;
  askBeforeLesson: (stage: number) => void;
  /** `isSolving`: the learner wants this stage solved, and does not only read the lesson again. */
  teach: (stage: number, isSolving: boolean) => void;
  /** Goes through the stage step by step, in a window over the board. */
  teachMe: (stage: number) => void;
  /** Whether all that the lesson would put on the board for this stage is there. */
  hasLessons: (stage: number) => boolean;
  markSolved: (stage: number) => void;
  open: (stage: number) => void;
  finish: () => void;
  /** Shows how the question ended. */
  showResult: () => void;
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
    say(waitsWords(screen.buttonOf(said)));
    return true;
  };
  /** Goes to the answer that brought nothing for this stage as it is now, if there is one. Another try would bring the same. */
  const isSpent = (stage: number, another: boolean): boolean => {
    const answer = screen.spentIn(stage, another);
    if (!answer) return false;
    screen.goTo(answer);
    say(SPENT);
    return true;
  };
  /**
   * After a solution that the learner has discarded they want a different one, also when the next one brought nothing. But not after one
   * that no longer fits the drawing: they had to discard it, and there may be no other way.
   */
  const wantsAnother = (stage: number): boolean => {
    const newest = solutionIn(chat.get().messages.filter(proposes), stage);
    return newest?.state === "discarded" && screen.fits(newest);
  };
  const askSolution = (guess?: string) =>
    inStage((stage) => {
      const another = wantsAnother(stage);
      if (!isWaiting(stage) && !isSpent(stage, another)) askAbout("solve", guess, another ? "another" : undefined);
    })();
  const onSolve = inStage((stage) => {
    if (isWaiting(stage)) return;
    // The lesson's answer was put there before BOB kept that a stage is solved.
    if (canTeach && screen.hasLessons(stage)) {
      screen.markSolved(stage);
      return teach(stage, false);
    }
    if (canTeach) return screen.askBeforeLesson(stage);
    if (screen.isAnswering) return say(STILL_ANSWERING);
    // Before the learner is asked for a guess, which would lead nowhere.
    if (isSpent(stage, wantsAnother(stage))) return;
    if (screen.canAsk) screen.askGuess(stage);
  });
  return {
    askAbout,
    askSolution,
    /** Gives why nothing went out, or "". */
    check: (stage: number, text: string): string => {
      const question = checked(stage, text);
      const answer = screen.checkedIn(question);
      if (answer) screen.goTo(answer);
      else ask(question, { aim: "ask", isCheck: true });
      return answer ? CHECKED : "";
    },
    onSolve,
    /** Without a guess: the learner has the solution, or was judged already. */
    onTeach: inStage((stage) => {
      if (screen.canAsk) screen.teachMe(stage);
    }),
    /** After a review of the learner's own answer Claude needs no guess. A lesson opens as it does for a stage that nobody has judged. */
    onAnswer: () => (canTeach ? onSolve() : askSolution()),
    onAnother: inStage((stage) => {
      if (!isWaiting(stage) && !isSpent(stage, true)) askAbout("solve", undefined, "another");
    }),
    /** For the pieces that a solution left without an arrow. It goes on from that one, and is no other way. */
    onJoin: (names: readonly string[]) => ask(joinWords(names), { aim: "solve", isJoin: true }),
    /** Why Claude proposes this, what else was possible, and what it costs. It is asked once for the same changes on the same drawing. */
    onExplain: (message: ChatMessage) => {
      const of = `${message.id} ${message.state}`;
      const there = screen.explainedIn(of);
      if (there) {
        screen.goTo(there);
        return screen.light(there);
      }
      if (!screen.canAsk) return;
      if (chat.get().asking) return screen.tell(STILL_ANSWERING);
      const { stage } = message;
      // When nothing can be asked the learner stays where they are, and `ask` tells why.
      if (stage !== null && stage !== attempt.get().attempt?.stage && !screen.whyNot()) screen.open(stage);
      screen.ask(EXPLAIN, { aim: "ask", explains: of });
    },
    onSubmit: () => askAbout("review"),
    onNext: inStage((stage) => screen.open(stage + 1)),
    onFinish: () => screen.finish(),
    onResult: () => screen.showResult(),
  };
}
