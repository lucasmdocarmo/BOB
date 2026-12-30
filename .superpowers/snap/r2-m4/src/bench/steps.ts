// The steps that the bench's Claude writes for "Teach Me", in the form that the library gives them. Between them they have all four
// kinds of pictures, and texts as long as Claude's may be.
import type { Design, Scene, Step, Teaching } from "../api/types.ts";
import { isWritten } from "../challenge/stages.ts";

const step = (title: string, what: string, more: Partial<Step> = {}): Step => ({ title, what, why: "", theory: "", if_not: "", show: [], scene: null, ...more });
const flow = (from: string, to: string, words: string): Scene => ({ is: "flow", from, to, words });

const SAID: readonly Step[] = [
  step("Two things matter here", "A post belongs to one author. A follow says who wants to see whose posts.", {
    why: "Every question about the feed is answered from these two.",
    theory: "An entity is a thing with an identity of its own.",
    if_not: "Without the follow as a thing of its own, each user would carry a list that grows without an end.",
    scene: { is: "things", things: [{ name: "Post", fields: ["id", "author_id", "text", "created_at"] }, { name: "User", fields: ["id", "name"] }, { name: "Follow", fields: ["follower_id", "followed_id"] }], link: { from: "Post", to: "User", words: "written by" } },
  }),
  step("The feed comes a page at a time", "The app asks for the newest posts, and gets a mark for the next page with them.", {
    why: "Nobody reads a thousand posts, so nobody has to wait for them.",
    if_not: "With page numbers a new post would push every other one along, and the reader would see some twice.",
    scene: { is: "call", from: "App", to: "Server", asks: "GET /feed?after=41", gets: "20 posts, next: 21" },
  }),
  step("A new post goes to a log first", "The server writes the post, and puts one line about it into a log.", { why: "The author has an answer at once.", scene: flow("Server", "Log", "post 42") }),
  step("The feeds are filled after that", "A worker reads the line and adds the post to the feed of each follower.", { theory: "Work that nobody waits for can be done later.", scene: flow("Log", "Worker", "post 42") }),
  step("How many posts come in", "We count from users to posts a second, one line after the other.", {
    why: "The number says whether one database is enough.",
    scene: { is: "lines", lines: ["10 million readers a day", "each writes 0.3 posts a day", "3,000,000 ÷ 86,400 = 35 a second", "at the busiest hour 5 times more: 175"] },
  }),
];

/** For a stage that is drawn each step shows parts of the design: the first arrow with its ends, one piece, and what else there is. */
export function stepsFor(stage: number, { pieces, links }: Design): Step[] {
  if (isWritten(stage)) return SAID.map((each) => structuredClone(each));
  const [first, second] = pieces;
  const way = links[0];
  const nameOf = (id?: string) => pieces.find((piece) => piece.id === id)?.label ?? "The first part";
  return [
    step(`${nameOf(way?.from)} asks ${nameOf(way?.to)}`, "The request goes along this arrow, and the first part waits for what comes back.", {
      why: "The reader needs the answer now, so this call cannot be put off.",
      theory: "A synchronous call: whoever asks is as slow as whoever answers.",
      if_not: "With a queue between them the reader would get no answer, only a promise.",
      show: way ? [way, ...pieces.filter(({ id }) => id === way.from || id === way.to)].map(({ element }) => element) : [],
    }),
    step(`What ${second?.label ?? "the store"} keeps`, "It has every link once, by its short name.", { why: "One place decides what is true.", show: second ? [second.element] : [] }),
    step("What is left for later", "Nothing on the board shows this yet: a copy of the store for when it fails."),
    step(`Back to ${first?.label ?? "the first part"}`, "It gives the answer to the reader, and forgets the request.", { theory: "A service without a state of its own can have a twin.", show: first ? [first.element] : [] }),
  ];
}

export const taughtNow = (stage: number, print: string | null, design: Design): Teaching => ({ stage, print, steps: stepsFor(stage, design), made_at: Math.floor(Date.now() / 1000) });
