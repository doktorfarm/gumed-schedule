import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
import { createServer } from "vite";
// What the assistant understands, then the way of a new class to the plan.
const vite = await createServer({
  root: new URL("../", import.meta.url).pathname,
  logLevel: "error",
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  appType: "custom",
  optimizeDeps: { noDiscovery: true },
});
const { understand } = await vite.ssrLoadModule("/commands.ts");
const { seed, places, rooms, teachers } = await vite.ssrLoadModule("/demo.ts");
await vite.close();
const today = "2026-12-22"; // Tuesday
const items = seed(today).events.sort((a, b) =>
  (a.date + a.start).localeCompare(b.date + b.start),
);
const read = (text) =>
  understand(text, {
    today,
    items,
    subjects: [...new Set(items.map((e) => e.name))],
    places,
    teachers,
    room: (i) => rooms[i],
    ahead: (e) => e.date + "T" + e.start > today + "T10:00",
  });
const has = (text, expected) => {
  const { draft } = read(text) || {};
  assert.ok(draft, text + ": " + JSON.stringify(read(text)));
  const flat = {
    action: draft.action,
    weekly: draft.weekly,
    of: items.find((e) => e.id === draft.id)?.name,
    on: items.find((e) => e.id === draft.id)?.date,
    ...draft.fields,
  };
  for (const [k, v] of Object.entries(expected))
    assert.equal(flat[k], v, text + ": " + k);
};
has("Dodaj biochemię jutro 10:00–11:30, sala 104", {
  action: "create",
  name: "Biochemistry",
  date: "2026-12-23",
  start: "10:00",
  end: "11:30",
  place: "Biomedical Center",
});
has(
  "utwórz egzamin z anatomii człowieka 8 stycznia o 9 w szpitalu B, grupa M2/B",
  {
    name: "Human Anatomy",
    type: "Examination",
    date: "2027-01-08",
    start: "09:00",
    end: "10:30",
    place: "Hospital B",
    group: "M2/B",
  },
);
has("dodaj choroby wewnętrzne 12.01 od 8 do 10 przez 5 tygodni", {
  name: "Internal Medicine",
  date: "2027-01-12",
  start: "08:00",
  end: "10:00",
  weekly: 5,
});
has("Dodaj seminarium z etyki lekarskiej w piątek o 13.15, 45 min", {
  name: "Medical Ethics",
  type: "Seminar",
  date: "2026-12-25",
  start: "13:15",
  end: "14:00",
});
has("add histology next monday 12-14 in the library with Kowal", {
  name: "Histology",
  date: "2026-12-28",
  start: "12:00",
  end: "14:00",
  place: "Library",
  teacher: "Prof. Adam Kowal",
});
has("dodaj coś jutro", { name: "", date: "2026-12-23" });
has("Przenieś fizjologię na piątek 12:00", {
  action: "change",
  of: "Medical Physiology",
  on: "2026-12-22",
  date: "2026-12-25",
  start: "12:00",
  end: "13:30",
});
has("przenieś jutrzejszą biochemię na czwartek", {
  of: "Biochemistry",
  on: "2026-12-23",
  date: "2026-12-24",
  start: undefined,
});
has("zmień salę biochemii na 208", {
  of: "Biochemistry",
  place: "Hospital B",
  date: undefined,
});
has("move histology to 2027-01-05 at 9:00", {
  of: "Histology",
  date: "2027-01-05",
  start: "09:00",
});
has("Odwołaj histologię w piątek", {
  action: "cancel",
  on: "2026-12-25",
  cancelled: true,
});
assert.deepEqual(read("Jak dodać zajęcia?"), { problem: "how" });
assert.deepEqual(read("odwołaj histologię w niedzielę"), { problem: "which" });
assert.deepEqual(read("przenieś biochemię"), { problem: "what" });
for (const question of [
  "Ostatnie zmiany",
  "gdzie mam następne zajęcia",
  "co mam jutro",
  "Czy coś się zmieniło?",
  "Jutro mam plan",
  "Jaki mam jutro plan",
  "plan na piątek",
  "Pokaż plan zajęć",
  "What is my plan tomorrow?",
  "Did anything change today?",
])
  assert.equal(read(question), null, question);

const b = await launch();
try {
  const p = await b.newPage({ reducedMotion: "reduce" });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(12000);
  await p.clock.setFixedTime(new Date("2026-12-22T07:15Z"));
  const start = async (role) => {
    await p.goto(process.env.TEST_URL);
    await p.evaluate((r) => (sessionStorage.demo = r), role);
    await p.goto(process.env.TEST_URL);
    await p.waitForSelector(".workspace");
  };
  const click = (a) => p.locator(`[data-a="${a}"]:visible`).first().click();
  const say = async (text) => {
    await click("Assistant");
    await p.fill(".companion form input", text);
    await p.click(".companion form .primary");
  };
  // An employee asks the assistant; nothing is saved before sending.
  await start("1");
  await say("Dodaj biochemię jutro 18:00–19:30, sala 104");
  assert.equal(await p.inputValue("dialog[open] [name=Name]"), "Biochemia");
  assert.equal(await p.inputValue("dialog[open] [name=Date]"), "2026-12-23");
  // Own classes only, so the form does not ask who teaches.
  assert.equal(await p.locator("dialog[open] [name=Lecturer]").count(), 0);
  const jobs = () =>
    p.evaluate(() => JSON.parse(localStorage.campus).jobs.length);
  const count = await jobs();
  await click("close");
  assert.equal(await jobs(), count);
  await p.getByRole("button", { name: "Otwórz formularz" }).click();
  await p.fill("dialog[open] [name=Reason]", "Zajęcia dodatkowe");
  await p.click("dialog[open] form .primary");
  assert.match(await p.innerText("dialog[open]"), /Zmiana jest już w planie/);
  assert.equal(await jobs(), count + 1);
  await click("close");
  // Every example offered to staff opens a form.
  await click("Assistant");
  for (const example of await p.locator(".examples button").allInnerTexts()) {
    await say(example);
    assert.ok(await p.isVisible("dialog[open] [name=Reason]"), example);
    await click("close");
  }
  // The plain button leads to the same form.
  await click("Calendar");
  await click("new");
  // An empty form starts at a free time.
  await p.locator(".conflictCheck").getByText("Brak konfliktów").waitFor();
  await click("close");
  // It is in the plan without anybody's approval.
  await click("Calendar");
  assert.match(await p.innerText(".timetable"), /18:00 – 19:30/);
  // Changing it by a command keeps its length.
  await say("przenieś biochemię z jutra na czwartek 18:15");
  assert.equal(await p.inputValue("dialog[open] [name=Date]"), "2026-12-24");
  await click("close");
  // A student is told who can do it.
  await start("0");
  await say("dodaj biochemię jutro");
  assert.equal(await p.locator("dialog[open]").count(), 0);
  assert.match(await p.innerText("[role=log]"), /pracownicy/);
  assert.equal(await p.locator('[data-a="new"]').count(), 0);
  // The word "plan" and the day in a question lead to the classes of that day.
  for (const [text, day] of [
    ["Jutro mam plan", /^środa, 23 grudnia/i],
    ["Jaki mam jutro plan", /^środa, 23 grudnia/i],
    ["co mam pojutrze", /^czwartek, 24 grudnia/i],
    ["jaki mam plan w piątek", /^piątek, 25 grudnia/i],
    ["Dzisiaj", /^wtorek, 22 grudnia/i],
  ]) {
    await say(text);
    const last = p.locator("[role=log] > div").last();
    assert.equal(await last.locator("b").first().innerText(), text);
    assert.match(await last.locator("h3").innerText(), day, text);
    assert.ok(await last.locator(".event").count(), text);
  }
  assert.deepEqual(errors, []);
  console.log("Commands, employee's new class and limits OK");
} finally {
  await b.close();
}
