import type { Course, Lesson } from "./domain";
import { assigned, conflict, conflicts, matches } from "./conflicts";
import {
  checkDay,
  clock,
  fixed,
  leavesOf,
  left,
  length,
  mealFrom,
  mealTo,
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
  passes = 6,
  /** How many weeks may be looked through for pairs of classes. */
  work = 2500,
  opens = 480,
  closes = 1200,
  /** Classes after 16:00 are late. */
  evening = 960,
  /** A free quarter between classes is no gap. */
  breath = 15,
  /** Six hours of classes are a full day. */
  full = 360;
/** Students plan around these, so they move only when they are in conflict. */
const still = ["Examination", "Test", "Elective"];

export type Row = {
  key: string;
  course?: Course;
  /** Where the classes were; empty for new ones. */
  before: Lesson[];
  lessons: Lesson[];
  missing: number;
  /** Why some are missing, a key of the texts in the app. */
  why: string;
  /** What a class without a conflict gains by moving. */
  gain?: ReturnType<typeof gains>;
};
export type Proposal = {
  rows: Row[];
  /** What the person took out of the proposal. */
  skipped: Row[];
  /** The draft is full, so the rest has to wait for the next one. */
  full: boolean;
  /** The rest of the semester now and with the proposal. */
  was: Measure;
  will: Measure;
  /** What nobody entered and so was not checked. */
  unknown: { title: string; text: string }[];
};
type Task = {
  key: string;
  course?: Course;
  e: Lesson;
  /** In no conflict; it moves only to make the timetable better. */
  better?: boolean;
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
let last = -1e6;
/** Numbers of new classes while they are being placed; never shown. */
const nextId = () => last--;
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
  locked: (e: Lesson) => boolean,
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
        .filter((e) => !fixed(e, now) && !locked(e) && !skip.has(series(e)))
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
/** How a class sits in the days of its people, in minutes; less is better. */
export type Load = { gap: number; late: number; days: number; over: number };
type Block = { from: number; to: number; place: string };
/** One day of a group or a lecturer. */
function dayOf(list: Block[], meal: number): Load {
  const sum = { gap: 0, late: 0, days: list.length ? 1 : 0, over: 0 };
  let end = Infinity,
    busy = 0,
    ate = false;
  for (const x of list) {
    const free = x.from - end;
    if (free > breath) {
      // One gap at noon is the meal break, not a gap.
      const lunch: boolean =
        !ate && end < minutes(mealTo) && x.from > minutes(mealFrom);
      sum.gap += Math.max(0, free - breath - (lunch ? meal : 0));
      ate ||= lunch;
    }
    sum.late += Math.max(0, x.to - Math.max(x.from, evening));
    busy += x.to - x.from;
    end = end === Infinity ? x.to : Math.max(end, x.to);
  }
  sum.over = Math.max(0, busy - full);
  return sum;
}
const worth = (x: Load) => x.gap + x.late + x.over + x.days * 60;
const less = (a: Load, b: Load): Load => ({
  gap: a.gap - b.gap,
  late: a.late - b.late,
  days: a.days - b.days,
  over: a.over - b.over,
});
const plus = (list: Block[], x: Block) => {
  const i = list.findIndex((y) => y.from > x.from);
  return i < 0 ? [...list, x] : [...list.slice(0, i), x, ...list.slice(i)];
};
const block = (e: Lesson): Block => ({
  from: minutes(e.start),
  to: minutes(e.end),
  place: e.place,
});
const timed = (e: Lesson) => !e.async && !e.cancelled;

/** The timetable while it is being worked on. */
class Board {
  private dates = new Map<string, Lesson[]>();
  constructor(
    private w: World,
    all: Lesson[],
    private now: string,
  ) {
    all.forEach((e) => this.add(e));
  }
  add(e: Lesson) {
    this.dates.set(e.date, [...this.on(e.date), e]);
  }
  remove(e: Lesson) {
    this.dates.set(
      e.date,
      this.on(e.date).filter((x) => x.id !== e.id),
    );
  }
  on = (date: string) => this.dates.get(date) || [];

  /** Everything that decides where this class can stand; it is not on the board. */
  view(e: Lesson) {
    const { w, now } = this,
      long = length(e),
      meal = w.needs.meal || 30,
      mine: World = { ...w, leaves: leavesOf(w, e) },
      reasons = new Map<string, number>(),
      blame = (why: string) => !!reasons.set(why, (reasons.get(why) || 0) + 1);
    const look = (date: string) => {
      const day = this.on(date),
        whole = { ...e, date, place: "?", start: "00:00", end: "24:00" };
      const busy = day.flatMap((x) => {
        const c = conflict(whole, x);
        return c ? { ...block(x), x, group: c.groups.length > 0 } : [];
      });
      const near = busy.map((b) => b.x),
        groups = near.filter((x, i) => busy[i].group);
      // The days of every group that has this class, and of the lecturer.
      const people = [
        ...(e.type === "Elective" ? [] : mine.leaves).map((g) => ({
          list: groups.filter((x) => assigned(x).some((y) => matches(y, g))),
          weight: 1,
        })),
        { list: near.filter((x) => x.teacher === e.teacher), weight: 0.5 },
      ].map(({ list, weight }) => {
        const blocks = list.map(block).sort((a, b) => a.from - b.from);
        return {
          key: weight + list.map((x) => "," + x.id).join(""),
          blocks,
          weight,
          load: dayOf(blocks, meal),
        };
      });
      // Groups with the same day count together, which saves much time.
      const alike = new Map<string, (typeof people)[number] & { of: number }>();
      for (const x of people) {
        const found = alike.get(x.key);
        if (found) found.of++;
        else alike.set(x.key, { ...x, of: 1 });
      }
      return {
        busy,
        near,
        people: [...alike.values()],
        hungry: new Set<number>(),
        same: groups.some((x) => x.name === e.name && x.type === e.type),
        rooms: day.filter(timed),
        before: new Set(checkDay(mine, date, near).map((x) => x.key)),
      };
    };
    const known = new Map<string, ReturnType<typeof look>>();
    const at = (date: string) => {
      if (!known.has(date)) known.set(date, look(date));
      return known.get(date)!;
    };
    const there = (date: string, n: number, place: string) => ({
      ...e,
      date,
      place,
      start: clock(n),
      end: clock(n + long),
    });
    /** What a requirement says about this place, besides older problems. */
    const issues = (date: string, n: number, place: string) => {
      const d = at(date);
      return checkDay(mine, date, [...d.near, there(date, n, place)]).filter(
        (x) => !x.hard && x.ids.includes(e.id) && !d.before.has(x.key),
      );
    };
    return {
      long,
      reasons,
      there,
      issues,
      /** The people have time then. */
      time(date: string, n: number) {
        if (date + "T" + clock(n) <= now) return false;
        const b = at(date).busy.find((b) => b.from < n + long && n < b.to);
        if (b) blame(b.group ? "Group is busy" : "Lecturer is busy");
        return !b;
      },
      /** A class or a requirement that stands against this room then. */
      wrong(date: string, n: number, place: string) {
        const start = clock(n),
          end = clock(n + long);
        if (
          at(date).rooms.some(
            (x) => x.place === place && x.start < end && start < x.end,
          )
        )
          return blame("Rooms are taken");
        // Without a break the room makes no difference.
        const { hungry } = at(date);
        if (hungry.has(n)) return blame("No meal break");
        const [worse] = issues(date, n, place);
        if (worse?.title === "No meal break") hungry.add(n);
        return !!worse && blame(worse.title);
      },
      /** What the class adds to the days of its groups. */
      load(date: string, n: number) {
        const x = { from: n, to: n + long, place: "" },
          sum: Load = { gap: 0, late: 0, days: 0, over: 0 };
        for (const { blocks, load, weight, of } of at(date).people) {
          if (weight < 1) continue;
          const more = less(dayOf(plus(blocks, x), meal), load);
          for (const k of ["gap", "late", "days", "over"] as const)
            sum[k] += more[k] * of;
        }
        return sum;
      },
      /** Lower is better, whatever the room. */
      cost(date: string, n: number) {
        const d = at(date),
          x = { from: n, to: n + long, place: "" };
        return d.people.reduce(
          (sum, { blocks, load, weight, of }) =>
            sum + of * weight * worth(less(dayOf(plus(blocks, x), meal), load)),
          d.same ? 120 : 0,
        );
      },
      /** Minutes on foot that the class adds. */
      way(date: string, n: number, place: string) {
        const go = (a?: Block, b?: Block) =>
          a && b && a.place !== b.place ? w.walk(a.place, b.place) || 0 : 0;
        return at(date).people.reduce((sum, { blocks, weight, of }) => {
          const i = blocks.findIndex((y) => y.from > n),
            next = i < 0 ? undefined : blocks[i],
            last = blocks[(i < 0 ? blocks.length : i) - 1],
            x = { from: n, to: n + long, place };
          return (
            sum + of * weight * (go(last, x) + go(x, next) - go(last, next))
          );
        }, 0);
      },
    };
  }
}
type View = ReturnType<Board["view"]>;
type Spot = { week: number; date: string; n: number; place: string };
/** What it costs that a class is not where people expect it. */
function moved(task: Task, was: Lesson | undefined, x: Omit<Spot, "week">) {
  if (!was) return 0;
  const by = Math.abs(x.n - minutes(was.start)),
    days = Math.abs(Date.parse(x.date) - Date.parse(was.date)) / 86400000,
    room = x.place && x.place !== was.place;
  // A conflict is solved as close by as possible. A better timetable has to be
  // clearly better, or nobody would want to change it.
  if (!task.better) return by + 240 * days + (room ? 20 : 0);
  return by || days || room ? 40 + by / 12 + 5 * days + (room ? 10 : 0) : 0;
}
/** The best places: the same day, time and room in as many weeks as possible. */
function pattern(v: View, task: Task, count: number) {
  const { weeks, rooms } = task,
    delay = task.course ? 30 : 0;
  let best: { spots: Spot[]; cost: number } = { spots: [], cost: Infinity };
  for (let day = 0; day < 5; day++)
    for (let n = opens; n + v.long <= closes; n += step) {
      const open = weeks.flatMap((days, week) => {
        const date = days[day];
        if (!date || !v.time(date, n)) return [];
        const was = task.before[week];
        return {
          week,
          date,
          cost: v.cost(date, n) + moved(task, was, { date, n, place: "" }),
        };
      });
      const reach = Math.min(open.length, count);
      if (!reach || reach < best.spots.length) continue;
      // Not even the cheapest weeks would beat what is found already.
      const least =
        open
          .map((x) => x.cost)
          .sort((a, b) => a - b)
          .slice(0, reach)
          .reduce((a, b) => a + b, 0) /
          reach +
        (reach - 1) * delay;
      for (const [rank, place] of rooms.entries()) {
        if (reach === best.spots.length && least + rank * 2 >= best.cost) break;
        const spots: Spot[] = [];
        let sum = 0;
        for (const x of open) {
          if (spots.length === count) break;
          if (spots.some((s) => s.date === x.date)) continue;
          if (v.wrong(x.date, n, place)) continue;
          spots.push({ week: x.week, date: x.date, n, place });
          sum += x.cost + v.way(x.date, n, place);
          const was = task.before[x.week];
          if (was && was.place !== place) sum += task.better ? 10 : 20;
        }
        if (!spots.length) continue;
        const total =
          sum / spots.length + rank * 2 + spots[spots.length - 1].week * delay;
        if (
          spots.length > best.spots.length ||
          (spots.length === best.spots.length && total < best.cost)
        )
          best = { spots, cost: total };
      }
    }
  return best;
}

/** One attempt: every task in this order, on top of the classes that stay. */
function attempt(
  w: World,
  all: Lesson[],
  tasks: Task[],
  now: string,
  most: number,
) {
  const board = new Board(w, all, now);
  const placed = tasks.map((task): Placed => {
    const { weeks, rooms } = task,
      count = Math.min(task.count, Math.max(0, most));
    task.before.forEach((e) => board.remove(e));
    const e = { ...task.e, id: task.course ? nextId() : task.e.id },
      v = board.view(e),
      { spots } = pattern(v, task, count);
    // The other weeks one by one.
    for (let week = 0; week < weeks.length && spots.length < count; week++) {
      if (spots.some((x) => x.week === week)) continue;
      const one = pattern(
        v,
        {
          ...task,
          weeks: [
            weeks[week].map((d) => (spots.some((x) => x.date === d) ? "" : d)),
          ],
          before: task.before.slice(week, week + 1),
        },
        1,
      ).spots[0];
      if (one) spots.push({ ...one, week });
    }
    const lessons = spots
      .sort((a, b) => a.week - b.week)
      .map(({ week, date, n, place }) => ({
        ...v.there(date, n, place),
        ...(task.before[week]
          ? { ...task.before[week], date, place }
          : { id: nextId() }),
        start: clock(n),
        end: clock(n + v.long),
      }));
    lessons.forEach((e) => board.add(e));
    // What cannot move stays where it was.
    task.before
      .filter((b) => !lessons.some((x) => x.id === b.id))
      .forEach((e) => board.add(e));
    most -= lessons.length;
    const [why] = [...v.reasons].sort((a, b) => b[1] - a[1]);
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
  return { placed, board };
}

const differs = (a: Lesson, b: Lesson) =>
  a.date !== b.date || a.start !== b.start || a.place !== b.place;

/** A series that may still move: what it costs now and where it fits best. */
function unit(board: Board, x: Placed) {
  const { task } = x;
  return {
    x,
    tried: "",
    moved: () =>
      !task.better || x.lessons.some((e, i) => differs(e, task.before[i]))
        ? x.lessons.length
        : 0,
    lift: () => x.lessons.forEach((e) => board.remove(e)),
    drop: () => x.lessons.forEach((e) => board.add(e)),
    /** Of a series that was lifted: all its classes together. */
    cost() {
      const v = board.view(x.lessons[0]);
      return x.lessons.reduce((sum, e, i) => {
        const n = minutes(e.start);
        return (
          sum +
          v.cost(e.date, n) +
          v.way(e.date, n, e.place) +
          v.issues(e.date, n, e.place).length * 240 +
          Math.max(0, task.rooms.indexOf(e.place)) * 2 +
          moved(task, task.before[i], { date: e.date, n, place: e.place })
        );
      }, 0);
    },
    /** The best place for the whole lifted series, or nothing. */
    best() {
      const v = board.view(x.lessons[0]),
        { spots, cost } = pattern(v, task, x.lessons.length);
      if (spots.length < x.lessons.length) return;
      return {
        cost: cost * spots.length,
        lessons: spots
          .sort((a, b) => a.week - b.week)
          .map(({ date, n, place }, i) => ({
            ...x.lessons[i],
            date,
            place,
            start: clock(n),
            end: clock(n + v.long),
          })),
      };
    },
  };
}
type Unit = ReturnType<typeof unit>;
const together = (a: Lesson, b: Lesson) =>
  a.teacher === b.teacher ||
  a.place === b.place ||
  assigned(a).some((x) => assigned(b).some((y) => matches(x, y)));

/** Looks for new places for two series at once. Returns how many more classes
    move than before, or null when it is better to leave them. */
function both(board: Board, a: Unit, b: Unit, room: number) {
  const was = [a.x.lessons, b.x.lessons],
    used = a.moved() + b.moved();
  a.lift();
  let cost = a.cost();
  b.lift();
  cost += b.cost();
  let found: { cost: number; lessons: Lesson[][] } | undefined;
  for (const [one, two] of [
    [a, b],
    [b, a],
  ]) {
    const x = one.best();
    if (!x || x.cost >= cost) continue;
    const old = one.x.lessons;
    one.x.lessons = x.lessons;
    one.drop();
    const y = two.best();
    one.lift();
    one.x.lessons = old;
    if (y && x.cost + y.cost < (found?.cost ?? cost - 1))
      found = {
        cost: x.cost + y.cost,
        lessons: one === a ? [x.lessons, y.lessons] : [y.lessons, x.lessons],
      };
  }
  if (found) [a.x.lessons, b.x.lessons] = found.lessons;
  const more = a.moved() + b.moved() - used;
  if (more > room) [a.x.lessons, b.x.lessons] = was;
  a.drop();
  b.drop();
  return found && more <= room ? more : null;
}

/** Makes room for what did not fit by moving one other series away. */
function* squeeze(
  board: Board,
  tight: Placed[],
  others: Placed[],
  room: number,
) {
  let effort = work;
  for (const x of tight) {
    const { task } = x;
    if (!task.course || !task.rooms.length) continue;
    for (const b of others.map((y) => unit(board, y))) {
      const lack = task.count - x.lessons.length;
      if (!lack || room < 1) break;
      if (b.x === x || !b.x.lessons.length || !together(task.e, b.x.lessons[0]))
        continue;
      if ((effort -= task.weeks.length) < 0) return;
      yield;
      const free = task.weeks.map((days) =>
          days.some((d) => x.lessons.some((e) => e.date === d)) ? [] : days,
        ),
        e = { ...task.e, id: nextId() },
        used = b.moved(),
        was = b.x.lessons;
      b.lift();
      const v = board.view(e),
        { spots } = pattern(v, { ...task, weeks: free }, Math.min(lack, room)),
        added = spots.map((s) => ({
          ...v.there(s.date, s.n, s.place),
          id: nextId(),
        }));
      added.forEach((e) => board.add(e));
      const best = added.length ? b.best() : undefined;
      if (best) b.x.lessons = best.lessons;
      const more = b.moved() - used + added.length;
      if (best && more <= room) {
        x.lessons = [...x.lessons, ...added].sort((p, q) =>
          p.date.localeCompare(q.date),
        );
        if (x.lessons.length === task.count) x.why = "";
        room -= more;
      } else {
        added.forEach((e) => board.remove(e));
        b.x.lessons = was;
      }
      b.drop();
    }
  }
  return room;
}
/** Moves whole series as long as the timetable gets better: one at a time, then
    two at once, because one often stands in the way of the other. Every step
    lowers the same sum, so this always ends; `effort` limits the time. */
function* improve(board: Board, placed: Placed[], room: number) {
  const units = placed
    .filter((x) => x.lessons.length)
    .map((x) => unit(board, x));
  let going = true,
    effort = work;
  for (let pass = 0; going && pass < passes; pass++) {
    going = false;
    for (const a of units) {
      // Nothing around it has changed since the last look.
      const around = a.x.task.weeks
        .flat()
        .map((d) => d && board.on(d).map((e) => e.id + e.start + e.place))
        .join();
      if (around === a.tried) continue;
      a.tried = around;
      yield;
      const was = a.x.lessons,
        used = a.moved();
      a.lift();
      const cost = a.cost(),
        best = a.best();
      if (best && best.cost < cost - 1) {
        a.x.lessons = best.lessons;
        if (a.moved() - used > room) a.x.lessons = was;
        else {
          room -= a.moved() - used;
          going = true;
        }
      }
      a.drop();
    }
    if (going) continue;
    for (const [i, a] of units.entries())
      for (const b of units.slice(i + 1)) {
        if (!together(a.x.lessons[0], b.x.lessons[0])) continue;
        const weeks = new Set(a.x.task.weeks.flat());
        if (!b.x.lessons.some((e) => weeks.has(e.date))) continue;
        effort -= a.x.task.weeks.length + b.x.task.weeks.length;
        if (effort < 0) return;
        yield;
        const used = both(board, a, b, room);
        if (used === null) continue;
        going = true;
        room -= used;
      }
  }
}
/** Why a class is better off in its new place. */
function gains(board: Board, x: Placed) {
  x.lessons.forEach((e) => board.remove(e));
  const v = board.view(x.lessons[0]),
    sum: Load = { gap: 0, late: 0, days: 0, over: 0 },
    solved = new Set<string>();
  let way = 0;
  x.task.before.forEach((a, i) => {
    const b = x.lessons[i],
      was = v.load(a.date, minutes(a.start)),
      is = v.load(b.date, minutes(b.start));
    for (const k of ["gap", "late", "days", "over"] as const)
      sum[k] += was[k] - is[k];
    way +=
      v.way(a.date, minutes(a.start), a.place) -
      v.way(b.date, minutes(b.start), b.place);
    for (const y of v.issues(a.date, minutes(a.start), a.place))
      solved.add(y.title);
  });
  x.lessons.forEach((e) => board.add(e));
  return { ...sum, way: Math.round(way), solved: [...solved] };
}
/** The state of a timetable in a few numbers. */
function measure(w: World, all: Lesson[], from: string) {
  const dates = new Map<string, Lesson[]>(),
    sum = { gap: 0, late: 0, days: 0, issues: 0, conflicts: 0 };
  for (const e of all)
    if (e.date >= from && timed(e))
      dates.set(e.date, [...(dates.get(e.date) || []), e]);
  for (const [date, list] of dates) {
    for (const x of checkDay(w, date, list))
      if (x.hard) sum.conflicts++;
      else sum.issues++;
    sum.late += list.filter((e) => minutes(e.end) > evening).length;
    for (const g of w.leaves) {
      const x = dayOf(
        list
          .filter(
            (e) =>
              e.type !== "Elective" && assigned(e).some((y) => matches(y, g)),
          )
          .map(block)
          .sort((a, b) => a.from - b.from),
        w.needs.meal || 30,
      );
      sum.gap += x.gap;
      sum.days += x.days;
    }
  }
  return sum;
}
export type Measure = ReturnType<typeof measure>;

/** Works in small steps, so that the page stays alive: see `finish`. */
export function* solve(
  w: World,
  all: Lesson[],
  asked: {
    day: string;
    now: string;
    semester: (date: string) => string;
    /** Whether classes without a conflict may move too. */
    better: boolean;
    /** Keys of the rows that the person does not want. */
    skip: string[];
    /** Classes that this person may not move. */
    locked?: (e: Lesson) => boolean;
    /** The first free number for a new class. */
    first: number;
    /** Unsaved changes that are in the draft already. */
    used: number;
  },
): Generator<undefined, Proposal> {
  const { day, now, semester, first, locked = () => false } = asked,
    skip = new Set(asked.skip),
    weeks = weeksOf(day, semester),
    from = shift(now.slice(0, 10), ahead),
    usable = weeks
      .map((x) => x.days.map((d) => (d >= from ? d : "")))
      .filter((days) => days.some(Boolean)),
    seats = (p: string) => w.needs.seats[p]?.seats || 9999;
  // Its own room first, then the smallest that is big enough. When some rooms
  // are described as made for such classes, no other room will do.
  const rooms = (e: Lesson) => {
    const made = w.places.some((p) => w.needs.seats[p]?.type === e.type);
    return w.places
      .filter(
        (p) =>
          suits(w, e, p) &&
          (!made || p === e.place || w.needs.seats[p]?.type === e.type),
      )
      .sort(
        (a, b) => +(b === e.place) - +(a === e.place) || seats(a) - seats(b),
      );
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
  for (const e of movers(w, all, days, now, skip, locked))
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

  type Try = ReturnType<typeof attempt>;
  const missing = (r: Try) =>
    r.placed.reduce((n, x) => n + x.task.count - x.lessons.length, 0);
  let next = order,
    best: Try | undefined;
  const seen = new Set<string>();
  for (let i = 0; i < rounds; i++) {
    yield;
    const result = attempt(w, all, next, now, most - asked.used);
    if (!best || missing(result) < missing(best)) best = result;
    const failed = result.placed.filter(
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

  const { placed, board } = best!;
  // Then the new classes and those that were fine get even better places.
  // A series that needed several patterns stays as it is.
  const regular = ({ lessons: [e, ...rest] }: Placed) =>
      !!e &&
      rest.every(
        (y) =>
          y.start === e.start &&
          y.place === e.place &&
          (Date.parse(y.date) - Date.parse(e.date)) % 604800000 === 0,
      ),
    units = placed.filter((x) => x.task.course && regular(x));
  const better: Placed[] = [];
  if (asked.better) {
    const busy = new Set([
        ...placed.flatMap((x) => x.lessons.map((e) => e.id)),
        ...conflictIds(all),
      ]),
      found = new Map<string, Lesson[]>();
    for (const e of all)
      if (
        days.has(e.date) &&
        e.date >= from &&
        new Date(e.date).getUTCDay() % 6 &&
        timed(e) &&
        !e.done &&
        !still.includes(e.type) &&
        !busy.has(e.id) &&
        !locked(e) &&
        !skip.has(series(e))
      )
        found.set(series(e), [...(found.get(series(e)) || []), e]);
    for (const [key, list] of found) {
      const before = list.sort((a, b) => a.date.localeCompare(b.date)),
        weeksOf = before.map((e) => usable.find((x) => x.includes(e.date))!);
      // Two of one series on one day, or on a day off: leave them alone.
      if (weeksOf.some((x, i) => !x || weeksOf.indexOf(x) !== i)) continue;
      better.push({
        task: {
          key,
          better: true,
          e: before[0],
          before,
          count: before.length,
          weeks: weeksOf,
          // Nobody knows what an undescribed room has, so only described ones
          // stand in for each other.
          rooms: rooms(before[0]).filter(
            (p) =>
              p === before[0].place ||
              (w.needs.seats[p] && w.needs.seats[before[0].place]),
          ),
        },
        lessons: before,
        why: "",
        full: false,
      });
    }
  }
  let room =
    most - asked.used - placed.reduce((n, x) => n + x.lessons.length, 0);
  const tight = placed.filter((x) => x.why && !x.full);
  room = (yield* squeeze(board, tight, [...better, ...units], room)) ?? 0;
  yield* improve(board, [...units.filter(regular), ...better], room);

  const place = new Map(placed.map((x) => [x.task, x]));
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
  for (const x of better)
    if (x.lessons.some((e, i) => differs(e, x.task.before[i])))
      rows.push({
        key: x.task.key,
        before: x.task.before,
        lessons: x.lessons,
        missing: 0,
        why: "",
        gain: gains(board, x),
      });
  const ids = new Set(rows.flatMap((x) => x.lessons.map((e) => e.id))),
    today = now.slice(0, 10),
    inside = all.filter((e) => days.has(e.date));
  return {
    rows,
    skipped,
    full: placed.some((x) => x.full),
    was: measure(w, inside, today),
    will: measure(
      w,
      [
        ...inside.filter((e) => !ids.has(e.id)),
        ...rows.flatMap((x) => x.lessons),
      ],
      today,
    ),
    unknown: unknown(w),
  };
}
const conflictIds = (all: Lesson[]) => {
  const dates = new Map<string, Lesson[]>();
  for (const e of all) dates.set(e.date, [...(dates.get(e.date) || []), e]);
  return [...dates.values()].flatMap((list) =>
    conflicts(list).flatMap((c) => [c.a.id, c.b.id]),
  );
};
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

/** All steps at once. */
export function finish<T>(steps: Generator<unknown, T>): T {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value as T;
  }
}
