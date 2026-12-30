import { Suspense, lazy, useEffect, useState } from "react";
import { call } from "./api/tauri.ts";
import { BoardScreen } from "./board/BoardScreen.tsx";
import { claude } from "./claude/status.ts";
import { Home } from "./home/Home.tsx";
import { Settings } from "./settings/Settings.tsx";

// It draws with Excalidraw, which is large: Home does not wait for it.
const LessonScreen = lazy(() => import("./lesson/Lesson.tsx").then(({ LessonScreen: each }) => ({ default: each })));

type Screen = { name: "home" } | { name: "board"; id: string } | { name: "lesson"; id: string };

export function App() {
  const [screen, setScreen] = useState<Screen>({ name: "home" });
  // How Claude stands is asked once the first screen shows: that starts a program, and can take a while.
  useEffect(() => void claude.refresh(), []);
  const home = () => setScreen({ name: "home" });
  const open = (id: string) => setScreen({ name: "board", id });
  return (
    <>
      {screen.name === "home" && <Home onOpen={open} onLearn={(id) => setScreen({ name: "lesson", id })} />}
      {screen.name === "board" && <BoardScreen key={screen.id} id={screen.id} onHome={home} onOpen={open} />}
      {screen.name === "lesson" && (
        <Suspense fallback={null}>
          <LessonScreen key={screen.id} id={screen.id} back="Boards" onBack={home} onStart={() => call("start_challenge", { id: screen.id }).then((board) => open(board.id))} />
        </Suspense>
      )}
      {/* Over whichever screen shows. */}
      <Settings />
    </>
  );
}
