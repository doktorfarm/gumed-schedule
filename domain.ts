import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
export const zone = "Europe/Warsaw";
export const now = () =>
  formatInTimeZone(new Date(), zone, "yyyy-MM-dd'T'HH:mm");
export interface Lesson {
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
  read() {
    return JSON.parse(localStorage.getItem("campus") || "null");
  },
  write(data: unknown) {
    localStorage.setItem("campus", JSON.stringify(data));
  },
};
export interface IdentityProvider {
  signIn(): Promise<{ userId: string; roles: string[] }>;
  signOut(): Promise<void>;
}
