// Whether data read from a file has the form that it should have. Every fault is told, each with its place.

/** Says a fault. After one that `isBroken` nothing can go by the value: it is not even of the right kind. */
export type Say = (fault: string, isBroken?: boolean) => void;
/** Looks at a value, and says what is wrong with it. */
export type Form = (value: unknown, place: string, say: Say) => void;

/** Words of so many characters at most, and at least one. */
export const text = (most: number): Form => (value, place, say) => {
  if (typeof value !== "string" || value.trim() === "") say(`${place}: there are no words here.`, typeof value !== "string");
  else if ([...value].length > most) say(`${place}: ${[...value].length} characters are too many, ${most} is the most.`);
};
export const number: Form = (value, place, say) => {
  if (typeof value !== "number" || !Number.isFinite(value)) say(`${place}: this is no number.`, true);
};
export const oneOf = (...values: readonly unknown[]): Form => (value, place, say) => {
  if (!values.includes(value)) say(`${place}: ${JSON.stringify(value)} is none of ${values.map((each) => JSON.stringify(each)).join(", ")}.`, true);
};
/** What a record in a list is called, which says more than its number. */
const nameOf = (value: unknown): string | undefined => {
  const { id, key } = (value ?? {}) as { id?: unknown; key?: unknown };
  return [id, key].find((each): each is string => typeof each === "string" && each !== "");
};
export const list = (of: Form, least = 0): Form => (value, place, say) => {
  if (!Array.isArray(value)) return say(`${place}: this is no list.`, true);
  if (value.length < least) say(`${place}: there must be ${least} at least.`);
  value.forEach((each: unknown, n) => of(each, `${place}[${nameOf(each) ?? n}]`, say));
};
/** A field that need not be there. */
export const maybe = (of: Form): Form => (value, place, say) => {
  if (value !== undefined) of(value, place, say);
};
export const record = (fields: Readonly<Record<string, Form>>): Form => (value, place, say) => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return say(`${place || "The lesson"}: this is no record.`, true);
  const own = value as Record<string, unknown>;
  const at = (name: string) => (place ? `${place}.${name}` : name);
  for (const [name, of] of Object.entries(fields)) of(own[name], at(name), say);
  for (const name of Object.keys(own)) if (!Object.hasOwn(fields, name)) say(`${at(name)}: there is no such field.`);
};
/** One of several records. The field `is` says which. */
export const kinds = (forms: Readonly<Record<string, Readonly<Record<string, Form>>>>): Form => (value, place, say) => {
  const is = (value as { is?: unknown } | null)?.is;
  if (typeof is !== "string" || !Object.hasOwn(forms, is)) return say(`${place}: ${JSON.stringify(is)} is no kind of part.`, true);
  record({ is: oneOf(is), ...forms[is] })(value, place, say);
};
