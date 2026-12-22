import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
const browser = await launch();
// These tests stop the clock, which would also stop the animations.
try {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.setDefaultTimeout(15000);
  await page.clock.setFixedTime(new Date("2026-12-21T07:15Z"));
  await page.goto(process.env.TEST_URL || "http://localhost:5173");
  const event = {
    id: 104,
    name: "Fizjologia & <laboratorium>",
    type: "Laboratory",
    date: "2026-12-21",
    start: "10:00",
    end: "11:00",
    group: "M2/A",
    teacher: "Dr. Marek Nowak",
    place: "Collegium A",
    async: false,
    series: null,
  };
  const data = {
    schema: 2,
    events: [event],
    changes: [],
    read: [0, 0, 0],
    joined: [],
    jobs: [
      {
        status: "Pending",
        author: 1,
        items: [
          {
            before: event,
            after: { ...event, start: "10:15" },
            reason: "Test",
          },
        ],
      },
    ],
  };
  await page.evaluate((value) => {
    localStorage.campus = JSON.stringify(value);
    localStorage.language = "1";
    sessionStorage.demo = "0";
  }, data);
  await page.reload();
  assert.equal(await page.innerText(".hero h2"), event.name);
  const click = (key) =>
    page
      .locator('[data-a="' + key + '"]:visible')
      .first()
      .click();
  await click("Calendar");
  for (const mode of ["Week", "Month", "Agenda", "Day"]) {
    await click("mode:" + mode);
    assert.ok((await page.innerText("main")).includes(event.name), mode);
  }
  await click("event:104");
  await click("place:0:104");
  assert.match(await page.innerText("dialog"), /Collegium A/);
  await click("close");
  await click("Profile");
  await click("accounts");
  await click("role:2");
  await click("Requests");
  await click("job:0");
  assert.match(await page.innerText("dialog"), /10:15/);
  await click("close");
  assert.deepEqual(
    await page.evaluate(() => JSON.parse(localStorage.campus)),
    data,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Existing events, pending requests, calendar modes and nested dialogs OK",
  );
} finally {
  await browser.close();
}
