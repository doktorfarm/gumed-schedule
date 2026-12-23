import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
// The calendar as a planner: the command field, the panel next to the week,
// counts over the days, lists of calendars, the cards of Start, grouped changes.
const b = await launch();
try {
  const errors = [];
  const start = async (
    role,
    page,
    viewport = { width: 1273, height: 1000 },
  ) => {
    const p = await b.newPage({ reducedMotion: "reduce", viewport });
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(6000);
    await p.clock.setFixedTime(new Date("2026-12-22T10:40Z"));
    await p.addInitScript((r) => (sessionStorage.demo ??= r), role);
    await p.goto(process.env.TEST_URL + "#/" + page);
    await p.waitForSelector(".workspace");
    return p;
  };
  const axe = async (p, name) => {
    if (!(await p.evaluate(() => "axe" in window)))
      await p.addScriptTag({
        path: new URL(import.meta.resolve("axe-core/axe.min.js")).pathname,
      });
    const { violations } = await p.evaluate(() => axe.run());
    assert.deepEqual(
      violations.map((v) => [v.id, v.nodes[0].html]),
      [],
      name,
    );
  };
  const fits = async (p, name) =>
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      name + " is not wider than the screen",
    );
  /** From the top of one element to a point, like a hand with a mouse. */
  const drag = async (p, from, x, y) => {
    await from.scrollIntoViewIfNeeded();
    const box = await from.boundingBox();
    await p.mouse.move(box.x + 20, box.y + 15);
    await p.mouse.down();
    await p.mouse.move(box.x + 30, box.y + 25);
    await p.mouse.move(x, y, { steps: 4 });
    await p.mouse.up();
  };

  const planner = async () => {
    const p = await start("2", "Calendar");
    const field = p.locator('[name="command"]'),
      options = p.locator("[data-option]"),
      card = (group) => p.locator(`[data-group="${group}"] .card`);

    // Every day says how much it holds, past hours are hatched.
    const heads = await p
      .locator(".timetableHead:not(.flexible) > div")
      .allInnerTexts();
    assert.equal(heads.length, 5);
    assert.match(heads[1], /4 zajęcia/);
    assert.ok((await p.locator(".column .idle").count()) > 1);
    assert.equal(await p.locator(".nowTime").innerText(), "11:40");
    await axe(p, "week with the panel");
    await fits(p, "week");

    // The command field stays clear of the panel, also on a tablet.
    for (const width of [1273, 1100, 1920, 800]) {
      await p.setViewportSize({ width, height: 1000 });
      const bar = await p.locator(".command").boundingBox(),
        tray = await p.locator(".tray").boundingBox();
      assert.ok(bar.x + bar.width <= tray.x, "field beside panel at " + width);
      assert.ok(bar.width > 250, "field is wide enough at " + width);
    }
    await p.setViewportSize({ width: 1273, height: 1000 });

    // "/" leads to the field. It finds rooms, days, classes and commands.
    await p.keyboard.press("/");
    assert.ok(await field.evaluate((x) => x === document.activeElement));
    await field.fill("wolna sala 14:00");
    const free = await options.allInnerTexts();
    assert.ok(free.some((x) => x.includes("Szpital B")));
    assert.ok(!free.some((x) => x.includes("312")), "312 is taken at 14:00");
    await axe(p, "command field");
    await field.fill("sala 208");
    assert.match(await options.first().innerText(), /Choroby wewnętrzne/);
    await field.fill("fizjologię");
    assert.match(await options.first().innerText(), /Fizjologia/);
    await field.fill("przenieś Fizjologię na czwartek");
    assert.match(await options.first().innerText(), /Przenieś: Fizjologia/);
    // The command only fills in the form; the person decides.
    const before = await p.evaluate(() => localStorage.campus);
    await field.press("Enter");
    assert.equal(
      await p.locator('dialog input[type="date"]').inputValue(),
      "2026-12-24",
    );
    assert.equal(await p.evaluate(() => localStorage.campus), before);
    await p.keyboard.press("Escape");
    // Arrows choose, Escape clears.
    await field.fill("Lis");
    await field.press("ArrowUp");
    assert.equal(
      await p
        .locator('[data-option][aria-selected="true"]')
        .getAttribute("data-option"),
      "ask",
    );
    await field.press("Escape");
    assert.equal(await field.inputValue(), "");
    await field.press("Escape");

    // A course from the panel lands on the calendar with a free room.
    const waiting = await card("roomless").count();
    const day = await p.locator("[data-drop]").nth(3).boundingBox();
    await drag(p, card("roomless").nth(1), day.x + 40, day.y + 560);
    const work = () =>
      p.evaluate(() => JSON.parse(sessionStorage.arranging || "null"));
    const added = (await work()).items[0].after;
    assert.equal(added.date, "2026-12-24");
    assert.ok(added.place, "a room was found");
    assert.ok((await card("roomless").count()) < waiting);
    await p.getByRole("button", { name: "Cofnij", exact: true }).click();
    assert.equal((await work())?.items.length || 0, 0);

    // A class put aside waits while the week changes.
    const title = await p.locator(".tray h3").boundingBox();
    await drag(
      p,
      p.locator("[data-drop]").nth(3).locator(".movable").first(),
      title.x + 10,
      title.y + 10,
    );
    assert.equal(await card("aside").count(), 1);
    assert.equal((await work())?.items.length || 0, 0, "nothing changed yet");
    await p.locator('[data-a="next"]').first().click();
    await card("aside").scrollIntoViewIfNeeded();
    const next = await p.locator("[data-drop]").nth(1).boundingBox();
    await drag(p, card("aside"), next.x + 40, 640);
    assert.equal(await card("aside").count(), 0);
    assert.equal((await work()).items[0].after.date, "2026-12-29");
    // Seven days next to the panel still fit.
    await fits(p, "seven days");
    await p.getByRole("button", { name: "Cofnij", exact: true }).click();
    await p.reload();

    // Without a mouse: the panel hides and comes back, a conflict opens.
    await p.locator(".tray").getByRole("button", { name: "Ukryj" }).click();
    assert.equal(await p.locator(".tray").count(), 0);
    await p.getByRole("button", { name: /^Do ułożenia/ }).click();
    await card("conflicts").first().click();
    await p.waitForSelector("dialog[open]");
    await p.keyboard.press("Escape");
    await p.close();
  };

  const filters = async () => {
    const p = await start("2", "Calendar");
    const blocks = p.locator(".block"),
      all = await blocks.count(),
      list = (kind) => p.locator(`[data-kind="${kind}"] .calendarRow`);
    await p.locator(".filters summary").first().click();
    await list("place").first().locator("input").uncheck();
    assert.ok((await blocks.count()) < all);
    assert.match(
      await p.locator(".filters summary").first().innerText(),
      /\(1\)/,
    );
    assert.ok(
      await p
        .locator('[data-kind="place"] .whole input')
        .evaluate((x) => x.indeterminate),
    );
    await p.locator('[data-kind="place"] .whole input').click();
    assert.equal(await blocks.count(), all);
    await list("teacher").nth(1).hover();
    await list("teacher").nth(1).getByRole("button").click();
    assert.equal(
      await p.locator('[data-kind="teacher"] .calendarRow :checked').count(),
      1,
    );
    // One lecturer, so one colour once the lecturers give the colours.
    await p.locator(".colours button", { hasText: "Prowadzący" }).click();
    const tones = await blocks.evaluateAll((x) => [
      ...new Set(x.map((e) => e.className.match(/tone\d+/)[0])),
    ]);
    assert.equal(tones.length, 1);
    await axe(p, "lists of calendars");
    await p.keyboard.press("Escape");
    assert.equal(await p.locator(".filters[open]").count(), 0);
    await p.close();
  };

  const home = async (viewport) => {
    const p = await start("0", "Home", viewport);
    const mode = (m) => p.locator(`main [data-a="mode:${m}"]`).click();
    assert.match(await p.locator(".myWork").innerText(), /Dzisiaj\s+3/);
    await p.locator('main [data-a="next"]').click();
    assert.match(await p.locator(".agenda h2").innerText(), /23\sgrudnia/);
    for (const m of ["Week", "Month", "Day"]) {
      await mode(m);
      await axe(p, "Start " + m);
      await fits(p, "Start " + m);
    }
    // The calendar keeps its own view.
    assert.equal(await p.locator(".tray").count(), 0);
    await p.close();
  };

  // The big sign with a room is for students only.
  const staff = async () => {
    const small = { width: 390, height: 844 };
    const [student, taught, whole] = await Promise.all(
      ["0", "1", "2"].map((r) => start(r, "Home", small)),
    );
    const size = await student
      .locator(".signRoom b")
      .evaluate((x) => parseFloat(getComputedStyle(x).fontSize));
    assert.ok(size <= 24, "a small room number on a phone");
    assert.equal(await taught.locator(".hero").count(), 0);
    assert.match(await taught.locator(".nextUp").innerText(), /M2/);
    assert.equal(await whole.locator(".hero, .nextUp").count(), 0);
    const top = async (s) => (await whole.locator(s).boundingBox()).y;
    assert.ok((await top(".myWork")) < (await top(".agenda")));
    for (const p of [student, taught, whole]) {
      await axe(p, "Start on a phone");
      await fits(p, "Start on a phone");
      await p.close();
    }
  };

  const changes = async () => {
    const p = await start("2", "Requests");
    const groups = p.locator("details.status");
    assert.ok((await groups.count()) >= 2);
    assert.match(await groups.first().innerText(), /Czeka na twoją decyzję/);
    assert.equal(
      +(await groups.first().locator("summary b").innerText()),
      await groups.first().locator(".request").count(),
    );
    await axe(p, "grouped changes");
    await p.close();
  };

  const phone = async () => {
    const p = await start("0", "Calendar", { width: 360, height: 740 });
    assert.equal(await p.locator(".tray").count(), 0);
    await p.locator('[name="command"]').fill("wolna sala jutro 14:00");
    assert.ok((await p.locator("[data-option]").count()) > 1);
    await fits(p, "phone");
    // A question goes to the assistant with its answer.
    await p.locator('[data-option="ask"]').click();
    await p.getByText("105").first().waitFor();
    await axe(p, "assistant");
    await p.close();
  };

  await Promise.all([planner(), filters(), changes()]);
  await Promise.all([
    home(),
    home({ width: 390, height: 844 }),
    phone(),
    staff(),
  ]);
  assert.deepEqual(errors, []);
  console.log("planner: field, panel, counts, lists, Start, changes, axe");
} finally {
  await b.close();
}
