import type { Change, Lesson } from "./domain";
// Who arranges which year of studies. The same rules are in supabase/migrations
// (…_years.sql), where they count; here they only decide what to show.

/** One year of studies in one academic year; 2026 stands for 2026/27. */
export type Track = { program: "PL" | "EN"; year: number; academic: number };
/** A confirmed coordinator or deputy; both may do the same. */
export type Coordinator = Track & { person: string; name: string };
export type Colleague = {
  id: string;
  name: string;
  teacher: string;
  /** Arranges the whole timetable. */
  whole: boolean;
};
/** The first year of the app; courses without a year belong to it. */
export const firstYear = 2026;
export const academicOf = (date: string) =>
  +date.slice(0, 4) - +(date.slice(5, 7) < "10");
export const yearName = (academic: number) =>
  `${academic}/${String(academic + 1).slice(2)}`;
/** The groups decide, not the labels. Year 0 belongs to nobody. */
export const trackOf = (group: string, academic: number): Track => ({
  program: /^M[1-6]\/EN(\/|$)/.test(group) ? "EN" : "PL",
  year: +(group.match(/^M([1-6])(\/|$)/)?.[1] || 0),
  academic,
});
export const tracksOf = (e: Pick<Lesson, "group" | "extra" | "date">) =>
  [e.group, ...(e.extra || [])].map((g) => trackOf(g, academicOf(e.date)));
export const same = (a: Track, b: Track) =>
  a.program === b.program && a.year === b.year && a.academic === b.academic;
/** The right ends with 30 September. */
export const lasts = (x: Track, today: string) =>
  `${x.academic + 1}-09-30` >= today;
export const holds = (list: Track[], x: Track) => list.some((y) => same(x, y));
/** Every year that the changes concern, before and after. */
export const partsOf = (items: Change[]) =>
  items.map(({ before, after }) => [
    ...(before ? tracksOf(before) : []),
    ...tracksOf(after),
  ]);
