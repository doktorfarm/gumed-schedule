import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
// Arranging the whole timetable: dragging, conflicts, requirements, one draft.
const b = await launch();
try {
  const p = await b.newPage({
    reducedMotion: "reduce",
    viewport: { width: 1440, height: 1000 },
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(6000);
  await p.clock.setFixedTime(new Date("2026-12-22T07:15Z"));
  const start = async (role) => {
    await p.goto(process.env.TEST_URL);
    await p.evaluate((r) => (sessionStorage.demo = r), role);
    await p.goto(process.env.TEST_URL + "#/Calendar");
    await p.reload();
    await p.waitForSelector(".workspace");
  };
  const click = (a) => p.locator(`[data-a="${a}"]:visible`).first().click();
  const saved = () => p.evaluate(() => JSON.parse(localStorage.campus));
  const tab = (name) => p.locator(".tabs button", { hasText: name }).click();
  const unsaved = async () =>
    +(await p.locator(".arrange .status b").innerText());
  const axe = async (name) => {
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

  // Only the whole timetable can be arranged.
  await start("1");
  assert.equal(await p.locator('[data-a="mode:Arrange"]').count(), 0);
  await start("2");
  await click("mode:Arrange");
  await click("next");
  const day = p.locator(".bar button").nth(2);
  await day.click();
  await axe("light");

  // A course from the list: taken and free times show before the drop.
  const cards = p.locator("[data-course]");
  const before = await cards.count();
  assert.ok(before > 0);
  const card = await cards.nth(1).boundingBox(),
    board = await p.locator(".board").boundingBox();
  await p.mouse.move(card.x + 20, card.y + 20);
  await p.mouse.down();
  let free, taken;
  for (let x = board.x + 110; x < board.x + board.width - 90; x += 20) {
    await p.mouse.move(x, board.y + 100);
    if (await p.locator(".bubble.bad").count()) taken = x;
    else free = x;
  }
  assert.ok(free && taken, "free and taken times show");
  await p.mouse.move(taken, board.y + 100);
  await p.mouse.up();
  assert.ok((await unsaved()) > 1, "the following weeks are filled too");
  // The published timetable is untouched, and a conflict stops the draft.
  const events = (await saved()).events.length;
  await p.getByRole("button", { name: /^Rozwiąż konflikty/ }).click();
  assert.ok(await p.locator(".card.clash").count());
  assert.equal((await saved()).jobs.length, 2);
  await p.keyboard.press("Control+z");
  assert.equal(await unsaved(), 0);

  // Without a mouse: choose the course, take a free time. It survives a reload.
  await tab("Do ułożenia");
  await p.getByLabel("Także kolejne tygodnie").uncheck();
  await cards.first().click();
  await p.locator(".chosen .free .outline").first().click();
  assert.equal(await unsaved(), 1);
  await p.reload();
  await click("mode:Arrange");
  assert.equal(await unsaved(), 1);

  // One draft in Changes, published there like any other.
  await p.getByRole("button", { name: "Zapisz i przejdź" }).click();
  await p.waitForSelector("dialog[open]");
  let now = await saved();
  assert.equal(now.jobs[0].status, "Draft");
  assert.equal(now.events.length, events);
  await p.locator('dialog [data-a="publish:0"]').click();
  now = await saved();
  assert.equal(now.jobs[0].status, "Approved");
  assert.equal(now.events.length, events + 1);
  assert.equal(now.changes[0].reason, "Timetable arranged");

  // A series moves as a whole; the arrows do the same as the mouse.
  await click("Calendar");
  await click("mode:Arrange");
  await click("next");
  await p.getByLabel("Także kolejne tygodnie").check();
  const id = await p.evaluate(() => {
    const { events } = JSON.parse(localStorage.campus);
    return events.find((e) => e.series && e.date === "2026-12-29").id;
  });
  await p.locator(".bar button").nth(2).click();
  await p.locator(`[data-item="${id}"]`).first().focus();
  await p.keyboard.press("ArrowRight");
  assert.ok((await unsaved()) > 1);
  await p.getByRole("button", { name: "Odrzuć zmiany" }).click();
  assert.equal(await unsaved(), 0);

  // Requirements warn at once, and a new course waits in the list.
  await tab("Wymogi");
  await p.getByText("Miejsca i rodzaje sal").click();
  for (const name of ["Collegium A", "Centrum Biomedyczne", "Szpital A"])
    await p.getByLabel(name, { exact: true }).fill("5");
  await p.getByRole("button", { name: "Zapisz wymogi" }).click();
  await tab("Problemy");
  await p.getByText("Za mała sala").first().waitFor();
  await tab("Wymogi");
  await p.getByText(/^Godziny w semestrze \(/).click();
  await p.locator(".addCourse [name=total]").fill("30");
  await p.locator(".addCourse button").click();
  await tab("Do ułożenia");
  assert.equal((await saved()).needs.courses.length, 6);

  // Every view, the dark theme, and a phone.
  for (const name of ["Sale", "Prowadzący", "Grupy", "Tydzień"]) {
    await p.locator(".bar").getByText(name, { exact: true }).click();
    assert.ok(await p.locator(".tile").count(), name);
  }
  await p.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  for (const name of ["Problemy", "Wymogi", "Do ułożenia"]) {
    await tab(name);
    await axe("dark " + name);
  }
  await p.setViewportSize({ width: 390, height: 844 });
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  await p.locator(".tile:not(.fixed)[tabindex='0']").first().click();
  await p.locator(".chosen").waitFor();
  await axe("phone");
  assert.deepEqual(errors, []);
  console.log("arrange: drag, conflicts, draft, series, requirements, axe");
} finally {
  await b.close();
}
