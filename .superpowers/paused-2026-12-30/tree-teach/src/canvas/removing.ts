// Erasing and cutting, and the question that BOB asks first when a group would take along what it holds.
import { loosened, removal, type Removal } from "../pieces/remove.ts";
import { exportToClipboard, hashElementsVersion, newElementWith, type Editor } from "./editor.ts";
import { NOTHING_SELECTED, chosen, type Elements } from "./elements.ts";
import { ownFiles } from "./scene.ts";

type With = {
  /** Something the learner did: one step for undo. */
  step(change: (all: Elements) => Elements, appState: object): void;
  /** Shows the question, or takes it away. */
  ask(about: Removal["ask"]): void;
  /** Whether the learner has selected everything, or drawn a box around it: then a group is not all that was meant, and nothing is asked. */
  asMany(): boolean;
};

/** The elements with these erased. Arrows are let go in the same step, or undo would bring a piece back and leave them hanging. */
export function erasing(gone: ReadonlySet<string>, all: Elements): Elements {
  const loose = new Map(loosened(gone, all).map(({ id, set }) => [id, set]));
  return all.map((e) => newElementWith(e, (gone.has(e.id) ? { isDeleted: true } : (loose.get(e.id) ?? {})) as never));
}

export function removingFor(editor: Editor, { step, ask, asMany }: With) {
  /** What the question is about, and the drawing for which it was asked. */
  let question: (Removal & { version: number }) | null = null;
  /** What was cut is on its way to the clipboard. */
  let isCopying = false;
  const close = () => {
    question = null;
    ask(null);
  };

  const remove = (ids: readonly string[]) => {
    const gone = new Set(ids);
    if (!editor.getSceneElements().some((e) => gone.has(e.id))) return;
    step((all) => erasing(gone, all), NOTHING_SELECTED);
  };
  /** Erases these, or asks when there is something to ask first. */
  const begin = (ids: ReadonlySet<string>, many: boolean) => {
    const found = removal(ids, editor.getSceneElements());
    if (!found.ask || many) return remove(found.all);
    question = { ...found, version: hashElementsVersion(editor.getSceneElementsIncludingDeleted()) };
    ask(found.ask);
  };

  return {
    /** Erases what is selected, or asks when there is something to ask first. */
    erase: () => begin(chosen(editor.getAppState()), asMany()),
    /**
     * Copies what is selected, and erases it, or asks, only once that has worked. Excalidraw's own cut erases also when the
     * copy has failed, and what was cut would be lost.
     */
    async cut() {
      if (isCopying) return;
      const [appState, live, many] = [editor.getAppState(), editor.getSceneElements(), asMany()];
      const ids = new Set(removal(chosen(appState), live).all);
      if (!ids.size) return;
      isCopying = true;
      try {
        const files = editor.getFiles();
        // Every BOB has the icons.
        const own = Object.fromEntries(ownFiles(Object.keys(files)).map((id) => [id, files[id]!]));
        await exportToClipboard({ elements: live.filter((e) => ids.has(e.id)), appState, files: own, type: "json" });
      } catch {
        editor.setToast({ message: "That could not be copied, so nothing was cut.", closable: true });
        return;
      } finally {
        isCopying = false;
      }
      begin(ids, many);
    },
    /** The drawing as it is now. When it has changed under the question, by an undo for one, the answer could take something else along. */
    reported(version: number) {
      if (question && question.version !== version) close();
    },
    answer(choice: "everything" | "group" | "cancel") {
      const asked = question;
      close();
      if (asked && choice !== "cancel") remove(choice === "group" ? asked.groupOnly : asked.all);
    },
  };
}
