import type { CampusData, Lesson } from "./domain";
export const iso = (d: Date) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
export const dt = (d: string) => new Date(d + "T12:00"),
  add = (d: string, n: number) => {
    let a = dt(d);
    a.setDate(a.getDate() + n);
    return iso(a);
  },
  range = (n: number) => Array.from({ length: n }, (_, i) => i),
  monday = (d: string) => add(d, -((dt(d).getDay() + 6) % 7));
export const types = [
    "Lecture",
    "Laboratory",
    "Seminar",
    "Clinical class",
    "Elective",
    "Examination",
    "Practice",
    "Simulation",
    "Test",
    "Other",
  ],
  symbols = [
    "BookOpen",
    "Microscope",
    "Users",
    "Stethoscope",
    "GraduationCap",
    "ClipboardList",
    "BookOpen",
    "Stethoscope",
    "ClipboardList",
    "CalendarDays",
  ],
  places = [
    "Collegium A",
    "Biomedical Center",
    "Hospital A",
    "Hospital B",
    "Library",
  ],
  // The GUMed building each place stands for. The addresses come from gumed.edu.pl,
  // eduroam.mug.edu.pl and uck.pl, the positions from OpenStreetMap (December 2026).
  buildings = [
    {
      building: "Atheneum Gedanense Novum",
      address: "al. Zwycięstwa 41/42, Gdańsk",
      at: [54.36663, 18.63224],
    },
    {
      building: "Collegium Biomedicum",
      address: "ul. Dębinki 1, 80-211 Gdańsk",
      at: [54.36343, 18.62679],
    },
    {
      building: "Invasive Medicine Centre",
      address: "ul. Smoluchowskiego 17, 80-214 Gdańsk",
      at: [54.36518, 18.61987],
    },
    {
      building: "Non-Invasive Medicine Centre",
      address: "ul. Smoluchowskiego 17, 80-214 Gdańsk",
      at: [54.36581, 18.62179],
    },
    {
      building: "Main Library",
      address: "ul. Dębinki 1, 80-211 Gdańsk",
      at: [54.36399, 18.62828],
    },
  ] as { building: string; address: string; at: [number, number] }[],
  rooms = ["201", "104", "312", "208", "105"],
  teachers = ["Dr. Marek Nowak", "Dr. Julia Lis", "Prof. Adam Kowal"],
  years = ["1", "2", "3", "4", "5", "6"],
  groups = [
    "M2",
    "M2/A",
    "M2/A/1",
    "M2/A/2",
    "M2/B",
    ...years.flatMap((y) => [
      "M" + y + "/EN",
      ...(y === "2" ? [] : ["M" + y + "/PL"]),
    ]),
  ],
  roles = ["Student", "Employee", "Administrator"],
  names = ["Anna Kowalska", "Marek Nowak", "Ewa Lis"];
export function seed(today: string): CampusData {
  let events: Lesson[] = [];
  for (let n = -7; n < 28; n++) {
    if (n && dt(add(today, n)).getDay() % 6 === 0) continue;
    let titles = [
      "Human Anatomy",
      "Biochemistry",
      "Medical Physiology",
      "Internal Medicine",
      "Medical Ethics",
      "Histology",
    ];
    for (let j of n === 0 ? [0, 1, 2, 3] : [0, 1, 2]) {
      let k = n % 7 === 0 ? j : (Math.abs(n) + j) % 6;
      events.push({
        id: events.length + 1,
        name: titles[k],
        type: types[k],
        date: add(today, n),
        start: ["09:00", "11:00", "13:30", "15:30"][j],
        end: ["10:30", "12:30", "15:00", "17:00"][j],
        place: places[k % 5],
        teacher: teachers[j % 3],
        group: groups[j % 3],
        series: n % 7 === 0 ? j + 1 : null,
        done: n < 0,
        async: false,
      });
    }
  }
  let changes = events
    .filter((e) => e.date >= today)
    .slice(0, 6)
    .filter((_, i) => [0, 2, 4].includes(i))
    .map((e, i) => ({
      after: e,
      before:
        i === 1
          ? { ...e, start: "13:00", end: "14:30" }
          : {
              ...e,
              place: places[(places.indexOf(e.place) + 1) % places.length],
            },
      reason: i === 1 ? "Staff meeting" : "Room maintenance",
      stamp: Date.now() - (i + 1) * 3600000,
    }));
  for (let y = 1; y <= 6; y++)
    for (const track of ["PL", "EN"]) {
      if (y === 2 && track === "PL") continue;
      const id = events.length + 1;
      events.push({
        ...events[0],
        id,
        name: "Medicine " + y + " " + track,
        group: "M" + y + "/" + track,
        date: add(today, 7 + y + (track === "EN" ? 7 : 0)),
        start: "18:00",
        end: "19:30",
        series: null,
        done: false,
        cancelled: y === 6,
        teacher: teachers[2],
      });
    }
  const [sample, busy] = events.filter((e) => e.date === today);
  const jobs = [
    {
      status: "Pending",
      author: 1,
      items: [
        {
          before: sample,
          // The room is taken then, so this one waits for a decision.
          after: {
            ...sample,
            start: busy.start,
            end: busy.end,
            place: busy.place,
          },
          reason: "Demo",
        },
      ],
    },
    {
      status: "Draft",
      author: 2,
      items: [
        {
          before: null,
          after: { ...sample, id: 9901, series: null, name: "Demo" },
          reason: "Demo",
        },
      ],
    },
  ];
  return { schema: 2, events, changes, jobs, joined: [], read: [0, 0, 0] };
}
