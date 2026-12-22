import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
import { createServer } from "vite";
// The rules for conflicts, then every path to the plan that must follow them.
const vite = await createServer({
  root: new URL("../", import.meta.url).pathname,
  logLevel: "error",
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  appType: "custom",
  optimizeDeps: { noDiscovery: true },
});
const { conflict, conflictsOf, conflictsWaiting, freePlaces, freeTimes } =
  await vite.ssrLoadModule("/conflicts.ts");
await vite.close();
const base = {
  id: 1,
  name: "A",
  date: "2027-01-11",
  start: "10:00",
  end: "11:30",
  place: "Library",
  teacher: "X",
  group: "M2/A",
  type: "Lecture",
  async: false,
};
const apart = {
  ...base,
  id: 2,
  place: "Hospital A",
  teacher: "Y",
  group: "M3",
};
const kinds = (x) => {
  const c = conflict(base, { ...apart, ...x });
  return c && [c.place, c.teacher, c.groups.join()];
};
assert.equal(kinds({}), null);
assert.deepEqual(kinds({ place: "Library" }), [true, false, ""]);
assert.deepEqual(kinds({ teacher: "X" }), [false, true, ""]);
assert.deepEqual(kinds({ group: "M2" }), [false, false, "M2/A"]);
assert.deepEqual(kinds({ group: "M2/A/1" }), [false, false, "M2/A"]);
assert.deepEqual(kinds({ extra: ["M2/A"] }), [false, false, "M2/A"]);
assert.equal(kinds({ group: "M2/B" }), null);
assert.equal(kinds({ group: "M2/A", type: "Elective" }), null);
const same = { place: "Library", teacher: "X", group: "M2/A" };
// Classes may follow each other directly; one shared minute is a conflict.
assert.equal(kinds({ ...same, start: "11:30", end: "12:00" }), null);
assert.equal(kinds({ ...same, start: "09:00", end: "10:00" }), null);
assert.ok(kinds({ ...same, start: "11:29", end: "12:00" }));
assert.ok(kinds({ ...same, start: "10:15", end: "10:30" }));
for (const x of [{ cancelled: true }, { async: true }, { date: "2027-01-12" }])
  assert.equal(kinds({ ...same, ...x }), null);
const change = (after, before = null) => ({ before, after, reason: "" });
const other = { ...apart, place: "Library" };
// A moved class is compared in its new place only, and with the other changes.
assert.equal(
  conflictsOf([change({ ...base, start: "10:30" })], [base]).length,
  0,
);
assert.equal(conflictsOf([change(base), change(other)], []).length, 1);
assert.equal(conflictsOf([change(base)], [other]).length, 1);
// Requests nobody published yet, without repeating what the plan already shows.
const job = { items: [change(other)], status: "Pending" };
assert.equal(conflictsWaiting([change(base)], [], [job]).length, 1);
assert.equal(conflictsWaiting([change(base)], [other], [job]).length, 0);

// Free rooms and times: only those that really have no conflict.
const wanted = [change(base)];
assert.deepEqual(freePlaces(wanted, [other], ["Library", "Hospital A"]), [
  "Hospital A",
]);
const early = "2027-01-01T00:00";
assert.deepEqual(freeTimes(wanted, [other], early), [
  { date: base.date, start: "08:30", end: "10:00" },
  { date: base.date, start: "11:30", end: "13:00" },
  { date: base.date, start: "12:30", end: "14:00" },
]);
// A time that has passed is never offered.
assert.equal(freeTimes(wanted, [other], "2027-01-11T12:00")[0].start, "12:15");
// A full Friday leads to Monday.
const friday = { ...base, date: "2027-01-15" };
const full = { ...friday, id: 2, start: "07:00", end: "21:00" };
assert.equal(freeTimes([change(friday)], [full], early)[0].date, "2027-01-18");
// A series moves only to a time that is free in every week.
const series = [change(base), change({ ...base, id: 3, date: "2027-01-18" })];
const later = { ...full, id: 4, date: "2027-01-18", start: "11:30" };
assert.deepEqual(
  freeTimes(series, [other, later], early).map((x) => x.start),
  ["08:30"],
);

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
  const live = p.locator("dialog[open] .conflictCheck");
  const danger = live.locator(".danger");
  const set = (name, value) => p.fill(`dialog[open] [name=${name}]`, value);
  const place = (label) =>
    p.selectOption("dialog[open] [name=Location]", { label });
  // An employee's new class: the message follows every field.
  await start("1");
  await click("Calendar");
  await click("new");
  await set("Date", "2026-12-23");
  await set("From", "09:00");
  await set("To", "10:30");
  await danger.first().waitFor();
  assert.match(await live.innerText(), /Wspólne: .*dr Marek Nowak/);
  const send = p.locator("dialog[open] form .primary");
  assert.equal(await send.innerText(), "Wyślij do administratora");
  // One press fills in a free time, and the conflict is gone.
  await live.locator(".free").last().locator("button").first().click();
  await live.getByText("Brak konfliktów").waitFor();
  assert.notEqual(await p.inputValue("dialog[open] [name=From]"), "09:00");
  assert.equal(await send.innerText(), "Opublikuj zmianę");
  await set("From", "19:00");
  await set("To", "20:00");
  await live.getByText("Brak konfliktów").waitFor();
  assert.equal(await danger.count(), 0);
  // Reversed hours are reported by the form, not as a free slot.
  await set("To", "18:00");
  await p.waitForFunction(
    () => !document.querySelector("dialog[open] .conflictCheck").innerText,
  );
  await set("To", "20:00");
  await set("Name", "Pierwsze");
  await set("Reason", "Test");
  await send.click();
  // Nobody has to approve it: it is in the plan and in the notifications.
  const saved = () => p.evaluate(() => JSON.parse(localStorage.campus));
  const first = async () =>
    (await saved()).events.find((e) => e.name === "Pierwsze");
  assert.ok(await first());
  assert.equal((await saved()).changes[0].after.name, "Pierwsze");
  // Taken back, the new class is cancelled and students are told again.
  await click("undo:0");
  assert.equal((await first()).cancelled, true);
  assert.equal((await saved()).changes[0].reason, "Change undone");
  assert.match(await p.innerText("#requests .request"), /Cofnięto/);
  await click("job:0");
  assert.equal(await p.locator('[data-a="undo:0"]').count(), 0);
  await click("close");
  // The slot is free again; this one stays.
  await click("new");
  await set("Date", "2026-12-23");
  await set("From", "19:00");
  await set("To", "20:00");
  await set("Name", "Drugie");
  await set("Reason", "Test");
  await send.click();
  await click("close");
  // The form filled in by the assistant is checked as soon as it opens.
  await click("Assistant");
  await p.fill(
    ".companion form input",
    "Dodaj biochemię jutro 9:00–10:30, sala 104",
  );
  await p.click(".companion form .primary");
  await danger.first().waitFor();
  // Sent anyway, it is marked on the list, stays out of the plan and cannot be
  // published by anybody.
  const before = (await saved()).events.length;
  await set("Reason", "Test");
  await p.click("dialog[open] form .primary");
  await click("close");
  assert.match(
    await p.locator("#requests .request").first().innerText(),
    /Konflikt w planie/,
  );
  assert.equal((await saved()).events.length, before);
  await click("job:0");
  assert.equal(await p.locator('[data-a="publish:0"]').count(), 0);
  assert.ok(await p.isVisible('[data-a="withdraw:0"]'));
  await click("close");
  await start("2");
  await click("Requests");
  await click("job:0");
  assert.ok(await p.locator("dialog[open] .danger").count());
  assert.equal(await p.locator('[data-a="publish:0"]').count(), 0);
  await click("close");
  // A new class at the same time is told about the change that waits.
  await click("Calendar");
  await click("new");
  await set("Date", "2026-12-23");
  await set("From", "10:00");
  await set("To", "10:45");
  await live.getByText("w innej zmianie").waitFor();
  await click("close");
  // Its author takes it back.
  await start("1");
  await click("Requests");
  await click("job:0");
  await click("withdraw:0");
  assert.match(
    await p.locator("#requests .request").first().innerText(),
    /Wycofano/,
  );
  await start("2");
  await click("Calendar");
  // Editing an existing class: its own old time is not a conflict.
  await p.locator(".event:visible").first().click();
  await p.locator('[data-a^="edit:"]').click();
  await live.getByText("Brak konfliktów").waitFor();
  await set("Date", "2026-12-23");
  await set("From", "19:00");
  await set("To", "20:00");
  await place("Collegium A");
  await danger.getByText("Drugie").waitFor();
  await p.check("dialog[open] [name=cancelled]");
  await live.getByText("Brak konfliktów").waitFor();
  await click("close");
  await click("discard");
  // A week copied onto a week with classes.
  await p.click(".more summary");
  await click("copyWeek");
  await danger.first().waitFor();
  assert.match(await live.innerText(), /Pozostałe konflikty: \d+/);
  await set("Date", "2027-06-07");
  await live.getByText("Brak konfliktów").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Conflict rules, suggestions, live form, publishing, undo, assistant, copy OK",
  );
} finally {
  await b.close();
}
