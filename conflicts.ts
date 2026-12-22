import type { Change, Job, Lesson } from "./domain";
// Conflicts follow fixed rules, so the same plan always gives the same answer.
// Every path to the plan (form, assistant, copied week, publishing) uses them.

/** Two groups share students when one is a part of the other. */
export const matches = (a: string, b: string) =>
  a === b || a.startsWith(b + "/") || b.startsWith(a + "/");
export const assigned = (e: Lesson) => [e.group, ...(e.extra || [])];
export type Conflict = {
  a: Lesson;
  b: Lesson;
  place: boolean;
  teacher: boolean;
  /** Groups of the first class that also have the second one. */
  groups: string[];
};
export function conflict(a: Lesson, b: Lesson): Conflict | null {
  if (
    a.id === b.id ||
    a.cancelled ||
    b.cancelled ||
    a.async ||
    b.async ||
    a.date !== b.date ||
    a.end <= b.start ||
    b.end <= a.start
  )
    return null;
  // Students choose electives themselves and are warned when they join one.
  const elective = a.type === "Elective" || b.type === "Elective";
  const found = {
    a,
    b,
    place: a.place === b.place,
    teacher: a.teacher === b.teacher,
    groups: elective
      ? []
      : assigned(a).filter((x) => assigned(b).some((y) => matches(x, y))),
  };
  return found.place || found.teacher || found.groups.length ? found : null;
}
/** All conflicts within one plan. */
export const conflicts = (items: Lesson[]) =>
  items.flatMap((a, i) =>
    items.slice(i + 1).flatMap((b) => conflict(a, b) ?? []),
  );
/** Conflicts that the changes would have with the plan and with each other. */
export function conflictsOf(changes: Change[], plan: Lesson[]) {
  const after = changes.map((x) => x.after),
    ids = new Set(after.map((x) => x.id)),
    rest = plan.filter((e) => !ids.has(e.id));
  return [
    ...conflicts(after),
    ...after.flatMap((a) => rest.flatMap((b) => conflict(a, b) ?? [])),
  ];
}
/** Conflicts with classes that other requests propose but nobody published. */
export function conflictsWaiting(
  changes: Change[],
  plan: Lesson[],
  others: Job[],
) {
  const known = new Set(conflictsOf(changes, plan).map((x) => x.b.id));
  return others
    .flatMap((j) => j.items)
    .filter((x) => !known.has(x.after.id))
    .flatMap(({ after: b }) =>
      changes.flatMap(({ after: a }) => conflict(a, b) ?? []),
    );
}
