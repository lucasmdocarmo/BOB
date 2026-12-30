// A small lesson with everything that a lesson can have, for the tests and for the bench.
import type { Growth, Lesson, Sketch, Sum } from "../lesson/lesson.ts";

const start: Growth = { add: [
  { key: "rider", entry: "user", name: "Rider", x: 0, y: 0 },
  { key: "rent", entry: "service", name: "Rent a bike", x: 230, y: 0, details: ["take a bike", "bring it back"] },
  { key: "bikes", entry: "postgresql", name: "Bikes", x: 520, y: 0, details: ["bike, rider"], later: "one-bike" },
], join: [{ from: "rider", to: "rent", says: "take bike 7" }, { from: "rent", to: "bikes", says: "bike 7, rider Ana" }] };

const two = (first: string, second: string): Sketch => ({
  pieces: [
    { key: "ana", entry: "user", name: "Ana", x: 0, y: 0 },
    { key: "ben", entry: "user", name: "Ben", x: 0, y: 200 },
    { key: "rent", entry: "service", name: "Rent a bike", x: 230, y: 100 },
    { key: "bikes", entry: "postgresql", name: "Bikes", x: 540, y: 100 },
  ],
  joints: [{ from: "ana", to: "rent", says: first }, { from: "ben", to: "rent", says: second }, { from: "rent", to: "bikes", says: "bike 7" }],
});
const sum: Sum = { title: "Rides in a day", lines: [{ says: "Rides each second", work: "86400 / (24 * 60 * 60)", is: 1, unit: "rides" }, { says: "With a busy hour", work: "10 / 3", is: 3.33, unit: "rides" }], settles: "One database is enough." };

export const SAMPLE: Lesson = {
  v: 2,
  id: "bikes",
  title: "Bikes for a day",
  needs: [{ id: "one", says: "A bike has one rider" }, { id: "mail", says: "The rider gets a mail within a minute" }],
  chapters: [
    [{ is: "words", title: "What it must do", lines: ["A rider takes a bike and brings it back.", "Say this first."], answers: [1] }, { is: "needs" }],
    [{ is: "sum", sum }],
    [{ is: "words", title: "What there is", lines: ["A bike, a rider, and a ride, which joins the two."], answers: [1] }],
    [{ is: "calls", lines: [{ call: "POST /rides", says: "takes a bike" }] }, { is: "card", card: "where" }],
    [{ is: "flow", title: "One ride", path: [
      { from: "rider", to: "shop", says: "Ana asks for bike 7." },
      { from: "shop", to: "pay", says: "The shop asks for 5 euros." },
      { from: "pay", to: "shop", says: "The money is there." },
      { from: "shop", to: "rider", says: "\"The bike is yours.\"" },
    ], sketch: {
      pieces: [{ key: "rider", entry: "user", name: "Rider", x: 0, y: 0 }, { key: "shop", entry: "service", name: "Bike shop", x: 260, y: 0 }, { key: "pay", entry: "external-service", name: "Payment", x: 260, y: 200 }],
      joints: [{ from: "rider", to: "shop", says: "take bike 7" }, { from: "shop", to: "pay", says: "5 euros" }, { from: "pay", to: "shop", says: "paid" }, { from: "shop", to: "rider", says: "it is yours" }],
    } }, { is: "words", title: "What the ride tells us", lines: ["The rider waits from step 1 to step 4."], answers: [1] }],
    [
      { is: "step", step: { id: "first", title: "One service, one store", grows: start, isNew: "A service and its store.", why: "Somebody has to know who has which bike.", breaks: "Two riders can take one bike.",
        path: [{ from: "rider", to: "rent", says: "Ana asks for bike 7." }, { from: "rent", to: "bikes", says: "Her name goes beside it." }], meets: [], cards: ["where"] } },
      { is: "step", step: { id: "mail", title: "The mail comes later", isNew: "A queue and a worker.", why: "Nobody waits for a mail.", breaks: "The worker can stop.",
        grows: { add: [{ key: "line", entry: "queue", name: "Mails to send", x: 230, y: 220 }, { key: "mailer", entry: "worker", name: "Mailer", x: 520, y: 220 }], join: [{ from: "rent", to: "line", says: "ride began", later: true }, { from: "line", to: "mailer", says: "next mail" }] },
        path: [{ from: "rent", to: "line", says: "A line for each ride." }], meets: ["mail"], cards: [] } },
    ],
    [{ is: "words", title: "What breaks first", lines: ["The store."], answers: [1] }],
    [{ is: "hard", hard: {
      id: "one-bike", title: "One bike, one rider", story: ["Ana and Ben both see that bike 7 is free.", "Both take it."], yourTurn: "How would you make sure that only one gets it?", sum,
      ways: [
        { id: "look", name: "Look, then write", mark: "weak", sketch: { ...two("free?", "free?"), breaks: ["bikes"] }, how: "The service looks, and then it writes.", costs: "Ben can look before Ana is written.", rightWhen: "Only one person can change it." },
        { id: "once", name: "One write that says if it worked", mark: "strong", sketch: two("take it", "take it"), how: "The write holds only for a free bike.", costs: "The rule must fit into one write.", rightWhen: "One thing gets one owner." },
      ],
      presses: [{ button: "Stop the service", asks: "What still works?", sketch: { ...two("take it", "take it"), breaks: ["rent"] }, works: ["Bikes that are out stay out."], fails: ["Nobody can take a bike."] }],
      model: "two-at-once", theory: "What comes out depends on who is first: a race.", heard: { says: "It never happens.", right: "It happens each day." },
      remember: "Take it, and see if you got it.", again: ["Rooms in a hotel", "Names for a new account"], interview: "I chose one write because nobody gets in between.",
      step: { id: "one-write", title: "One write", grows: { settles: ["one-bike"] }, isNew: "The write itself asks.", why: "Nobody can get in between.", breaks: "A bike can stay taken.", path: [{ from: "rent", to: "bikes", says: "Only if it is free." }], meets: ["one"], cards: [] },
    } }],
    [{ is: "needs" }, { is: "levels", middle: ["Draws it."], senior: ["Closes the gap."], leading: ["Asks if it matters."] }, { is: "practice", sayings: ["Take it, and see."], sums: [{ asks: "How many rides in a week?", sum }] }],
  ],
  cards: [{
    id: "where", choice: 1, job: "Where do the bikes live?", decides: ["A bike has one rider"], switchWhen: "There are very many more.", interview: "I chose SQL because one write settles it.",
    options: [
      { type: "sql", fit: "fits", why: "One write settles it.", take: ["postgresql"], leave: { product: "SQLite", why: "One file for one machine." } },
      { type: "key-value", fit: "price", why: "Each question needs a key.", take: ["redis"] },
      { type: "Ask again and again", fit: "no", why: "It is a way and no type.", take: [], sketch: two("free?", "free?") },
    ],
    sources: [{ says: "A write can have a condition.", page: "https://example.com/update", read: "2026-12-28" }],
  }],
};
