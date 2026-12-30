// The icons of a stored board. Each was stored with the file that it showed when the board was saved, and a vendor's pack can
// have come or gone since then. The body decides, as in `tidy`, but here before anything shows and without any other rule.
import { bobOf, isNewer, listIn, newerOwner, type Body, type El } from "./bob.ts";
import { together } from "./nesting.ts";

/** The elements, each icon with the file that `iconOf` names for its body. One that has it already is the same object. */
export function withIcons<T extends El>(elements: readonly T[], iconOf: (body: Body) => string): T[] {
  const bodies = new Map<string, { at: El; bob: Body }[]>();
  for (const e of elements) {
    const bob = bobOf(e);
    if (bob?.role === "body" && !e.isDeleted && !isNewer(e)) listIn(bodies, bob.owner).push({ at: e, bob });
  }
  const newer = elements.filter((e) => !e.isDeleted && newerOwner(e) !== undefined);
  return elements.map((e) => {
    const bob = bobOf(e);
    if (bob?.role !== "icon" || e.isDeleted) return e;
    // A copy has the owner of its original until a rule gives it one of its own. So the body of its group comes first, as in
    // `share` of tidy.ts, and an icon in the group of what a newer BOB wrote for that owner is left alone.
    const its = bodies.get(bob.owner) ?? [];
    const isNewers = newer.some((each) => newerOwner(each) === bob.owner && each.groupIds[0] === e.groupIds[0]);
    const body = its.find(({ at }) => at.groupIds.length > 0 && together(at, e)) ?? (isNewers ? undefined : its[0]);
    if (!body) return e;
    const fileId = iconOf(body.bob);
    return fileId === e.fileId ? e : { ...e, fileId };
  });
}
