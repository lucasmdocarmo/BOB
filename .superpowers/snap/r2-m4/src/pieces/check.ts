// Whether a board is whole, for the tests and the bench. It looks for itself and does not only ask `tidy`, which could be
// wrong about what it leaves alone.
import { bobOf, boxOf, isNewer, namedAfter, newerOwner, roleOf, type Bob, type Body, type El } from "./bob.ts";
import { isOpen } from "./family.ts";
import { together } from "./nesting.ts";
import { arranged, isDrawn, isSized, wordsOf } from "./piece.ts";
import { isOwn } from "./select.ts";
import { tidy, type Around } from "./tidy.ts";

type Role = Bob["role"];

/** What each part of a piece or a group must have beside it, exactly once. */
const NEEDS: Partial<Record<Role, readonly Role[]>> = {
  icon: ["body"],
  outline: ["body"],
  caption: ["body"],
  small: ["body"],
  kept: ["body"],
  group: ["tag", "title"],
  tag: ["group"],
  title: ["group"],
};

/** What shows of a piece hangs on its look, and on whether its name says already what it is. */
function needsOf(e: El): readonly Role[] {
  const role = roleOf(e);
  if (role !== "body") return (role && NEEDS[role]) ?? [];
  const bob = bobOf(e) as Body;
  return [isDrawn(bob) ? "outline" : "icon", ...wordsOf(bob).map((words) => words.role)];
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.01;

/** What is not whole on a board, in words with ids. Empty when all is well. */
export function wrongs(all: readonly El[], around: Around): string[] {
  const live = all.filter((e) => !e.isDeleted);
  const newer = live.filter((e) => newerOwner(e) !== undefined);
  const found: string[] = [];

  for (const e of live) {
    if (isNewer(e)) continue; // it is left as it is, whatever it has beside it
    const role = roleOf(e);
    for (const needed of needsOf(e)) {
      const beside = live.filter((other) => roleOf(other) === needed && together(other, e));
      // What is missing may be there and only a newer BOB can read it.
      const isHead = role === "body" || role === "group";
      const isNewers = newer.some((other) => (isHead ? other.groupIds[0] === e.groupIds[0] : newerOwner(other) === bobOf(e)?.owner));
      if (beside.length === 0 && isNewers) continue;
      if (beside.length !== 1) found.push(`${e.id} has ${beside.length || "no"} ${needed}`);
      if (isHead && (needed === "caption" || needed === "title") && beside[0] && !isSized(beside[0])) found.push(`${beside[0].id} has no size`);
    }
    if (role === "body") found.push(...misplaced(e, live.filter((other) => other !== e && together(other, e))));
    if (role === "body") for (const part of live) if (OF_PIECE.has(roleOf(part)) && together(part, e) && !needsOf(e).includes(roleOf(part)!)) found.push(`${part.id} belongs to the other look`);
  }

  found.push(...strangers(live));

  const { fixes, order } = tidy(all, around);
  for (const fix of fixes) found.push(`not tidy: ${JSON.stringify(fix)}`);
  if (order) found.push(`not in order: ${order.join(" ")} is right`);
  return found;
}

/** What carries the Excalidraw group of a piece, a group or a shape from the palette without being a part of it. */
function strangers(live: readonly El[]): string[] {
  const heads = live.filter((e) => !isNewer(e) && (roleOf(e) === "body" || roleOf(e) === "group"));
  const headIn = new Map(heads.map((head) => [head.groupIds[0], head]));

  const isPart = (e: El, id: string, at: number): boolean => {
    const head = headIn.get(id);
    if (head) return at === 0 && together(head, e);
    const name = namedAfter(id);
    if (name === undefined) return true; // made by the learner
    const shape = live.find((other) => e.type === "text" && other.id === e.containerId) ?? e;
    return roleOf(shape) === "shape" && bobOf(shape)?.owner === name;
  };
  // A part without a head is beside one that a newer BOB wrote, or said above to have none.
  const known = live.filter((e) => !isNewer(e) && (!isOwn(e) || heads.some((head) => together(head, e))));
  return known.flatMap((e) => e.groupIds.filter((id, at) => !isPart(e, id, at)).map((id) => `${e.id} is no part of ${id}`));
}

const OF_PIECE: ReadonlySet<Role | undefined> = new Set(["icon", "outline", "caption", "small", "kept"]);

/** The parts of a piece that lie elsewhere than its words, as large as they are, want them, and the body when it is not as large as they need. */
function misplaced(body: El, parts: readonly El[]): string[] {
  const bob = bobOf(body) as Body;
  const partOf = (role: Role) => parts.find((e) => roleOf(e) === role);
  const words = wordsOf(bob).map(({ role }) => [role, partOf(role)] as const);
  // Words that are not there, or that a newer BOB wrote, have no size to go by.
  if (words.some(([, part]) => !part)) return [];
  const outline = partOf("outline");
  const layout = arranged(bob, Object.fromEntries(words), !outline || isOpen(outline));
  const found = near(body.width, layout.body.width) && near(body.height, layout.body.height) && near(body.width % 2, 0) ? [] : [`${body.id} does not fit what shows`];
  const places = [[partOf(isDrawn(bob) ? "outline" : "icon"), layout.outline], [partOf("caption"), layout.name], [partOf("small"), layout.small], [partOf("kept"), layout.kept]] as const;
  for (const [part, place] of places) {
    if (!part || !place) continue;
    const box = boxOf(part);
    const isThere = near(box.x, body.x + place.x) && near(box.y, body.y + place.y) && near(box.width, place.width) && near(box.height, place.height);
    if (!isThere) found.push(`${part.id} is not in its place`);
  }
  return found;
}
