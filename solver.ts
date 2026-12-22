import type { Course, Lesson } from "./domain";
import { conflict, conflicts } from "./conflicts";
import {
  checkDay,
  clock,
  fixed,
  leavesOf,
  left,
  length,
  lesson,
  minutes,
  people,
  shift,
  step,
  suits,
  type World,
} from "./arrange";
// Proposes places for the classes that are missing and for those in conflict.
// Fixed rules and a fixed order, no AI model: the same timetable always gives
// the same proposal. Nothing here changes the timetable by itself.
//
// Classes are placed one series at a time, the hardest first. What did not fit
// goes to the front and everything is tried again, a limited number of times.
// A placed class never breaks a rule of conflicts.ts or a requirement; when
// that is impossible it is left out and the reason is told.

/** New classes wait at least this long; the study regulations want the detailed
    timetable 7 days ahead. A conflict can be solved at any time from now on. */
export const ahead = 7;
/** The server takes at most 400 changes in one draft (shared_plan.sql). */
export const most = 400;
const rounds = 5,
  opens = 480,
  closes = 1200,
  evening = 960;

export type Row = {
  key: string;
  course?: Course;
  /** Where the classes were; empty for new ones. */
  before: Lesson[];
  lessons: Lesson[];
  missing: number;
  /** Why some are missing, a key of the texts in the app. */
  why: string;
};
export type Proposal = {
  rows: Row[];
  /** What the person took out of the proposal. */
  skipped: Row[];
  /** The draft is full, so the rest has to wait for the next one. */
  full: boolean;
  /** What nobody entered and so was not checked. */
  unknown: { title: string; text: string }[];
};
type Task = {
  key: string;
  course?: Course;
  e: Lesson;
  /** Classes that move; new ones have none. */
  before: Lesson[];
  count: number;
  /** Monday to Friday of each week that may be used, "" for a day off. */
  weeks: string[][];
  rooms: string[];
};
type Placed = { task: Task; lessons: Lesson[]; why: string; full: boolean };

/** Days off work by law in Poland. */
export function holidays(year: number) {
  // Easter in the Gregorian calendar, by the method of Meeus, Jones and Butcher.
  const a = year % 19,
    b = Math.floor(year / 100),
    c = year % 100,
    h =
      (19 * a +
        b -
        Math.floor(b / 4) -
        Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) +
        15) %
      30,
    l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7,
    m = Math.floor((a + 11 * h + 22 * l) / 451),
    n = h + l - 7 * m + 114,
    easter = [year, Math.floor(n / 31), (n % 31) + 1]
      .map((x) => String(x).padStart(2, "0"))
      .join("-");
  return [
    ...["01-01", "01-06", "05-01", "05-03", "08-15"].map((d) => year + "-" + d),
    ...["11-01", "11-11", "12-24", "12-25", "12-26"].map((d) => year + "-" + d),
    ...[0, 1, 49, 60].map((d) => shift(easter, d)),
  ];
}
/** Weeks from the one of `day` to the end of its semester, by their Mondays;
    Monday to Friday of each, "" for a day off. */
export function weeksOf(day: string, semester: (date: string) => string) {
  const back = (new Date(day + "T00:00Z").getUTCDay() + 6) % 7,
    off = [0, 1].flatMap((n) => holidays(+day.slice(0, 4) + n)),
    weeks: { monday: string; days: string[] }[] = [];
  for (let from = shift(day, -back); weeks.length < 40; from = shift(from, 7)) {
    const days = [0, 1, 2, 3, 4].map((n) => shift(from, n)),
      inside = days.map((d) => semester(d) === semester(day));
    if (weeks.length && !inside.some(Boolean)) break;
    weeks.push({
      monday: from,
      days: days.map((d, i) => (inside[i] && !off.includes(d) ? d : "")),
    });
  }
  return weeks;
}
const series = (e: Lesson) =>
  [
    "move",
    e.series || e.id,
    new Date(e.date).getUTCDay(),
    e.start,
    e.end,
    e.place,
  ].join();

/** From every conflict one class, so that the others can stay. */
function movers(
  w: World,
  all: Lesson[],
  days: Set<string>,
  now: string,
  skip: Set<string>,
) {
  const found: Lesson[] = [];
  for (const date of days) {
    let there = all.filter((e) => e.date === date);
    for (;;) {
      const count = new Map<Lesson, number>();
      for (const { a, b } of conflicts(there))
        for (const e of [a, b]) count.set(e, (count.get(e) || 0) + 1);
      // The one with the most conflicts; then the one with fewer people.
      const [e] = [...count.keys()]
        .filter((e) => !fixed(e, now) && !skip.has(series(e)))
        .sort(
          (a, b) =>
            count.get(b)! - count.get(a)! ||
            people(w, a) - people(w, b) ||
            b.id - a.id,
        );
      if (!e) break;
      found.push(e);
      there = there.filter((x) => x !== e);
    }
  }
  return found;
}
/** Minutes between classes, from the first to the last one of a day. */
function idle(items: { from: number; to: number }[]) {
  let end = Infinity,
    sum = 0;
  for (const x of [...items].sort((a, b) => a.from - b.from)) {
    sum += Math.max(0, x.from - end);
    end = end === Infinity ? x.to : Math.max(end, x.to);
  }
  return sum;
}

/** One attempt: every task in this order, on top of the classes that stay. */
function attempt(
  w: World,
  all: Lesson[],
  tasks: Task[],
  now: string,
  most: number,
) {
  const board = new Map<string, Lesson[]>();
  const add = (e: Lesson) =>
      board.set(e.date, [...(board.get(e.date) || []), e]),
    remove = (e: Lesson) =>
      board.set(
        e.date,
        board.get(e.date)!.filter((x) => x.id !== e.id),
      );
  all.forEach(add);
  let id = -1e6;
  return tasks.map((task): Placed => {
    const { e, weeks, rooms } = task,
      long = length(e),
      count = Math.min(task.count, Math.max(0, most)),
      reasons = new Map<string, number>(),
      blame = (why: string) => !!reasons.set(why, (reasons.get(why) || 0) + 1);
    task.before.forEach(remove);
    const mine: World = { ...w, leaves: leavesOf(w, e) };
    const known = new Map<string, ReturnType<typeof look>>();
    /** What matters for this class on one day. */
    const look = (date: string) => {
      const day = board.get(date) || [],
        whole = { ...e, id, date, place: "?", start: "00:00", end: "24:00" };
      const busy = day.flatMap((x) => {
        const c = conflict(whole, x);
        return c
          ? {
              x,
              from: minutes(x.start),
              to: minutes(x.end),
              group: c.groups.length > 0,
            }
          : [];
      });
      const near = busy.map((b) => b.x),
        groups = busy.filter((b) => b.group);
      return {
        busy,
        near,
        groups,
        idle: idle(groups),
        load: groups.reduce((n, b) => n + b.to - b.from, 0),
        same: groups.some((b) => b.x.name === e.name && b.x.type === e.type),
        rooms: day.filter((x) => !x.async && !x.cancelled),
        before: new Set(checkDay(mine, date, near).map((x) => x.key)),
      };
    };
    const at = (date: string) => {
      if (!known.has(date)) known.set(date, look(date));
      return known.get(date)!;
    };
    /** The people have time then. */
    const time = (date: string, n: number) => {
      if (date + "T" + clock(n) <= now) return false;
      const b = at(date).busy.find((b) => b.from < n + long && n < b.to);
      if (b) blame(b.group ? "Group is busy" : "Lecturer is busy");
      return !b;
    };
    /** What a requirement or another class says against this room then. */
    const wrong = (date: string, n: number, place: string) => {
      const d = at(date),
        start = clock(n),
        end = clock(n + long);
      if (
        d.rooms.some((x) => x.place === place && x.start < end && start < x.end)
      )
        return blame("Rooms are taken");
      const there = { ...e, id, date, start, end, place };
      const worse = checkDay(mine, date, [...d.near, there]).find(
        (x) => x.ids.includes(id) && !d.before.has(x.key),
      );
      return !!worse && blame(worse.title);
    };
    /** Lower is better: short gaps, no evenings, even days; a class that moves
        stays close to where it was. */
    const cost = (date: string, n: number, was?: Lesson) => {
      const d = at(date),
        gaps = idle([...d.groups, { from: n, to: n + long }]) - d.idle,
        late = Math.max(0, n + long - evening);
      return (
        gaps +
        late +
        (was
          ? Math.abs(n - minutes(was.start)) +
            Math.abs(Date.parse(date) - Date.parse(was.date)) / 360000
          : d.load / 4 + (d.same ? 240 : 0))
      );
    };

    // The same day, time and room every week, in as many weeks as possible.
    // The rooms stand from the best to the worst.
    type Spot = { week: number; date: string; n: number; place: string };
    let best: { spots: Spot[]; cost: number } = { spots: [], cost: Infinity };
    const delay = task.course ? 30 : 0;
    for (let day = 0; day < 5; day++)
      for (let n = opens; n + long <= closes; n += step) {
        const open = weeks.flatMap((days, week) =>
          days[day] && time(days[day], n)
            ? {
                week,
                date: days[day],
                cost: cost(days[day], n, task.before[week]),
              }
            : [],
        );
        const reach = Math.min(open.length, count);
        if (!reach || reach < best.spots.length) continue;
        // Not even the cheapest weeks would beat what is found already.
        const least = open
          .map((x) => x.cost)
          .sort((a, b) => a - b)
          .slice(0, reach);
        if (
          reach === best.spots.length &&
          least.reduce((a, b) => a + b, 0) / reach + (reach - 1) * delay >=
            best.cost
        )
          continue;
        for (const [rank, place] of rooms.entries()) {
          const spots: Spot[] = [];
          let sum = 0;
          for (const x of open) {
            if (spots.length === count) break;
            if (spots.some((s) => s.date === x.date)) continue;
            if (wrong(x.date, n, place)) continue;
            spots.push({ week: x.week, date: x.date, n, place });
            sum += x.cost;
          }
          if (!spots.length) continue;
          const total =
            sum / spots.length +
            rank * 2 +
            spots[spots.length - 1].week * delay;
          if (
            spots.length > best.spots.length ||
            (spots.length === best.spots.length && total < best.cost)
          )
            best = { spots, cost: total };
          if (spots.length === reach) break;
        }
      }
    // The other weeks one by one.
    const spots = [...best.spots];
    for (let week = 0; week < weeks.length && spots.length < count; week++) {
      if (spots.some((x) => x.week === week)) continue;
      let one: { spot: Spot; cost: number } | undefined;
      for (const date of weeks[week]) {
        if (!date || spots.some((x) => x.date === date)) continue;
        for (let n = opens; n + long <= closes; n += step) {
          if (!time(date, n)) continue;
          const c = cost(date, n, task.before[week]);
          if (one && c >= one.cost) continue;
          const place = rooms.find((p) => !wrong(date, n, p));
          if (place) one = { spot: { week, date, n, place }, cost: c };
        }
      }
      if (one) spots.push(one.spot);
    }
    const lessons = spots
      .sort((a, b) => a.week - b.week)
      .map(({ week, date, n, place }) => ({
        ...(task.before[week] || { ...e, id: id-- }),
        date,
        place,
        start: clock(n),
        end: clock(n + long),
      }));
    lessons.forEach(add);
    // What cannot move stays where it was.
    task.before.filter((b) => !lessons.some((x) => x.id === b.id)).forEach(add);
    most -= lessons.length;
    id--;
    const [why] = [...reasons].sort((a, b) => b[1] - a[1]);
    return {
      task,
      lessons,
      full: count < task.count,
      why:
        lessons.length === task.count
          ? ""
          : count < task.count
            ? "The draft is full"
            : !rooms.length
              ? "No suitable room"
              : why?.[0] || "No days left",
    };
  });
}

export function solve(
  w: World,
  all: Lesson[],
  asked: {
    day: string;
    now: string;
    semester: (date: string) => string;
    /** Keys of the rows that the person does not want. */
    skip: string[];
    /** The first free number for a new class. */
    first: number;
    /** Unsaved changes that are in the draft already. */
    used: number;
  },
): Proposal {
  const { day, now, semester, first } = asked,
    skip = new Set(asked.skip),
    weeks = weeksOf(day, semester),
    from = shift(now.slice(0, 10), ahead),
    usable = weeks
      .map((x) => x.days.map((d) => (d >= from ? d : "")))
      .filter((days) => days.some(Boolean)),
    seats = (p: string) => w.needs.seats[p]?.seats || 9999;
  // Its own room first, then one made for such classes, then the smallest.
  const rooms = (e: Lesson) => {
    const rank = (p: string) =>
      p === e.place ? 0 : w.needs.seats[p]?.type === e.type ? 1 : 2;
    return w.places
      .filter((p) => suits(w, e, p))
      .sort((a, b) => rank(a) - rank(b) || seats(a) - seats(b));
  };

  const tasks: Task[] = [],
    skipped: Row[] = [];
  const offer = (task: Task) =>
    skip.has(task.key)
      ? skipped.push({
          key: task.key,
          course: task.course,
          before: task.before,
          lessons: [],
          missing: task.count,
          why: "",
        })
      : tasks.push(task);

  // Classes at the weekend can be in conflict too.
  const days = new Set(
    weeks.flatMap((x) =>
      [0, 1, 2, 3, 4, 5, 6]
        .map((n) => shift(x.monday, n))
        .filter((d) => semester(d) === semester(day)),
    ),
  );
  const groups = new Map<string, Lesson[]>();
  for (const e of movers(w, all, days, now, skip))
    groups.set(series(e), [...(groups.get(series(e)) || []), e]);
  for (const key of skip)
    if (key.startsWith("move,")) {
      const kept = all.filter(
        (e) => series(e) === key && days.has(e.date) && !e.cancelled,
      );
      if (kept.length) groups.set(key, kept);
    }
  for (const [key, before] of groups)
    offer({
      key,
      e: before[0],
      before,
      count: before.length,
      weeks: before.map(
        (e) =>
          weeks.find((x) => e.date >= x.monday && e.date < shift(x.monday, 7))
            ?.days || [],
      ),
      rooms: rooms(before[0]),
    });
  const moving = tasks.length;

  const term = all.filter((e) => semester(e.date) === semester(day));
  for (const c of w.needs.courses) {
    let rest = left(w, c, term).left;
    const size = Math.max(1, usable.length);
    for (let n = 0; rest > 0; n++, rest -= size)
      offer({
        key: ["course", c.id, n].join(),
        course: c,
        e: lesson(c),
        before: [],
        count: Math.min(rest, size),
        weeks: usable,
        rooms: rooms(lesson(c)),
      });
  }
  // The hardest first: few rooms, many people, long, often.
  const hard = (t: Task) => [
    t.rooms.length,
    -leavesOf(w, t.e).length,
    -length(t.e),
    -t.count,
  ];
  const order = [
    ...tasks.slice(0, moving),
    ...tasks
      .slice(moving)
      .map((t) => ({ t, h: hard(t) }))
      .sort((a, b) => {
        const i = a.h.findIndex((x, i) => x !== b.h[i]);
        return i < 0 ? 0 : a.h[i] - b.h[i];
      })
      .map((x) => x.t),
  ];

  const missing = (r: Placed[]) =>
    r.reduce((n, x) => n + x.task.count - x.lessons.length, 0);
  let next = order,
    best: Placed[] | undefined;
  const seen = new Set<string>();
  for (let i = 0; i < rounds; i++) {
    const result = attempt(w, all, next, now, most - asked.used);
    if (!best || missing(result) < missing(best)) best = result;
    const failed = result.filter(
      (x) => x.why && !x.full && x.task.rooms.length,
    );
    if (!failed.length) break;
    const front = new Set(failed.map((x) => x.task));
    // Classes in conflict keep going first, whatever else did not fit.
    next = [
      ...next.filter((t) => front.has(t)),
      ...next.filter((t) => !front.has(t)),
    ].sort((a, b) => +!!a.course - +!!b.course);
    const key = next.map((t) => t.key).join("|");
    if (seen.has(key)) break;
    seen.add(key);
  }

  const place = new Map(best!.map((x) => [x.task, x]));
  let id = first;
  const rows = order.map((task): Row => {
    const { lessons, why } = place.get(task)!,
      head = id;
    return {
      key: task.key,
      course: task.course,
      before: task.before,
      lessons: task.course
        ? lessons.map((e) => ({
            ...e,
            id: id++,
            series: lessons.length > 1 ? head : null,
          }))
        : lessons,
      missing: task.count - lessons.length,
      why,
    };
  });
  return {
    rows,
    skipped,
    full: best!.some((x) => x.full),
    unknown: unknown(w),
  };
}
/** What the timetable needs but nobody entered. */
function unknown(w: World) {
  const { needs } = w,
    found: Proposal["unknown"] = [];
  const add = (title: string, names: string[] = []) =>
    found.push({ title, text: names.map(w.tn).join(", ") });
  if (!needs.courses.length) add("No course hours");
  const asked = new Set(needs.courses.flatMap((c) => leavesOf(w, lesson(c)))),
    groups = w.leaves.filter(
      (g) => !needs.groups[g] && (!asked.size || asked.has(g)),
    );
  if (groups.length) add("No group sizes", groups);
  const rooms = w.places.filter((p) => !needs.seats[p]?.seats);
  if (rooms.length) add("No room sizes", rooms);
  if (!needs.meal) add("No meal length");
  const apart = w.places.filter((a) =>
    w.places.some((b) => a !== b && w.walk(a, b) === undefined),
  );
  if (apart.length) add("No walking times", apart);
  add("No breaks known");
  return found;
}
