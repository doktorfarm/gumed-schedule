import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import type { Coordinator } from "./years";
export const zone = "Europe/Warsaw";
export const now = () =>
  formatInTimeZone(new Date(), zone, "yyyy-MM-dd'T'HH:mm");
export interface Lesson {
  year?: string;
  program?: string;
  unit?: string;
  registration?: string;
  series?: number | null;

  id: number;
  name: string;
  date: string;
  start: string;
  end: string;
  teacher: string;
  group: string;
  extra?: string[];
  rotation?: string;
  type: string;
  place: string;
  async: boolean;
  done?: boolean;
  cancelled?: boolean;
  notes?: string;
  url?: string;
  revision?: number;
  updated?: number;
}
export function upcoming(e: Lesson) {
  return !e.done && !e.cancelled && !e.async && e.date + "T" + e.start >= now();
}
const utc = (d: Date) =>
  d.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
const encode = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n|\r/g, "\\n")
    .replace(/[,;]/g, "\\$&");
function fold(line: string) {
  let size = 0,
    result = "";
  for (const char of line) {
    const bytes = new TextEncoder().encode(char).length;
    if (size + bytes > 75) {
      result += "\r\n ";
      size = 1;
    }
    result += char;
    size += bytes;
  }
  return result;
}
export const instant = (date: string, time: string) =>
  fromZonedTime(date + "T" + time, zone);
export function validTime(date: string, time: string) {
  return (
    formatInTimeZone(instant(date, time), zone, "yyyy-MM-dd HH:mm") ===
    date + " " + time
  );
}
export function calendarFile(items: Lesson[], location: (e: Lesson) => string) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GUMed Schedule//Demo//PL",
    "CALSCALE:GREGORIAN",
  ];
  for (const e of items) {
    const dates = e.async
      ? ["DTSTART;VALUE=DATE:" + e.date.replaceAll("-", "")]
      : [
          "DTSTART:" + utc(instant(e.date, e.start)),
          "DTEND:" + utc(instant(e.date, e.end)),
        ];
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + e.id + "@gumed-schedule.demo",
      "SEQUENCE:" + (e.revision || 0),
      "DTSTAMP:" + utc(new Date(e.updated || Date.now())),
      ...dates,
      "SUMMARY:" + encode(e.name),
      "LOCATION:" + encode(location(e)),
      "DESCRIPTION:" +
        encode(
          [e.teacher, e.group, ...(e.extra || []), e.rotation, e.notes, e.url]
            .filter(Boolean)
            .join("\n"),
        ),
      "STATUS:" + (e.cancelled ? "CANCELLED" : "CONFIRMED"),
      "END:VEVENT",
    );
  }
  return lines.map(fold).join("\r\n") + "\r\n";
}
export const store = {
  read(): CampusData | null {
    const raw = localStorage.getItem("campus");
    if (!raw) return null;
    try {
      const data = JSON.parse(raw);
      if (
        ["events", "changes", "jobs", "joined", "read"].every((k) =>
          Array.isArray(data?.[k]),
        )
      )
        return data;
    } catch {
      // Unreadable data is handled below, together with data of the wrong shape.
    }
    localStorage.setItem("campus-damaged", raw);
    return null;
  },
  write(data: CampusData) {
    localStorage.setItem("campus", JSON.stringify(data));
  },
};
export type Change = {
  after: Lesson;
  before: Lesson | null;
  reason: string;
  stamp?: number;
  actor?: number;
};
export type Notice = Change & { stamp: number };
export type Job = {
  /** The number on the server; requests of the demo have none. */
  id?: number;
  items: Change[];
  status: string;
  author?: number;
  /** The own account that sent it; empty for the demo employee. */
  by?: string;
  who?: string;
  version?: number;
  published?: number;
  /** Coordinators who agreed; classes of several years need each of them. */
  agreed?: string[];
};
/** Hours that one group has to get in a semester. */
export type Course = {
  id: number;
  name: string;
  type: string;
  group: string;
  teacher: string;
  /** Length of one class in minutes. */
  length: number;
  /** Teaching hours in the semester. */
  hours: number;
  /** The academic year, 2026 for 2026/27; without it the first one. */
  academic?: number;
};
/** Requirements for the timetable, typed in by the person who arranges it. */
export type Needs = {
  /** Minutes of one teaching hour. */
  unit: number;
  /** Minutes of the meal break; null is not checked. */
  meal: number | null;
  courses: Course[];
  /** People in a group. */
  groups: Record<string, number>;
  /** Seats of a room and the only type of classes it is for. */
  seats: Record<string, { seats?: number; type?: string }>;
};
export interface CampusData {
  /** Who arranges which year of studies. */
  years?: Coordinator[];
  /** This person arranges the whole timetable. */
  whole?: boolean;
  needs?: Needs;
  schema: number;
  events: Lesson[];
  changes: Notice[];
  jobs: Job[];
  joined: (string | number)[];
  read: number[];
  studentGroup?: string;
  /** What each own account chose; the demo roles use the fields above. */
  people?: Record<
    string,
    {
      joined: (string | number)[];
      read: number;
      seen: number[];
      muted?: boolean;
    }
  >;
  version?: number;
  catalogs?: Record<string, string[]>;
  muted?: Record<number, boolean>;
  seen?: number[][];
  audit?: { action: string; detail?: string; user: string; at: number }[];
  terms?: { name: string; from: string; to: string }[];
  locations?: Record<
    number,
    {
      number: string;
      address: string;
      verified: boolean;
      access: string;
      floor: string;
      notes: string;
      entrance: string;
    }
  >;
}
