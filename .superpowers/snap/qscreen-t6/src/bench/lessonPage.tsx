// The sample lesson alone, at `bench.html?show=lesson`. Its place is kept, as in the app.
// `real=<id>` shows a lesson of BOB's in its place.
// `still=1` is a learner who wants no movement.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LessonOf } from "../lesson/Lesson.tsx";
import { LESSONS } from "../lesson/going.ts";
import { SAMPLE } from "./sampleLesson.ts";
import "../styles/base.css";
import "../styles/home.css";

export async function showLesson(query: URLSearchParams): Promise<void> {
  if (query.get("still") === "1") {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (asks) => (asks.includes("reduced-motion") ? Object.assign(new EventTarget(), { matches: true }) as unknown as MediaQueryList : real(asks));
  }
  const lesson = (await LESSONS[query.get("real") ?? ""]?.()) ?? SAMPLE;
  const root = document.getElementById("root");
  if (!root) return;
  createRoot(root).render(
    <StrictMode>
      <LessonOf lesson={lesson} back="Boards" onBack={() => {}} onStart={() => Promise.reject(new Error("The bench starts nothing."))} />
    </StrictMode>,
  );
}
