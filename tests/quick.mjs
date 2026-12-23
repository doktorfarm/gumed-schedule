import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
// The short changes "Change room", "Move" and "Cancel", and the assistant's
// answers as cards.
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
  const saved = () => p.evaluate(() => JSON.parse(localStorage.campus));
  const find = async (id) => (await saved()).events.find((e) => e.id === id);
  const value = (name) => p.inputValue(`dialog[open] [name=${name}]`);
  const set = (name, v) => p.fill(`dialog[open] [name=${name}]`, v);
  const send = () => p.click("dialog[open] form .primary");
  const say = async (text) => {
    await click("Assistant");
    await p.fill(".companion form input", text);
    await p.click(".companion form .primary");
  };
  const action = async (kind, id) => {
    await click("Home");
    await p.locator('.nextUp [data-a^="event:"]').click();
    if (id) assert.ok(await p.isVisible(`[data-a="${kind}:${id}"]`));
    await p.locator(`dialog[open] [data-a^="${kind}:"]`).click();
  };
  await start("1");
  const mine = (await saved()).events
    .filter((e) => e.teacher === "Dr. Marek Nowak" && e.date >= "2026-12-22")
    .sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start));
  const first = mine[0];

  // A room: only free ones publish at once; a reason takes one press.
  await action("room", first.id);
  assert.equal(
    await p.locator("dialog[open] :is(input, select):visible").count(),
    4 + 1 + 1, // Rooms, the series box and the reason.
  );
  assert.equal(
    await p.locator(`.roomChoice [value="${first.place}"]`).count(),
    0,
  );
  await send();
  assert.ok(await p.isVisible(".roomChoice"), "a room must be chosen");
  await p.locator(".roomChoice label").first().click();
  await p.locator(".conflictCheck").getByText("Brak konfliktów").waitFor();
  const target = await p.locator(".roomChoice :checked").inputValue();
  await p.locator(".reasons button").first().click();
  await send();
  assert.match(await p.innerText("dialog[open]"), /Zmiana jest już w planie/);
  assert.equal((await find(first.id)).place, target);
  // The stored reason is the common one, so it is shown in both languages.
  assert.equal((await saved()).changes[0].reason, "Room maintenance");
  await click("undo:0");
  assert.equal((await find(first.id)).place, first.place);

  // Moving keeps the length; a conflict offers free times that fill the form.
  await action("move");
  await send();
  assert.equal(await value("Reason"), "");
  await set("Reason", "Test");
  await send();
  assert.match(await p.innerText(".formError"), /co najmniej jedno pole/);
  await set("From", "10:00");
  assert.equal(await value("To"), "11:30");
  await p.locator(".conflictCheck .danger").first().waitFor();
  assert.match(await p.innerText("dialog[open] form .primary"), /uzgodnienia/);
  await p.locator(".free").last().locator("button").first().click();
  await p.locator(".conflictCheck").getByText("Brak konfliktów").waitFor();
  const [date, from, to] = [
    await value("Date"),
    await value("From"),
    await value("To"),
  ];
  await send();
  let now = await find(first.id);
  assert.deepEqual([now.date, now.start, now.end], [date, from, to]);
  await click("undo:0");

  // A series: this class and the later ones, never the past ones.
  const series = (await saved()).events.filter(
    (e) => e.series === first.series,
  );
  assert.ok(series.some((e) => e.date < first.date));
  await action("cancel");
  await p.check("dialog[open] [name=series]");
  await p.locator(".reasons button").first().click();
  assert.equal(await p.innerText("dialog[open] form .primary"), "Odwołaj");
  await send();
  for (const { id, date } of series)
    assert.equal(!!(await find(id)).cancelled, date >= first.date, date);
  // A cancelled class keeps only the full form, where it can be restored.
  await click("close");
  await click("Calendar");
  await click("event:" + first.id);
  assert.equal(await p.locator("dialog[open] .quick").count(), 0);
  assert.ok(await p.isVisible(`[data-a="edit:${first.id}"]`));
  await click("close");
  await click("Requests");
  await click("job:0");
  await click("undo:0");
  assert.equal(!!(await find(first.id)).cancelled, false);

  // Commands open the same short forms.
  await say("Zmień salę anatomii na 312");
  assert.equal(
    await p.locator(".roomChoice :checked").inputValue(),
    "Hospital A",
  );
  assert.equal(await p.locator("dialog[open] [name=Name]").count(), 0);
  await click("close");
  await say("Odwołaj anatomię");
  assert.equal(
    await p.locator("dialog[open] #quick").getAttribute("data-kind"),
    "cancel",
  );
  await click("close");

  // Answers are cards under their day; pressing one opens the class.
  await say("co mam dzisiaj");
  const answer = p.locator("[role=log] > div").last();
  assert.match(await answer.locator("h3").innerText(), /^wtorek, 22 grudnia$/i);
  const own = mine.filter((e) => e.date === "2026-12-22").length;
  assert.equal(await answer.locator(".event").count(), own);
  assert.ok(await answer.locator(".plate").first().isVisible());
  await answer.locator(".event").first().click();
  assert.ok(await p.isVisible("dialog[open] .quick"));
  await click("close");
  await say("co mam 2027-06-07");
  assert.match(
    await p.locator("[role=log] > div").last().innerText(),
    /Brak zajęć tego dnia/,
  );

  // An administrator saves a draft; a student cannot change anything.
  await start("2");
  await click("Calendar");
  await click("event:" + first.id);
  await click("cancel:" + first.id);
  await set("Reason", "Test");
  assert.equal(await p.innerText("dialog[open] form .primary"), "Zapisz szkic");
  await send();
  assert.equal(!!(await find(first.id)).cancelled, false);
  await click("publish:0");
  assert.equal((await find(first.id)).cancelled, true);
  await start("0");
  await p.locator(".white").click();
  assert.equal(await p.locator("dialog[open] .quick").count(), 0);
  assert.deepEqual(errors, []);
  console.log("Short changes, series, commands and answer cards OK");
} finally {
  await b.close();
}
