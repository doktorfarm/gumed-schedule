import type { Lesson } from "../domain";
// Made-up data. Nothing here comes from the university: the hours, group sizes,
// rooms and seats are examples that can be changed in the "Wymogi" tab.
export type RoomKind =
  "wykładowa" | "seminaryjna" | "laboratorium" | "kliniczna";
export type Room = {
  place: string;
  number: string;
  /** Index of the building, the same order and colours as in the app. */
  building: number;
  kind: RoomKind;
  seats: number;
};
export type Course = {
  id: number;
  year: number;
  name: string;
  form: string;
  type: string;
  /** Who attends together: the whole year, a half of it or one group. */
  size: "year" | "half" | "group";
  kind: RoomKind;
  /** Teaching hours in the semester for one group. */
  hours: number;
  /** Length of one class in minutes. */
  length: number;
  teachers: string[];
};
export type Settings = {
  weeks: number;
  unit: number;
  group: number;
  meal: number;
  mealFrom: string;
  mealTo: string;
  travel: number;
};
/** One class of the typical week; without a date it still waits for a place. */
export type Item = Lesson & { course: number };
export type Plan = {
  items: Item[];
  courses: Course[];
  rooms: Room[];
  settings: Settings;
};
export const buildings = [
  "Collegium A",
  "Centrum Biomedyczne",
  "Szpital A",
  "Szpital B",
  "Biblioteka",
];
const room = (
  building: number,
  number: string,
  kind: RoomKind,
  seats: number,
): Room => ({
  place: buildings[building] + " " + number,
  number,
  building,
  kind,
  seats,
});
export const rooms = [
  room(0, "201", "wykładowa", 120),
  room(0, "14", "seminaryjna", 50),
  room(1, "104", "laboratorium", 26),
  room(1, "106", "laboratorium", 26),
  room(1, "110", "wykładowa", 110),
  room(2, "312", "kliniczna", 26),
  room(3, "208", "kliniczna", 20),
  room(4, "105", "seminaryjna", 60),
];
const course = (
  id: number,
  year: number,
  name: string,
  form: string,
  size: Course["size"],
  teachers: string[],
  length = 90,
): Course => ({
  id,
  year,
  name,
  form,
  size,
  length,
  teachers,
  type:
    { wykład: "Lecture", seminarium: "Seminar", klinika: "Clinical class" }[
      form
    ] || "Laboratory",
  kind:
    (
      {
        wykład: "wykładowa",
        seminarium: "seminaryjna",
        klinika: "kliniczna",
      } as Record<string, RoomKind>
    )[form] || "laboratorium",
  hours: length / 3,
});
const [nowak, lis, kowal, zajac, mazur, wilk, sowa, bak] = [
  "dr Marek Nowak",
  "dr Julia Lis",
  "prof. Adam Kowal",
  "dr Piotr Zając",
  "dr Ewa Mazur",
  "dr hab. Jan Wilk",
  "dr Anna Sowa",
  "dr Tomasz Bąk",
];
export const teachers = [nowak, lis, kowal, zajac, mazur, wilk, sowa, bak];
export const courses = [
  course(1, 1, "Anatomia człowieka", "wykład", "year", [nowak]),
  course(2, 1, "Anatomia człowieka", "ćwiczenia", "group", [nowak, zajac]),
  course(3, 1, "Histologia", "wykład", "year", [lis]),
  course(4, 1, "Histologia", "ćwiczenia", "group", [lis, mazur]),
  course(5, 1, "Etyka lekarska", "seminarium", "half", [bak]),
  course(6, 2, "Biochemia", "wykład", "year", [mazur]),
  course(7, 2, "Biochemia", "ćwiczenia", "group", [mazur, sowa]),
  course(8, 2, "Fizjologia", "wykład", "year", [wilk]),
  course(9, 2, "Fizjologia", "ćwiczenia", "group", [wilk, zajac]),
  course(10, 2, "Psychologia", "seminarium", "half", [bak]),
  course(11, 3, "Choroby wewnętrzne", "wykład", "year", [kowal]),
  course(12, 3, "Choroby wewnętrzne", "klinika", "group", [kowal, sowa], 135),
  course(13, 3, "Farmakologia", "wykład", "year", [sowa]),
  course(14, 3, "Farmakologia", "seminarium", "half", [zajac]),
];
export const settings: Settings = {
  weeks: 15,
  unit: 45,
  group: 24,
  meal: 30,
  mealFrom: "11:00",
  mealTo: "15:00",
  travel: 20,
};
export const groups = [1, 2, 3].flatMap((y) =>
  ["A/1", "A/2", "B/1", "B/2"].map((g) => `M${y}/${g}`),
);
/** The groups that need their own class in this course. */
export const attending = (c: Course) =>
  c.size === "year"
    ? ["M" + c.year]
    : c.size === "half"
      ? [`M${c.year}/A`, `M${c.year}/B`]
      : groups.filter((g) => g.startsWith("M" + c.year));
// A typical week. The dates only let the rules of the app compare the days.
export const days = [
  "2027-02-22",
  "2027-02-23",
  "2027-02-24",
  "2027-02-25",
  "2027-02-26",
];
export const dayNames = [
  "Poniedziałek",
  "Wtorek",
  "Środa",
  "Czwartek",
  "Piątek",
];
