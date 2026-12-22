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
/** Rooms in which the same changes would have no conflict. */
export const freePlaces = (
  changes: Change[],
  plan: Lesson[],
  places: string[],
) =>
  places.filter(
    (place) =>
      !conflictsOf(
        changes.map((x) => ({ ...x, after: { ...x.after, place } })),
        plan,
      ).length,
  );
const minutes = (time: string) => +time.slice(0, 2) * 60 + +time.slice(3);
const clock = (n: number) =>
  [Math.floor(n / 60), n % 60].map((x) => String(x).padStart(2, "0")).join(":");
const shift = (date: string, days: number) => {
  const d = new Date(date + "T00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d;
};
/**
 * Up to three times without a conflict in the same room, 8:00 to 20:00, closest
 * to the wanted one. When the day is full, the next working day that has any.
 * A series moves as a whole.
 */
export function freeTimes(changes: Change[], plan: Lesson[], now: string) {
  const { date, start, end } = changes[0].after,
    wanted = minutes(start),
    length = minutes(end) - wanted;
  for (let days = 0; days <= 14; days++) {
    const to = shift(date, days);
    if (days && to.getUTCDay() % 6 === 0) continue;
    const day = to.toISOString().slice(0, 10),
      starts: number[] = [];
    for (let n = 480; n + length <= 1200; n += 15) starts.push(n);
    starts.sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted));
    const free: number[] = [];
    for (const n of starts) {
      if (day + "T" + clock(n) <= now) continue;
      // An hour apart, so the three are real alternatives.
      if (free.some((x) => Math.abs(x - n) < 60)) continue;
      const moved = changes.map((x) => ({
        ...x,
        after: {
          ...x.after,
          date: shift(x.after.date, days).toISOString().slice(0, 10),
          start: clock(n),
          end: clock(n + length),
        },
      }));
      if (!conflictsOf(moved, plan).length) free.push(n);
      if (free.length === 3) break;
    }
    if (free.length)
      return free
        .sort((a, b) => a - b)
        .map((n) => ({ date: day, start: clock(n), end: clock(n + length) }));
  }
  return [];
}
