import type { Change, Course, Lesson, Needs } from "./domain";
import { assigned, conflict, conflicts, matches } from "./conflicts";
// Arranging the whole timetable. Conflicts come from conflicts.ts and stop a
// draft; the requirements below only warn, and the server does not check them.
export type Issue = {
  key: string;
  hard: boolean;
  /** A key of the texts in the app. */
  title: string;
  text: string;
  ids: number[];
  date: string;
};
/** What the rules have to know besides the classes. */
export type World = {
  needs: Needs;
  places: string[];
  /** Groups that are not divided any further. */
  leaves: string[];
  /** Minutes on foot between two places, when they are known. */
  walk: (from: string, to: string) => number | undefined;
  /** Names as they are shown. */
  tn: (name: string) => string;
};
export const step = 15;
/** "HH:MM" in minutes. The solver asks for this very often, so no strings. */
export const minutes = (v: string) =>
  (v.charCodeAt(0) * 10 + v.charCodeAt(1) - 528) * 60 +
  v.charCodeAt(3) * 10 +
  v.charCodeAt(4) -
  528;
export const clock = (n: number) =>
  [Math.floor(n / 60), n % 60].map((x) => String(x).padStart(2, "0")).join(":");
export const length = (e: Lesson) => minutes(e.end) - minutes(e.start);
/** A course as a class that has no place yet. */
export const lesson = (e: Course): Lesson => ({
  id: -e.id,
  name: e.name,
  type: e.type,
  group: e.group,
  teacher: e.teacher,
  date: "",
  start: "08:00",
  end: clock(480 + e.length),
  place: "",
  async: false,
  series: null,
  done: false,
});
export const noNeeds = (): Needs => ({
  unit: 45,
  meal: null,
  courses: [],
  groups: {},
  seats: {},
});
/** Made-up requirements for the demo roles, like the rest of their data. */
export const demoNeeds = (): Needs => ({
  unit: 45,
  meal: 30,
  groups: { "M2/A/1": 24, "M2/A/2": 24, "M2/B": 26 },
  seats: {
    "Collegium A": { seats: 120 },
    "Biomedical Center": { seats: 30, type: "Laboratory" },
    "Hospital A": { seats: 26 },
    "Hospital B": { seats: 26 },
    Library: { seats: 60 },
  },
  courses: [
    ["Biochemistry", "Laboratory", "M2/A/1", "Dr. Julia Lis", 90, 8],
    ["Biochemistry", "Laboratory", "M2/A/2", "Dr. Julia Lis", 90, 8],
    ["Histology", "Laboratory", "M2/B", "Dr. Marek Nowak", 90, 6],
    ["Medical Ethics", "Seminar", "M2/A", "Prof. Adam Kowal", 90, 4],
    ["Medical Physiology", "Lecture", "M2", "Prof. Adam Kowal", 90, 6],
  ].map(([name, type, group, teacher, length, hours], i) => ({
    id: i + 1,
    name: String(name),
    type: String(type),
    group: String(group),
    teacher: String(teacher),
    length: Number(length),
    hours: Number(hours),
  })),
});

/** The timetable with the changes that nobody saved yet. */
export function changed(plan: Lesson[], work: Change[]) {
  const ids = new Set(work.map((x) => x.after.id));
  return [...plan.filter((e) => !ids.has(e.id)), ...work.map((x) => x.after)];
}
const same = (a: Lesson, b: Lesson) =>
  (["date", "start", "end", "place", "cancelled"] as const).every(
    (k) => (a[k] || "") === (b[k] || ""),
  );
/** Adds classes to the changes; one that is back where it was is no change. */
export function record(work: Change[], plan: Lesson[], lessons: Lesson[]) {
  const ids = new Set(lessons.map((e) => e.id));
  return [
    ...work.filter((x) => !ids.has(x.after.id)),
    ...lessons.flatMap((after) => {
      const before = plan.find((e) => e.id === after.id) || null;
      if (before ? same(before, after) : after.cancelled) return [];
      return [{ before, after, reason: "Timetable arranged" }];
    }),
  ];
}
/** Without the changes whose class somebody else has changed meanwhile. */
export const current = (work: Change[], plan: Lesson[]) =>
  work.filter(
    (x) =>
      JSON.stringify(plan.find((e) => e.id === x.after.id) || null) ===
      JSON.stringify(x.before),
  );

/** The undivided groups that have this class. */
export const leavesOf = (w: World, e: Lesson) =>
  w.leaves.filter((g) => assigned(e).some((x) => matches(x, g)));
export const people = (w: World, e: Lesson) => {
  const all = leavesOf(w, e);
  // One unknown group makes the whole number unknown.
  return all.every((g) => w.needs.groups[g]) ? atLeast(w, e) : 0;
};
/** Enough to say that a room is too small, even when some groups are unknown. */
export const atLeast = (w: World, e: Lesson) =>
  leavesOf(w, e).reduce((n, g) => n + (w.needs.groups[g] || 0), 0);
export function suits(w: World, e: Lesson, place: string) {
  const { seats, type } = w.needs.seats[place] || {};
  return (!seats || seats >= atLeast(w, e)) && (!type || type === e.type);
}
/** How many classes a course still needs, out of how many. */
export function left(w: World, c: Course, semester: Lesson[]) {
  const all = Math.ceil((c.hours * w.needs.unit) / c.length - 1e-9),
    done = semester.filter(
      (e) =>
        e.name === c.name &&
        e.type === c.type &&
        e.group === c.group &&
        !e.cancelled,
    ).length;
  return { all, done, left: Math.max(0, all - done) };
}
export const mealFrom = "11:00",
  mealTo = "15:00";
const timed = (e: Lesson) => !e.async && !e.cancelled;

/** Conflicts and unmet requirements on one day. */
export function checkDay(w: World, date: string, plan: Lesson[]): Issue[] {
  const items = plan
      .filter((e) => e.date === date && timed(e))
      .sort((a, b) => a.start.localeCompare(b.start)),
    found: Issue[] = [],
    name = (e: Lesson) => `${w.tn(e.name)} (${e.group})`;
  const add = (
    kind: string,
    title: string,
    text: string,
    list: Lesson[],
    who = "",
  ) =>
    found.push({
      key: [kind, date, who, ...list.map((e) => e.id)].join(),
      hard: ["room", "teacher", "group"].includes(kind),
      title,
      text,
      ids: list.map((e) => e.id),
      date,
    });
  for (const { a, b, place, teacher, groups } of conflicts(items)) {
    const both = `${name(a)}, ${name(b)}`;
    if (place)
      add("room", "Room taken twice", w.tn(a.place) + ": " + both, [a, b]);
    if (teacher)
      add("teacher", "Lecturer booked twice", w.tn(a.teacher) + ": " + both, [
        a,
        b,
      ]);
    if (groups.length)
      add("group", "Group booked twice", groups[0] + ": " + both, [a, b]);
  }
  for (const e of items) {
    const { seats, type } = w.needs.seats[e.place] || {},
      n = atLeast(w, e);
    if (seats && n > seats)
      add(
        "seats",
        "Room too small",
        `${w.tn(e.place)}: ${name(e)}, ${n} > ${seats}`,
        [e],
      );
    if (type && type !== e.type)
      add("type", "Room of another type", `${w.tn(e.place)}: ${name(e)}`, [e]);
  }
  const seen = new Set<string>();
  const hurry = (who: string, list: Lesson[]) =>
    list.forEach((b, i) => {
      const a = list[i - 1],
        pair = a && a.id + "," + b.id;
      if (!a || seen.has(pair)) return;
      const gap = minutes(b.start) - minutes(a.end),
        way = a.place === b.place ? 0 : w.walk(a.place, b.place);
      if (!way || gap < 0 || gap >= way) return;
      seen.add(pair);
      add(
        "walk",
        "Too little time to walk",
        `${who}: ${w.tn(a.place)} – ${w.tn(b.place)}, ${gap} < ${way} min`,
        [a, b],
      );
    });
  for (const g of w.leaves) {
    // Electives are chosen one by one, so they say nothing about a whole group.
    const mine = items.filter(
      (e) => e.type !== "Elective" && assigned(e).some((x) => matches(x, g)),
    );
    hurry(g, mine);
    if (!w.needs.meal || !mine.length) continue;
    let free = minutes(mealFrom),
      best = 0;
    for (const e of mine) {
      best = Math.max(best, Math.min(minutes(e.start), minutes(mealTo)) - free);
      free = Math.max(free, minutes(e.end));
    }
    if (Math.max(best, minutes(mealTo) - free) < w.needs.meal)
      add(
        "meal",
        "No meal break",
        `${g}, ${mealFrom}–${mealTo}`,
        mine.filter((e) => e.end > mealFrom && e.start < mealTo),
        g,
      );
  }
  for (const who of new Set(items.map((e) => e.teacher)))
    hurry(
      w.tn(who),
      items.filter((e) => e.teacher === who),
    );
  return found;
}
export const check = (w: World, dates: string[], plan: Lesson[]) =>
  dates
    .flatMap((d) => checkDay(w, d, plan))
    .sort((a, b) => +b.hard - +a.hard || a.date.localeCompare(b.date));

export const against = (plan: Lesson[], e: Lesson) =>
  plan.flatMap((x) => conflict(e, x) ?? []);
/** A class that is over stays where it was. */
export const fixed = (e: Lesson, now: string) =>
  !!e.date && (!!e.done || e.date + "T" + e.end <= now);
/** The times of one day, in minutes, at which the class would collide. */
export function taken(
  plan: Lesson[],
  e: Lesson,
  date: string,
  from: number,
  until: number,
  now: string,
) {
  const found: { start: number; end: number }[] = [],
    there = plan.filter((x) => x.date === date);
  for (let n = from; n < until; n += step) {
    const at = {
      ...e,
      date,
      place: e.place || "?",
      start: clock(n),
      end: clock(n + step),
    };
    if (date + "T" + at.start > now && !against(there, at).length) continue;
    const last = found[found.length - 1];
    if (last?.end === n) last.end += step;
    else found.push({ start: n, end: n + step });
  }
  return found;
}
/** Later classes of the series as they stand now, with the unsaved changes. */
export const later = (
  plan: Lesson[],
  work: Change[],
  e: Lesson,
  following: Lesson[],
  now: string,
) => {
  const all = changed(plan, work);
  return following
    .map((a) => all.find((b) => b.id === a.id) || a)
    .concat(
      // Classes added here are not in the published timetable yet.
      work
        .filter(
          (x) =>
            !x.before &&
            e.series &&
            x.after.series === e.series &&
            x.after.id !== e.id &&
            x.after.date > e.date,
        )
        .map((x) => x.after),
    )
    .filter((a) => !a.cancelled && !fixed(a, now));
};
export const shift = (date: string, days: number) => {
  const d = new Date(date + "T00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
/** The changes after a class went from one place to another, with the rest. */
export function move(
  plan: Lesson[],
  work: Change[],
  e: Lesson,
  there: Lesson,
  rest: Lesson[],
) {
  const days = Math.round(
    (Date.parse(there.date) - Date.parse(e.date)) / 86400000,
  );
  return record(work, plan, [
    there,
    ...rest.map((a) => ({
      ...a,
      date: shift(a.date, days),
      start: there.start,
      end: there.end,
      place: there.place,
    })),
  ]);
}
/** The changes after a course got its place, also in the following weeks as
    long as it needs classes and the semester lasts. */
export function plant(
  w: World,
  plan: Lesson[],
  work: Change[],
  c: Course,
  there: Lesson,
  weekly: boolean,
  semester: (date: string) => string,
) {
  const all = changed(plan, work),
    now = semester(there.date),
    first = Math.max(Date.now(), ...all.map((e) => e.id + 1)),
    term = all.filter((e) => semester(e.date) === now),
    many = weekly ? Math.max(1, left(w, c, term).left) : 1,
    added: Lesson[] = [];
  for (let i = 0; i < many; i++) {
    const date = shift(there.date, 7 * i);
    if (semester(date) !== now) break;
    added.push({
      ...there,
      id: first + i,
      date,
      series: many > 1 ? first : null,
    });
  }
  return { first, work: record(work, plan, added) };
}
/** The first suitable room that is free then, or the best there is. */
export function roomFor(w: World, plan: Lesson[], e: Lesson) {
  const seats = (p: string) => w.needs.seats[p]?.seats || 9999,
    good = w.places
      .filter((p) => suits(w, e, p))
      .sort((a, b) => seats(a) - seats(b));
  return (
    good.find(
      (place) => !against(plan, { ...e, place }).some((x) => x.place),
    ) ||
    good[0] ||
    w.places[0]
  );
}
/** The class put at this time, with a room when it has none yet. */
export function put(
  w: World,
  plan: Lesson[],
  e: Lesson,
  date: string,
  start: number,
  place = e.place,
): Lesson {
  const there = {
    ...e,
    date,
    place,
    start: clock(start),
    end: clock(start + length(e)),
  };
  return place ? there : { ...there, place: roomFor(w, plan, there) };
}
/** One time a day at which the class breaks no rule and no requirement. */
export function suggest(
  w: World,
  plan: Lesson[],
  e: Lesson,
  dates: string[],
  now: string,
) {
  const free: Lesson[] = [];
  for (const date of dates) {
    const rest = plan.filter((x) => x.id !== e.id && x.date === date),
      before = new Set(checkDay(w, date, rest).map((x) => x.key));
    for (let n = 480; n + length(e) <= 1200; n += step) {
      if (date + "T" + clock(n) <= now) continue;
      const there = put(w, rest, { ...e, place: "" }, date, n);
      if (e.date === there.date && e.start === there.start) continue;
      if (against(rest, there).length) continue;
      const worse = checkDay(w, date, [...rest, there]).some(
        (x) => x.ids.includes(e.id) && !before.has(x.key),
      );
      if (worse) continue;
      free.push(there);
      break;
    }
  }
  return free;
}
