/* The timetable shared by everybody with an own account. It is read as a whole
   when its version changes, and changed only by functions on the server, which
   check the rules again (supabase/migrations). Demo roles never come here. */
import { AuthError, rest } from "./auth";
import type { CampusData, Change } from "./domain";
import type { Colleague, Coordinator } from "./years";

type Choices = { joined: (string | number)[]; read: number; seen: number[] } & {
  muted?: boolean;
};
type Answer = Pick<
  CampusData,
  "events" | "changes" | "jobs" | "years" | "whole"
> & {
  version: number;
  settings: Pick<CampusData, "catalogs" | "terms" | "locations" | "needs">;
  choices: Choices | null;
};
const call = async (name: string, body: object) =>
  (await rest("rpc/" + name, "POST", body)).data;

const cache = "gumed-plan";
export const empty = (): CampusData => ({
  schema: 2,
  events: [],
  changes: [],
  jobs: [],
  joined: [],
  read: [0, 0, 0],
});
/** The copy from the last visit opens the app without waiting. */
export function cached(id: string): CampusData | null {
  try {
    const copy = JSON.parse(localStorage.getItem(cache) || "null");
    return copy?.id === id ? copy.data : null;
  } catch {
    return null;
  }
}
export function keep(id: string, data: CampusData) {
  try {
    localStorage.setItem(cache, JSON.stringify({ id, data }));
  } catch {
    // Without room for a copy the next visit only opens more slowly.
  }
}
export const forget = () => localStorage.removeItem(cache);

/** Electives chosen in this browser before the plan was shared. */
function chosenHere(id: string): Choices | null {
  try {
    const old: CampusData = JSON.parse(localStorage.campus);
    const mine = old.people?.[id];
    if (!mine?.joined.length) return null;
    // The shared plan has other numbers, so electives go by their names.
    const names = mine.joined.map((x) =>
      typeof x === "string" ? x : old.events.find((e) => e.id === x)?.name,
    );
    return {
      joined: [...new Set(names)].filter((x) => x !== undefined),
      read: 0,
      seen: [],
      muted: mine.muted,
    };
  } catch {
    return null;
  }
}
/** The newest plan, or null when the known one is still the newest. */
export async function load(
  id: string,
  known?: number,
): Promise<CampusData | null> {
  const answer: Answer | null = await call("campus", { known: known ?? null });
  if (!answer) return null;
  const { events, changes, jobs, years, whole, version, settings, choices } =
    answer;
  let mine = choices || chosenHere(id);
  if (mine && !choices) await choose(mine);
  mine ||= { joined: [], read: 0, seen: [] };
  return {
    ...empty(),
    ...settings,
    events,
    changes,
    jobs,
    years,
    whole,
    version,
    people: { [id]: mine },
  };
}
export const choose = ({ joined, read, seen, muted }: Choices) =>
  call("save_choices", { joined, read, seen, muted: !!muted });
/** Sends changes, or saves a draft, and answers with the request's number. */
export const propose = (items: Change[], draft: boolean): Promise<number> =>
  call("propose", { given: items, draft });
export const decide = (
  request: number,
  step: "publish" | "reject" | "withdraw" | "undo",
): Promise<number> => call("decide", { request, step });
/** Sends the change once more with a free room or time and closes the old one. */
export async function solve(
  request: number,
  items: Change[],
  arranges: boolean,
) {
  const next = await propose(items, arranges);
  if (arranges)
    try {
      await decide(next, "publish");
    } catch (error) {
      await decide(next, "reject").catch(() => {});
      throw error;
    }
  // It is in the plan already; the old one can also be closed by hand.
  await decide(request, arranges ? "reject" : "withdraw").catch(() => {});
  return next;
}
export const merge = (requests: number[]): Promise<number> =>
  call("merge_drafts", { requests });
export const complete = (lesson: number) => call("complete_class", { lesson });
export const configure = ({ catalogs, terms, locations, needs }: CampusData) =>
  call("save_settings", { given: { catalogs, terms, locations, needs } });
/** Accounts that can become coordinators; only for the whole timetable. */
export const colleagues = (): Promise<Colleague[]> => call("staff_list", {});
export type Confirmation = Pick<Coordinator, "person" | "program" | "year"> & {
  on: boolean;
};
export const confirmYears = (
  academic: number,
  given: Confirmation[],
): Promise<void> => call("set_years", { academic, given });
export const giveWhole = (person: string, given: boolean): Promise<void> =>
  call("set_whole", { person, given });
/** The server answers with the reason when it refuses, so it can count tries. */
export async function confirmStaff(code: string) {
  const refusal: unknown = await call("confirm_staff", { code });
  if (typeof refusal === "string" && refusal) throw new AuthError(refusal);
}
