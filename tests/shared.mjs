import { launch } from "./browser.mjs";
import { accountServer, staffCode } from "./lib/supabase.mjs";
import { seed } from "../demo.ts";
import assert from "node:assert/strict";
// The shared plan: first the rules of the database, then two devices.
const now = "2026-12-22T07:15Z";
const lessons = seed("2026-12-22").events;
const server = accountServer({ now, lessons });
const db = await server.open();
const person = async (n, role, teacher = "") => {
  const id = "00000000-0000-4000-8000-00000000000" + n;
  await db.query("insert into auth.users values ($1, $2, $3)", [
    id,
    n + "@example.com",
    JSON.stringify({ name: "Osoba " + n, role, teacher, group: "M2/A/1" }),
  ]);
  return id;
};
const student = await person(1, 0),
  nowak = await person(2, 1, "Dr. Marek Nowak"),
  lis = await person(3, 1, "Dr. Julia Lis"),
  admin = await person(4, 1);
await db.query("update public.profiles set role = 2 where id = $1", [admin]);
const rpc = async (id, name, args = {}) => {
  const keys = Object.keys(args);
  const [row] = await server.as(
    id,
    `select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`)}) as x`,
    Object.values(args).map((x) =>
      x && typeof x === "object" && name !== "merge_drafts"
        ? JSON.stringify(x)
        : x,
    ),
  );
  return row.x;
};
const plan = (id) => rpc(id, "campus");
const propose = (id, ...items) => rpc(id, "propose", { given: items });
const decide = (id, request, step) => rpc(id, "decide", { request, step });
const status = async (id, request) =>
  (await plan(id)).jobs.find((j) => j.id === request)?.status;
const refused = (work, message) => assert.rejects(work, { message });
const lesson = (x) => ({
  id: 5000,
  name: "Nowe",
  date: "2026-12-23",
  start: "19:00",
  end: "20:00",
  place: "Library",
  teacher: "Dr. Marek Nowak",
  group: "M3",
  type: "Lecture",
  async: false,
  ...x,
});
const change = (after, before = null) => ({ before, after, reason: "Test" });

// Nobody reads or writes without an account, and tables take no direct writes.
await assert.rejects(server.as(null, "select * from public.lessons"));
await assert.rejects(rpc(null, "campus"));
for (const sql of [
  "update public.lessons set data = '{}'",
  "delete from public.changes",
  "select author from public.changes",
  "insert into public.requests (items, status, author, sent_by, who) values ('[]', 'Approved', 2, auth.uid(), 'x')",
  "update public.profiles set verified = true",
  "update public.profiles set role = 2",
  "select * from private.staff_code",
  "select private.publish(1, null)",
])
  await assert.rejects(server.as(lis, sql), { code: "42501" }, sql);
// Without the code an employee only reads; a student never gets further.
await refused(propose(nowak, change(lesson())), "Staff code needed");
const give = (id, code) => rpc(id, "confirm_staff", { code });
assert.equal(await give(nowak, "guess"), "Wrong staff code");
for (const id of [nowak, lis, student])
  assert.equal(await give(id, " " + staffCode.toLowerCase()), null);
await refused(propose(student, change(lesson())), "Staff code needed");
await refused(rpc(nowak, "save_settings", { given: {} }), "Whole plan needed");
await refused(rpc(nowak, "complete_class", { lesson: 1 }), "Not your year");

// A free slot goes in at once and everybody is told; the author can undo it.
const first = await propose(nowak, change(lesson()));
let seen = await plan(student);
assert.equal(seen.events.find((e) => e.id === 5000).revision, 1);
assert.equal(seen.changes[0].after.name, "Nowe");
assert.deepEqual(seen.jobs, []);
assert.equal(await rpc(student, "campus", { known: seen.version }), null);
assert.equal(await status(lis, first), undefined);
await refused(decide(lis, first, "undo"), "Outdated");
// The same slot is taken now, also for a person who has not seen it yet.
const second = await propose(
  lis,
  change(lesson({ id: 5001, teacher: "Dr. Julia Lis", group: "M5" })),
);
assert.equal(await status(lis, second), "Pending");
await refused(decide(lis, second, "publish"), "Has conflict");
await refused(decide(nowak, second, "withdraw"), "Outdated");
await decide(nowak, first, "undo");
assert.equal(
  (await plan(student)).events.find((e) => e.id === 5000).cancelled,
  true,
);
await decide(lis, second, "publish");
assert.equal(await status(admin, second), "Approved");
await refused(decide(nowak, first, "undo"), "Outdated");
// Other lecturers' classes, old copies, reused numbers and bad values.
const foreign = lessons.find((e) => e.teacher === "Dr. Julia Lis");
await refused(
  propose(nowak, change({ ...foreign, start: "07:00" }, foreign)),
  "Series problem",
);
await refused(
  propose(lis, change({ ...foreign, notes: "x" }, { ...foreign, notes: "y" })),
  "Outdated",
);
await refused(propose(lis, change(foreign)), "Outdated");
for (const bad of [
  { url: "javascript:alert(1)" },
  { registration: "javascript:alert(1)" },
  { date: "2026-02-31" },
  { start: "20:00" },
  { name: "" },
  { extra: [{}] },
  { id: "1" },
])
  await refused(
    propose(nowak, change(lesson({ id: 5002, ...bad }))),
    "Invalid change",
  );
// Two people save the same free room at the same moment: one gets it.
const race = await Promise.all([
  propose(nowak, change(lesson({ id: 5003, start: "06:00", end: "07:00" }))),
  propose(
    lis,
    change(
      lesson({
        id: 5004,
        start: "06:30",
        end: "07:30",
        teacher: "Dr. Julia Lis",
        group: "M6",
      }),
    ),
  ),
]);
assert.deepEqual(
  [await status(nowak, race[0]), await status(lis, race[1])].sort(),
  ["Approved", "Pending"],
);
// The administrator sees all requests, saves drafts and publishes them.
const drafts = [];
for (const [i, date] of ["2027-03-01", "2027-03-02"].entries())
  drafts.push(await propose(admin, change(lesson({ id: 5010 + i, date }))));
const merged = await rpc(admin, "merge_drafts", { requests: drafts });
await decide(admin, merged, "publish");
assert.equal((await plan(admin)).jobs[0].items.length, 2);
await decide(admin, race[1], "reject");
assert.equal(await status(lis, race[1]), "Rejected");
await rpc(admin, "complete_class", { lesson: 5010 });
await rpc(admin, "save_settings", { given: { terms: [] } });
assert.deepEqual((await plan(student)).settings, { terms: [] });
// A year coordinator arranges only confirmed years; own classes elsewhere keep
// the usual rule.
const anna = await person(5, 1, "Prof. Adam Kowal");
await give(anna, staffCode);
const other = lesson({ id: 5020, date: "2027-03-03" });
const save = (id, ...items) =>
  rpc(id, "propose", { given: items, draft: true });
const years = (id, academic, ...given) =>
  rpc(id, "set_years", { academic, given });
const track = (person, program, year, on = true) => ({
  person,
  program,
  year,
  on,
});
await refused(save(anna, change(other)), "Not your year");
await refused(propose(anna, change(other)), "Series problem");
assert.equal((await plan(anna)).jobs.length, 0);
for (const id of [student, anna, nowak]) {
  await refused(years(id, 2026, track(anna, "PL", 3)), "Whole plan needed");
  await refused(rpc(id, "staff_list"), "Whole plan needed");
  await refused(
    rpc(id, "set_whole", { person: id, given: true }),
    "Whole plan needed",
  );
}
for (const sql of [
  "select * from private.coordinators",
  "update public.profiles set planner = true",
  "update public.requests set agreed = array[auth.uid()]",
])
  await assert.rejects(server.as(anna, sql), { code: "42501" }, sql);
for (const [academic, x] of [
  [2025, track(anna, "PL", 3)],
  [2028, track(anna, "PL", 3)],
  [2026, track(anna, "DE", 3)],
  [2026, track(anna, "PL", 7)],
  [2026, track(anna, "PL", 1.5)],
  [2026, track("x", "PL", 3)],
  [2026, { ...track(anna, "PL", 3), on: "yes" }],
])
  await refused(years(admin, academic, x), "Invalid change");
await refused(years(admin, 2026), "Invalid change");
await refused(years(admin, 2026, track(student, "PL", 3)), "Staff code needed");
await years(admin, 2026, track(anna, "PL", 3), track(anna, "PL", 3));
assert.deepEqual((await plan(anna)).years, [
  {
    person: anna,
    name: "Prof. Adam Kowal",
    program: "PL",
    year: 3,
    academic: 2026,
  },
]);
assert.deepEqual((await plan(student)).years, []);
const draft = await save(anna, change(other));
assert.equal(await status(anna, draft), "Draft");
assert.equal(await status(nowak, draft), undefined);
await refused(decide(nowak, draft, "publish"), "Outdated");
await decide(anna, draft, "publish");
assert.ok((await plan(student)).events.some((e) => e.id === 5020));
const own = lesson({
  id: 5021,
  date: "2027-03-04",
  teacher: "Prof. Adam Kowal",
  group: "M5",
});
assert.equal(await status(anna, await propose(anna, change(own))), "Approved");
// The groups and the date count, not the labels of a class.
for (const x of [
  { group: "M5", year: "3", program: "PL" },
  { group: "M3/EN" },
  { group: "M33" },
  { group: "Wszyscy" },
  { date: "2026-09-30" },
  { date: "2027-10-01" },
])
  await refused(
    save(anna, change(lesson({ id: 5022, date: "2027-03-05", ...x }))),
    "Not your year",
  );
await refused(
  save(
    anna,
    change(lesson({ id: 5022, date: "2027-03-05" })),
    change(
      lesson({
        id: 5023,
        date: "2027-03-05",
        start: "07:00",
        end: "08:00",
        group: "M5",
      }),
    ),
  ),
  "Not your year",
);
// Classes of two years need both coordinators, whoever sends them.
const both = await save(
  anna,
  change(
    lesson({ id: 5024, date: "2027-03-08", group: "M3/A", extra: ["M4/EN"] }),
  ),
);
await decide(anna, both, "publish");
await decide(anna, both, "publish");
assert.equal(await status(anna, both), "Draft");
assert.deepEqual((await plan(anna)).jobs.find((j) => j.id === both).agreed, [
  anna,
]);
assert.equal(await status(lis, both), undefined);
await years(admin, 2026, track(lis, "EN", 4));
assert.equal(await status(lis, both), "Draft");
await decide(lis, both, "publish");
assert.equal(await status(lis, both), "Approved");
await refused(decide(anna, both, "undo"), "Series problem");
await refused(rpc(anna, "complete_class", { lesson: 5024 }), "Not your year");
await rpc(anna, "complete_class", { lesson: 5020 });
await refused(rpc(anna, "complete_class", { lesson: 99999 }), "Not your year");
// Taking over a class of another year needs that year as well.
const taken = lesson({ id: 5025, date: "2027-03-09", group: "M5" });
await decide(admin, await save(admin, change(taken)), "publish");
const moved = (await plan(anna)).events.find((e) => e.id === 5025);
const steal = await save(anna, change({ ...moved, group: "M3" }, moved));
await decide(anna, steal, "publish");
assert.equal(await status(anna, steal), "Draft");
await decide(anna, steal, "reject");
// A conflict of another lecturer in this year waits for the coordinator.
const clash = await propose(
  nowak,
  change(
    lesson({ id: 5026, date: "2027-03-08", start: "19:30", end: "20:30" }),
  ),
);
assert.equal(await status(anna, clash), "Pending");
assert.equal(await status(lis, clash), undefined);
await refused(decide(lis, clash, "reject"), "Outdated");
await refused(decide(anna, clash, "publish"), "Has conflict");
await decide(anna, clash, "reject");
assert.equal(await status(nowak, clash), "Rejected");
// Drafts of other years stay out of reach when merged.
const mixed = [
  await save(admin, change(lesson({ id: 5027, date: "2027-03-10" }))),
  await save(
    admin,
    change(lesson({ id: 5028, date: "2027-03-11", group: "M5" })),
  ),
];
await refused(rpc(anna, "merge_drafts", { requests: mixed }), "Not your year");
// Requirements: only own years change, everything else stays.
const course = (id, group, x) => ({
  id,
  name: "Kurs " + id,
  type: "Lecture",
  group,
  teacher: "Dr. Julia Lis",
  length: 90,
  hours: 30,
  ...x,
});
const kept = {
  unit: 45,
  meal: null,
  courses: [
    course(1, "M5"),
    course(2, "M3"),
    course(3, "M3", { academic: 2027 }),
  ],
  groups: { M5: 100, M3: 90 },
  seats: {},
};
await rpc(admin, "save_settings", { given: { terms: [], needs: kept } });
await rpc(anna, "save_settings", {
  given: {
    catalogs: { teachers: ["x"] },
    needs: {
      ...kept,
      unit: 60,
      courses: [
        course(2, "M3", { hours: 10 }),
        course(4, "M3"),
        course(5, "M5"),
      ],
      groups: { M5: 1, M3: 80, "M3/A": 20 },
    },
  },
});
assert.deepEqual((await plan(anna)).settings, {
  terms: [],
  needs: {
    ...kept,
    courses: [
      course(1, "M5"),
      course(3, "M3", { academic: 2027 }),
      course(2, "M3", { hours: 10 }),
      course(4, "M3"),
    ],
    groups: { M5: 100, M3: 80, "M3/A": 20 },
  },
});
await refused(
  rpc(anna, "save_settings", {
    given: { needs: { ...kept, courses: [course(1, "M3")] } },
  }),
  "Outdated",
);
await refused(
  rpc(admin, "save_settings", {
    given: {
      needs: { ...kept, courses: [course(1, "M3", { academic: 2026.5 })] },
    },
  }),
  "Invalid change",
);
// The right is taken back at once and ends by itself with September.
const later = await save(
  anna,
  change(lesson({ id: 5029, date: "2027-03-12" })),
);
const foreignNow = await save(
  anna,
  change(lesson({ id: 5037, date: "2027-03-18" })),
);
await decide(anna, foreignNow, "publish");
await years(admin, 2026, track(anna, "PL", 3, false));
await refused(decide(anna, later, "publish"), "Series problem");
await refused(decide(anna, foreignNow, "undo"), "Series problem");
await refused(save(anna, change({ ...other, id: 5030 })), "Not your year");
await refused(rpc(anna, "save_settings", { given: {} }), "Whole plan needed");
await years(admin, 2026, track(anna, "PL", 3));
await years(admin, 2027, track(nowak, "PL", 3));
await save(nowak, change(lesson({ id: 5031, date: "2027-10-04" })));
await refused(
  save(nowak, change(lesson({ id: 5032, date: "2027-03-15" }))),
  "Not your year",
);
const time = (at) => db.query("select set_config('test.now', $1, false)", [at]);
await time("2027-09-30T21:59Z");
await decide(anna, later, "publish");
await time("2027-09-30T22:00Z");
await refused(
  save(anna, change(lesson({ id: 5033, date: "2027-03-16" }))),
  "Not your year",
);
await time(now);
// The whole timetable is given by an administrator only, and by name.
await refused(
  rpc(admin, "set_whole", { person: student, given: true }),
  "Staff code needed",
);
await rpc(admin, "set_whole", { person: anna, given: true });
await years(anna, 2026, track(anna, "PL", 3, false));
await refused(
  rpc(anna, "set_whole", { person: nowak, given: true }),
  "Whole plan needed",
);
assert.equal(
  (await rpc(anna, "staff_list")).find((x) => x.id === anna).whole,
  true,
);
await decide(
  anna,
  await save(
    anna,
    change(lesson({ id: 5034, date: "2027-03-17", group: "M5" })),
  ),
  "publish",
);
await refused(
  server.as(anna, "update public.profiles set teacher = 'Dr. Julia Lis'"),
  "Lecturer settled",
);
await rpc(admin, "set_whole", { person: anna, given: false });
await refused(save(anna, change({ ...other, id: 5035 })), "Not your year");
// People who teach nothing have no lecturer, so they never take one.
for (const n of [8, 9]) {
  const id = await person(n, 1);
  assert.equal(await give(id, staffCode), null);
  await refused(propose(id, change(lesson({ id: 5036 }))), "Series problem");
}
// The code settles whose classes an employee changes: nobody becomes another
// lecturer afterwards, takes one that has an account, or hands a class over.
const become = (id, teacher) =>
  server.as(id, `update public.profiles set teacher = '${teacher}'`);
await refused(become(nowak, "Dr. Julia Lis"), "Lecturer settled");
await server.as(nowak, "update public.profiles set name = 'Marek'");
const copy = await person(6, 1, "Dr. Marek Nowak");
assert.equal(await give(copy, staffCode), "Lecturer taken");
await refused(propose(copy, change(lesson())), "Staff code needed");
await become(copy, "Dr. Ewa Wolna");
assert.equal(await give(copy, staffCode), null);
const mineNow = (await plan(nowak)).events.find(
  (e) => e.teacher === "Dr. Marek Nowak" && e.date > "2026-12-23",
);
await refused(
  propose(nowak, change({ ...mineNow, teacher: "Dr. Julia Lis" }, mineNow)),
  "Series problem",
);
// Five wrong codes an hour; then even the right one waits.
const guesser = await person(7, 1, "Dr. Jan Zgaduj");
const answers = [];
for (let i = 0; i < 6; i++) answers.push(await give(guesser, "guess" + i));
assert.deepEqual(answers, [
  ...Array(5).fill("Wrong staff code"),
  "Too many codes",
]);
assert.equal(await give(guesser, staffCode), "Too many codes");
await assert.rejects(server.as(guesser, "delete from private.wrong_codes"), {
  code: "42501",
});
await db.query(
  "update private.wrong_codes set stamp = stamp - interval '2 hours'",
);
assert.equal(await give(guesser, staffCode), null);
// Shared settings of a wrong shape would stop the app for everybody.
const needs = {
  unit: 45,
  meal: null,
  courses: [
    {
      id: 1,
      name: "Anatomia",
      type: "Lecture",
      group: "M2",
      teacher: "Dr. Julia Lis",
      length: 90,
      hours: 30,
    },
  ],
  groups: { "M2/A/1": 12 },
  seats: { Library: { type: "Lecture" }, "Collegium A": { seats: 20 } },
};
const settings = {
  catalogs: { teachers: ["Dr. Nowy"] },
  terms: [{ name: "Lato", from: "2027-03-01", to: "2027-09-30" }],
  locations: { 0: { number: "201", address: "", verified: true } },
  needs,
};
const configure = (given) => rpc(admin, "save_settings", { given });
await configure({ ...settings, other: 1 });
assert.deepEqual((await plan(student)).settings, settings);
for (const bad of [
  { catalogs: [] },
  { catalogs: { teachers: "x" } },
  { catalogs: { teachers: [{}] } },
  { catalogs: { teachers: [["x"]] } },
  { terms: {} },
  { terms: [{ name: "x", from: "x", to: "2027-01-01" }] },
  { terms: [null] },
  { locations: { 0: null } },
  { locations: { 0: { address: {} } } },
  { locations: { x: {} } },
  { needs: null },
  { needs: {} },
  { needs: { ...needs, unit: 0 } },
  { needs: { ...needs, courses: [{ ...needs.courses[0], length: 0 }] } },
  { needs: { ...needs, courses: [null] } },
  { needs: { ...needs, groups: { M2: "12" } } },
  { needs: { ...needs, seats: { Library: null } } },
])
  await refused(configure(bad), "Invalid change");
await configure({ terms: [] });
// Pictures are bitmaps only.
await assert.rejects(
  server.as(
    student,
    "update public.profiles set photo = 'data:image/svg+xml;base64,PHN2Zz4='",
  ),
  { code: "23514" },
);
await server.as(
  student,
  "update public.profiles set photo = 'data:image/jpeg;base64,/9j/4A=='",
);
// Choices are private; removing an account takes its requests along.
const mine = { joined: [7], read: 2, seen: [], muted: false };
await rpc(student, "save_choices", mine);
assert.deepEqual((await plan(student)).choices, mine);
assert.equal((await plan(nowak)).choices, null);
await rpc(lis, "delete_own_account");
assert.ok(!(await plan(admin)).jobs.some((j) => j.by === lis));
assert.ok((await plan(admin)).events.some((e) => e.id === 5001));

const b = await launch();
try {
  const errors = [];
  const device = async (name, email, role) => {
    const context = await b.newContext({
      reducedMotion: "reduce",
      locale: "pl-PL",
    });
    await server.serve(context);
    const p = await context.newPage();
    p.setDefaultTimeout(12000);
    p.on("pageerror", (e) => errors.push(e.message));
    await p.clock.setFixedTime(new Date(now));
    await p.goto(process.env.TEST_URL + "#signup");
    await p.fill("[name=name]", name);
    await p.fill("[name=email]", email);
    await p.fill("[name=password]", "long-enough");
    await p.locator("[name=role]").nth(role).check();
    if (role) await p.selectOption("[name=teacher]", "Dr. Marek Nowak");
    else await p.selectOption("[name=group]", "M2/A/1");
    await p.click(".enter");
    await p.waitForSelector(".workspace");
    return p;
  };
  const click = (p, a) => p.locator(`[data-a="${a}"]:visible`).first().click();
  const newest = (p) =>
    p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const teacher = await device("Marek", "marek@example.com", 1),
    pupil = await device("Ola", "ola@example.com", 0);
  const set = (name, value) =>
    teacher.fill(`dialog[open] [name="${name}"]`, value);
  const send = teacher.locator("dialog[open] form .primary");
  // The code is asked for once, right where it is needed.
  await click(teacher, "Calendar");
  await teacher.locator(".event:visible").first().waitFor();
  await click(teacher, "new");
  await set("Staff code", "nope");
  await send.click();
  await teacher.getByText("Ten kod jest nieprawidłowy").waitFor();
  // Somebody else already has the chosen lecturer, until the database says no.
  await set("Staff code", staffCode);
  await send.click();
  await teacher.getByText("Ten prowadzący ma już konto").waitFor();
  await db.query("update public.profiles set verified = false where id = $1", [
    nowak,
  ]);
  await send.click();
  await set("Name", "Wspólne zajęcia");
  await set("Date", "2026-12-24");
  await set("From", "17:30");
  await set("To", "18:30");
  await set("Reason", "Test");
  assert.equal(await send.innerText(), "Opublikuj zmianę");
  await send.click();
  await teacher.getByText("Zmiana jest już w planie").waitFor();
  // The student sees it on another device, in the plan and as a notification.
  await click(pupil, "Notifications");
  await newest(pupil);
  await pupil.locator(".note", { hasText: "Wspólne zajęcia" }).waitFor();
  await click(pupil, "Calendar");
  await pupil.locator(".event", { hasText: "Wspólne zajęcia" }).waitFor();
  // Taken back there, cancelled here.
  await click(teacher, "undo:0");
  await teacher.getByText("Cofnięto").first().waitFor();
  await click(pupil, "Notifications");
  await newest(pupil);
  await pupil.waitForFunction(() =>
    document.querySelector(".note")?.innerText.includes("Odwołan"),
  );
  await click(pupil, "note:0");
  await pupil.getByText("Powód: Cofnięto zmianę").waitFor();
  await click(pupil, "close");
  // An elective follows the person to another device.
  await click(pupil, "Profile");
  await click(pupil, "electives");
  await pupil.locator('[data-a^="join:"]').first().click();
  const id = [...server.users.values()].at(-1).id;
  for (let i = 0; i < 40 && !(await plan(id)).choices?.joined.length; i++)
    await pupil.waitForTimeout(100);
  assert.equal((await plan(id)).choices.joined.length, 1);
  // Without a connection the form stays open and says so.
  await click(teacher, "new");
  await set("Name", "Bez sieci");
  await set("Date", "2026-12-24");
  await set("From", "17:30");
  await set("To", "18:30");
  await set("Reason", "Test");
  server.offline = true;
  await send.click();
  await teacher.getByText("Brak połączenia z serwerem").waitFor();
  server.offline = false;
  await send.click();
  await teacher.getByText("Zmiana jest już w planie").waitFor();
  await click(teacher, "close");
  // A conflict sent anyway waits; a free time chosen on the list publishes it
  // and closes the old one.
  const waiting = async (name) => {
    await click(teacher, "new");
    await set("Name", name);
    await set("Date", "2026-12-24");
    await set("From", "17:30");
    await set("To", "18:30");
    await set("Reason", "Test");
    assert.equal(await send.innerText(), "Wyślij do uzgodnienia");
    await send.click();
    await teacher.getByText("Jeszcze nie w planie").last().waitFor();
    await click(teacher, "close");
  };
  const me = [...server.users.values()].at(-2).id;
  const solve = async (name) => {
    await teacher
      .locator(".row", { hasText: name })
      .locator('[data-a^="next:solve"]')
      .click();
    await teacher
      .locator("#solve fieldset")
      .last()
      .locator("label")
      .first()
      .click();
    await send.click();
    await teacher.getByText("Zmiana jest już w planie").waitFor();
    await click(teacher, "close");
    const { events, jobs } = await plan(me);
    assert.equal(events.filter((e) => e.name === name).length, 1);
    // The replaced one is closed on the server and gone from the list.
    const states = jobs
      .filter((j) => j.items[0].after.name === name)
      .map((j) => j.status);
    assert.equal(await teacher.locator(".row", { hasText: name }).count(), 1);
    return states;
  };
  await waiting("Moja kolizja");
  assert.deepEqual(await solve("Moja kolizja"), ["Approved", "Withdrawn"]);
  await waiting("Kolizja dla całego planu");
  // The confirmed coordinator of year 2 gets a second view by itself.
  await click(teacher, "Profile");
  await click(teacher, "Settings");
  assert.ok(await teacher.locator("[name=teacher]").isDisabled());
  await teacher.fill("[name=person]", "Marek Nowak");
  await teacher.click("#details .primary");
  await teacher.getByText("Zapisano").first().waitFor();
  await years(admin, 2026, track(me, "PL", 2));
  await newest(teacher);
  await teacher.waitForSelector("body.admin");
  await click(teacher, "Calendar");
  await teacher.getByRole("button", { name: "Plan roku 2 PL" }).waitFor();
  assert.equal(await teacher.locator('[data-a="Years"]').count(), 0);
  const foreignOne = lesson({
    id: 5100,
    name: "Zajęcia piątego roku",
    date: "2026-12-22",
    start: "17:00",
    end: "18:00",
    group: "M5/PL",
    teacher: "Dr. Julia Lis",
  });
  const sharedOne = { ...foreignOne, id: 5101, name: "Wspólny wykład" };
  Object.assign(sharedOne, {
    start: "19:15",
    end: "20:00",
    group: "M2",
    extra: ["M5/PL"],
  });
  await decide(admin, await save(admin, change(foreignOne)), "publish");
  const joint = await save(admin, change(sharedOne));
  await newest(teacher);
  // Only the own year is shown at first; other years can be looked at.
  await click(teacher, "mode:Day");
  await teacher.locator(".timetable .event").first().waitFor();
  assert.equal(
    await teacher.locator(".event", { hasText: "piątego roku" }).count(),
    0,
  );
  await teacher.locator(".filters > summary").click();
  await click(teacher, "clearFilters");
  const alien = teacher.locator(".event", { hasText: "piątego roku" });
  await alien.click();
  await teacher.getByText("Tylko podgląd. Rok 5 PL: brak opiekuna.").waitFor();
  assert.equal(
    await teacher.locator('dialog[open] [data-a^="edit:"]').count(),
    0,
  );
  await click(teacher, "close");
  // A lecture for two years waits for the other coordinator.
  await click(teacher, "Requests");
  await teacher
    .locator(".row", { hasText: "Wspólny wykład" })
    .getByRole("button", { name: "Zgadzam się" })
    .click();
  await teacher
    .locator("dialog[open]")
    .getByText("Brakuje zgody: Rok 5 PL")
    .waitFor();
  assert.equal(await status(me, joint), "Draft");
  await click(teacher, "close");
  await decide(admin, joint, "reject");
  // The whole timetable is given by an administrator and counts at once.
  await years(admin, 2026, track(me, "PL", 2, false));
  await rpc(admin, "set_whole", { person: me, given: true });
  await newest(teacher);
  await click(teacher, "Calendar");
  await teacher
    .locator('[data-a="scope:all"][aria-pressed="true"]', {
      hasText: "Cały plan",
    })
    .waitFor();
  // The people of this year are confirmed on their own page.
  await click(teacher, "Years");
  await teacher.locator("#coordinator [name=person]").selectOption(me);
  await teacher.locator("#coordinator [name=study]").selectOption("4");
  await teacher.locator("#coordinator [name=program]").selectOption("EN");
  await teacher.locator("#coordinator .primary").click();
  await teacher
    .getByRole("button", { name: "Odbierz rok: dr Marek Nowak, rok 4 EN" })
    .waitFor();
  assert.equal((await plan(me)).years.at(-1).person, me);
  assert.equal(await teacher.locator("#whole").count(), 0);
  await teacher
    .getByRole("button", { name: /^Odbierz rok: .*rok 4 EN/ })
    .click();
  await teacher
    .getByRole("button", { name: /^Odbierz rok: .*rok 4 EN/ })
    .waitFor({ state: "detached" });
  await click(teacher, "Requests");
  assert.deepEqual(await solve("Kolizja dla całego planu"), [
    "Approved",
    "Rejected",
  ]);
  await click(teacher, "Calendar");
  await click(teacher, "new");
  await set("Name", "Od planisty");
  await set("Date", "2026-12-24");
  await set("From", "18:45");
  await set("To", "19:45");
  await set("Reason", "Test");
  assert.equal(await send.innerText(), "Zapisz szkic");
  await send.click();
  await teacher.locator('dialog[open] [data-a^="publish:"]').click();
  await click(pupil, "Notifications");
  await newest(pupil);
  await pupil.locator(".note", { hasText: "Od planisty" }).waitFor();
  await teacher.keyboard.press("Escape");
  // Arranging: requirements are kept on the server, the classes go as one draft.
  await click(teacher, "Calendar");
  await click(teacher, "mode:Arrange");
  await click(teacher, "next");
  await teacher.getByRole("button", { name: "Wpisz wymogi" }).click();
  await teacher.locator(".addCourse [name=total]").fill("3");
  await teacher.locator(".addCourse button").click();
  await teacher.locator(".tabs button", { hasText: "Do ułożenia" }).click();
  await teacher.locator("[data-course]").click();
  await teacher.locator(".chosen .free .outline").first().click();
  assert.equal(await teacher.locator(".arrange .status b").innerText(), "2");
  const lessonsBefore = (await plan(me)).events.length;
  await teacher.getByRole("button", { name: "Zapisz i przejdź" }).click();
  await teacher.locator('dialog[open] [data-a^="publish:"]').click();
  await teacher.getByText("Zmiana jest już w planie").waitFor();
  const arranged = await plan(me);
  assert.equal(arranged.settings.needs.courses.length, 1);
  assert.equal(arranged.events.length, lessonsBefore + 2);
  await teacher.keyboard.press("Escape");
  // On the shared plan a class moves in the week with the mouse as well.
  await click(teacher, "Calendar");
  await click(teacher, "mode:Week");
  const block = teacher.locator(".timetable .movable").first();
  await block.scrollIntoViewIfNeeded();
  const at = await block.boundingBox();
  await teacher.mouse.move(at.x + 20, at.y + 10);
  await teacher.mouse.down();
  await teacher.mouse.move(at.x + 24, at.y + 20);
  await teacher.mouse.move(at.x + 20, at.y + 54);
  await teacher.mouse.up();
  await teacher.locator(".moves .status b").waitFor();
  await teacher.getByRole("button", { name: "Odrzuć zmiany" }).click();
  // Own classes are one press away, and stay chosen after a reload.
  await click(teacher, "Calendar");
  await click(teacher, "scope:own");
  await teacher.reload();
  await click(teacher, "Calendar");
  await teacher.locator('[data-a="scope:own"][aria-pressed="true"]').waitFor();
  assert.equal(await teacher.locator('[data-a="Reports"]').count(), 0);
  // The demo stays in its own browser and never reaches the shared plan.
  const count = (await plan(student)).events.length;
  await click(teacher, "Profile");
  await click(teacher, "logout");
  await teacher.waitForSelector(".landing");
  assert.equal(
    await teacher.evaluate(() => localStorage.getItem("gumed-plan")),
    null,
  );
  await teacher.evaluate(() => (sessionStorage.demo = "1"));
  await teacher.goto(process.env.TEST_URL);
  await teacher.reload();
  await click(teacher, "Calendar");
  await click(teacher, "new");
  await set("Name", "Demo");
  await set("Date", "2026-12-24");
  await set("From", "17:30");
  await set("To", "18:30");
  await set("Reason", "Test");
  await send.click();
  await teacher.getByText("Zmiana jest już w planie").waitFor();
  assert.equal((await plan(student)).events.length, count);
  assert.deepEqual(errors, []);
  console.log("Server rules, staff code, two devices, electives, offline OK");
} finally {
  await b.close();
}
