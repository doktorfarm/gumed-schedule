import type { Lesson } from "../domain";
import { conflict, conflicts, matches } from "../conflicts";
import {
  attending,
  courses,
  dayNames,
  days,
  groups,
  rooms,
  settings,
  type Course,
  type Item,
  type Plan,
  type Room,
} from "./data";
// Collisions come from conflicts.ts, the same rules that the app and the server
// use, and stop publishing. The requirements below only warn.
export type Issue = {
  key: string;
  hard: boolean;
  title: string;
  text: string;
  ids: number[];
  date: string;
};
export const open = 480;
export const close = 1200;
export const step = 15;
export const minutes = (v: string) => +v.slice(0, 2) * 60 + +v.slice(3);
export const clock = (n: number) =>
  [Math.floor(n / 60), n % 60].map((x) => String(x).padStart(2, "0")).join(":");
export const dayName = (date: string) => dayNames[days.indexOf(date)] || "";
export const length = (e: Lesson) => minutes(e.end) - minutes(e.start);
export const placed = (e: Lesson) => !!e.date;
export const at = (e: Item, date: string, start: number, place = e.place) => ({
  ...e,
  date,
  place,
  start: clock(start),
  end: clock(start + length(e)),
});
export const people = (plan: Plan, group: string) =>
  groups.filter((g) => matches(g, group)).length * plan.settings.group;
const roomOf = (plan: Plan, e: Lesson) =>
  plan.rooms.find((r) => r.place === e.place);
const courseOf = (plan: Plan, e: Item) =>
  plan.courses.find((c) => c.id === e.course)!;
export const suits = (plan: Plan, e: Item, r: Room) =>
  r.kind === courseOf(plan, e).kind && r.seats >= people(plan, e.group);
const name = (e: Lesson) => `${e.name} (${e.group})`;

/** How many classes a week one group needs to get its hours. */
export const needed = (plan: Plan, c: Course) =>
  Math.ceil(
    (c.hours * plan.settings.unit) / (c.length * plan.settings.weeks) - 1e-9,
  );
/** Adds the missing classes; only those that wait for a place are removed. */
export function fit(plan: Plan): Plan {
  let next = Math.max(0, ...plan.items.map((e) => e.id)) + 1;
  const items = [...plan.items];
  for (const c of plan.courses)
    attending(c).forEach((group, i) => {
      const mine = items.filter((e) => e.course === c.id && e.group === group),
        want = needed(plan, c);
      for (let n = mine.length; n < want; n++)
        items.push({
          id: next++,
          course: c.id,
          name: c.name,
          type: c.type,
          group,
          teacher: c.teachers[i % c.teachers.length],
          date: "",
          start: "08:00",
          end: clock(open + c.length),
          place: "",
          async: false,
        });
      for (const e of mine
        .filter((e) => !placed(e))
        .slice(0, Math.max(0, mine.length - want)))
        items.splice(items.indexOf(e), 1);
    });
  return { ...plan, items };
}

export function check(plan: Plan): Issue[] {
  const items = plan.items.filter(placed),
    { meal, mealFrom, mealTo, travel } = plan.settings,
    found: Issue[] = [];
  for (const { a, b, place, teacher, groups: shared } of conflicts(items)) {
    const both = `${name(a)} i ${name(b)}`,
      add = (kind: string, title: string) =>
        found.push({
          key: [kind, a.id, b.id].join(),
          hard: true,
          title,
          text: both,
          ids: [a.id, b.id],
          date: a.date,
        });
    if (place) add("room", `Sala ${roomOf(plan, a)?.number} zajęta dwa razy`);
    if (teacher) add("teacher", `${a.teacher} ma dwoje zajęć naraz`);
    if (shared.length) add("group", `Grupa ${shared[0]} ma dwoje zajęć naraz`);
  }
  for (const e of items) {
    const r = roomOf(plan, e),
      c = courseOf(plan, e);
    if (!r) continue;
    const warn = (kind: string, title: string, text: string) =>
      found.push({
        key: [kind, e.id].join(),
        hard: false,
        title,
        text,
        ids: [e.id],
        date: e.date,
      });
    if (r.seats < people(plan, e.group))
      warn(
        "seats",
        `Sala ${r.number} jest za mała`,
        `${name(e)}: ${people(plan, e.group)} osób, ${r.seats} miejsc`,
      );
    if (r.kind !== c.kind)
      warn(
        "kind",
        `Sala ${r.number} jest innego rodzaju`,
        `${name(e)}: potrzebna ${c.kind}, a ta jest ${r.kind}`,
      );
  }
  const inOrder = (list: Item[]) =>
    [...list].sort((a, b) => a.start.localeCompare(b.start));
  const seen = new Set<string>();
  const hurry = (who: string, list: Item[]) =>
    inOrder(list).forEach((b, i, all) => {
      const a = all[i - 1],
        key = a && ["travel", a.id, b.id].join();
      if (!a || seen.has(key)) return;
      const gap = minutes(b.start) - minutes(a.end);
      if (
        gap < 0 ||
        gap >= travel ||
        roomOf(plan, a)?.building === roomOf(plan, b)?.building
      )
        return;
      seen.add(key);
      found.push({
        key,
        hard: false,
        title: "Za mało czasu na dojazd",
        text: `${who}: ${a.place}, potem ${b.place}, przerwa ${gap} min`,
        ids: [a.id, b.id],
        date: a.date,
      });
    });
  for (const date of days) {
    const today = items.filter((e) => e.date === date);
    for (const g of groups) {
      const mine = inOrder(today.filter((e) => matches(e.group, g)));
      hurry("Grupa " + g, mine);
      let free = minutes(mealFrom),
        best = 0;
      for (const e of mine) {
        best = Math.max(
          best,
          Math.min(minutes(e.start), minutes(mealTo)) - free,
        );
        free = Math.max(free, minutes(e.end));
      }
      best = Math.max(best, minutes(mealTo) - free);
      if (mine.length && best < meal)
        found.push({
          key: ["meal", date, g].join(),
          hard: false,
          title: "Brak przerwy na posiłek",
          text: `Grupa ${g} między ${mealFrom} a ${mealTo}`,
          ids: mine
            .filter((e) => e.end > mealFrom && e.start < mealTo)
            .map((e) => e.id),
          date,
        });
    }
    for (const who of new Set(today.map((e) => e.teacher)))
      hurry(
        who,
        today.filter((e) => e.teacher === who),
      );
  }
  for (const c of plan.courses)
    for (const g of attending(c)) {
      const mine = plan.items.filter((e) => e.course === c.id && e.group === g);
      if (mine.length > needed(plan, c))
        found.push({
          key: ["hours", c.id, g].join(),
          hard: false,
          title: "Więcej zajęć, niż trzeba",
          text: `${c.name}, ${c.form} (${g}): ${mine.length} w tygodniu, wystarczy ${needed(plan, c)}`,
          ids: mine.map((e) => e.id),
          date: mine[0].date,
        });
    }
  return found.sort(
    (a, b) => +b.hard - +a.hard || a.date.localeCompare(b.date),
  );
}
/** What stands in the way of this class here; nothing when the place is free. */
export const against = (plan: Plan, e: Item) =>
  plan.items.flatMap((x) => (placed(x) ? (conflict(e, x) ?? []) : []));
export function why(plan: Plan, e: Item) {
  const x = against(plan, e)[0];
  if (!x) return "";
  return (
    (x.groups.length
      ? `Grupa ${x.groups[0]} ma wtedy`
      : x.teacher
        ? `${e.teacher} ma wtedy`
        : `Sala ${roomOf(plan, e)?.number} jest zajęta:`) + ` ${name(x.b)}`
  );
}
/** The smallest suitable room that is free then, or the smallest suitable one. */
export function roomFor(plan: Plan, e: Item) {
  const good = plan.rooms
    .filter((r) => suits(plan, e, r))
    .sort((a, b) => a.seats - b.seats);
  return (
    good.find(
      (r) => !against(plan, { ...e, place: r.place }).some((x) => x.place),
    ) ||
    good[0] ||
    plan.rooms.find((r) => r.kind === courseOf(plan, e).kind) ||
    plan.rooms[0]
  ).place;
}
/** The class put at this time, with a room when it has none yet. */
export function put(
  plan: Plan,
  e: Item,
  date: string,
  start: number,
  place = e.place,
) {
  const there = at(e, date, start, place);
  return place ? there : { ...there, place: roomFor(plan, there) };
}
export const change = (plan: Plan, e: Item): Plan => ({
  ...plan,
  items: plan.items.map((x) => (x.id === e.id ? e : x)),
});
/** One time a day at which the class breaks no rule and no requirement. */
export function suggest(plan: Plan, e: Item) {
  const free: Item[] = [],
    rest = { ...plan, items: plan.items.filter((x) => x.id !== e.id) },
    before = new Set(check(rest).map((x) => x.key));
  for (const date of days)
    for (let n = open; n + length(e) <= close; n += step) {
      const there = put(plan, { ...e, place: "" }, date, n);
      if (e.date === there.date && e.start === there.start) continue;
      if (against(plan, there).length) continue;
      if (
        check({ ...rest, items: [...rest.items, there] }).some(
          (x) => !before.has(x.key) && !x.key.startsWith("hours"),
        )
      )
        continue;
      free.push(there);
      break;
    }
  return free;
}
/** The example opens in the middle of the work: some classes wait, some collide. */
export function example(): Plan {
  const starts = [495, 600, 705, 825, 930];
  let plan = fit({ items: [], courses, rooms, settings });
  plan.items.forEach((e, i) => {
    if (i % 5 === 3) return;
    const known = check(plan).length;
    for (let n = 0; n < days.length * starts.length; n++) {
      const there = put(
        plan,
        e,
        days[(i * 2 + n) % days.length],
        starts[(i + Math.floor(n / days.length)) % starts.length],
      );
      const next = change(plan, there);
      if (check(next).length > known) continue;
      plan = next;
      return;
    }
  });
  const of = (course: number, n = 0) =>
    plan.items.filter((e) => e.course === course && placed(e))[n];
  const collide = (moved: Item, still: Item, place = moved.place) =>
    (plan = change(plan, at(moved, still.date, minutes(still.start), place)));
  // The same room, then the same lecturer.
  collide(of(9), of(2), of(2).place);
  collide(of(13), of(12, 1));
  return plan;
}
