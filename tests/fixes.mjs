import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const browser = await launch();
// These tests stop the clock, which would also stop the animations.
try {
  const context = await browser.newContext({
    reducedMotion: "reduce",
    timezoneId: "Asia/Tokyo",
  });
  const p = await context.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(12000);
  await p.clock.setFixedTime(new Date("2026-12-21T07:15Z"));
  await p.goto(process.env.TEST_URL);
  const load = async (campus, role) => {
    await p.evaluate(
      ([campus, role]) => {
        localStorage.campus = campus;
        localStorage.language = "0";
        sessionStorage.demo = role;
      },
      [campus, String(role)],
    );
    await p.goto(process.env.TEST_URL);
    await p.waitForSelector(".workspace");
  };
  const click = (a) => p.locator(`[data-a="${a}"]:visible`).first().click();
  const saved = () => p.evaluate(() => JSON.parse(localStorage.campus));

  // Damaged storage must not leave the app on a blank page.
  for (const damaged of ["{broken", "5", '{"schema":2}']) {
    await load(damaged, 0);
    assert.ok((await saved()).events.length > 0);
    assert.equal(
      await p.evaluate(() => localStorage["campus-damaged"]),
      damaged,
    );
  }

  // Changing the room of several classes must keep each one's cancelled state.
  const base = {
    type: "Lecture",
    date: "2026-12-21",
    group: "M2",
    teacher: "Dr. Marek Nowak",
    place: "Collegium A",
    async: false,
    series: null,
    done: false,
  };
  const events = [
    { ...base, id: 1, name: "One", start: "09:00", end: "10:00" },
    {
      ...base,
      id: 2,
      name: "Two",
      start: "11:00",
      end: "12:00",
      cancelled: true,
    },
    {
      ...base,
      id: 3,
      name: "Old",
      date: "2026-12-14",
      start: "09:00",
      end: "10:00",
      done: true,
    },
  ];
  const change = { before: events[0], after: events[0], reason: "Demo" };
  await load(
    JSON.stringify({
      schema: 2,
      events,
      // 08:00 in Gdańsk is already 16:00 in Tokyo.
      changes: [{ ...change, stamp: Date.parse("2026-12-21T07:00Z") }],
      jobs: [],
      joined: [],
      read: [0, 0, 0],
    }),
    2,
  );
  await click("Calendar");
  await click("mode:Agenda");
  await p.check("[data-id='1']");
  await p.check("[data-id='2']");
  await click("bulk");
  await p.selectOption("dialog [name=Location]", "Library");
  await p.fill("dialog [name=Reason]", "Move");
  await p.click("dialog form button.primary");
  await click("publish:0");
  let data = await saved();
  const find = (id) => data.events.find((e) => e.id === id);
  assert.equal(find(1).place, "Library");
  assert.equal(!!find(1).cancelled, false);
  assert.equal(find(2).place, "Library");
  assert.equal(find(2).cancelled, true);

  // A form problem keeps the form open; other tabs' settings do too.
  await click("Calendar");
  await click("event:1");
  await click("edit:1");
  await p.fill("dialog [name=Reason]", "Nothing");
  await p.click("dialog form button.primary");
  await p.waitForSelector("dialog .formError");
  assert.equal(await p.inputValue("dialog [name=Reason]"), "Nothing");
  const other = await context.newPage();
  await other.goto(process.env.TEST_URL);
  await other.evaluate(() => (localStorage.voice = "yes"));
  await p.waitForTimeout(300);
  assert.equal(await p.locator("dialog[open]").count(), 1);
  await other.close();

  // A completed class moved into the future is planned again.
  await click("close");
  await click("discard");
  await click("search");
  await p.fill("dialog input", "Old");
  await p.locator('#results > [data-a="event:3"]').first().click();
  await click("edit:3");
  await p.fill("dialog [name=Date]", "2026-12-23");
  await p.fill("dialog [name=Reason]", "Again");
  await p.click("dialog form button.primary");
  await click("publish:0");
  data = await saved();
  assert.equal(find(3).done, false);

  await click("Notifications");
  assert.match(await p.innerText("main"), /08:00/);

  await click("Reports");
  const waiting = p.waitForEvent("download");
  await click("csv");
  const csv = readFileSync(await (await waiting).path());
  assert.deepEqual([...csv.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  assert.deepEqual(errors, []);

  // The demo data must never announce a change that changed nothing.
  for (let day = 21; day < 28; day++) {
    await p.clock.setFixedTime(new Date(`2026-12-${day}T07:15Z`));
    await load("", 0);
    for (const { before, after } of (await saved()).changes)
      assert.notDeepEqual(before, after);
  }
  console.log("Regression checks OK");
} finally {
  await browser.close();
}
