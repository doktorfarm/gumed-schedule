import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// The mockup of the view for arranging the timetable.
const url = process.env.TEST_URL + "mockup/index.html";
const axe = readFileSync(
  new URL("../node_modules/axe-core/axe.min.js", import.meta.url),
  "utf8",
);
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.setDefaultTimeout(5000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(url);
const tab = (name) => page.locator(".tabs button", { hasText: name }).click();
const waiting = () => page.locator(".card[data-item]").count();
const collisions = () => page.locator(".card.clash").count();
await page.locator(".card[data-item]").first().waitFor();

// Dragging: the answer shows before the drop, and a drop puts it in the plan.
const before = await waiting();
assert.ok(before > 0);
const card = await page.locator(".card[data-item]").first().boundingBox();
const board = await page.locator(".board").boundingBox();
await page.mouse.move(card.x + 20, card.y + 20);
await page.mouse.down();
let free = 0,
  taken = 0,
  drop;
for (let x = board.x + 130; x < board.x + board.width - 100; x += 25) {
  await page.mouse.move(x, board.y + 100);
  if (await page.locator(".bubble.bad").count()) taken++;
  else {
    free++;
    drop = x;
  }
}
assert.ok(free && taken, "a free and a taken time show while dragging");
await page.mouse.move(drop, board.y + 100);
await page.mouse.up();
assert.equal(await waiting(), before - 1);
assert.match(await page.locator(".details").innerText(), /Poniedziałek/);
await page.keyboard.press("Control+z");
assert.equal(await waiting(), before);

// A class dropped on the list leaves the plan.
await page.locator(".tile").first().hover();
await page.mouse.down();
const side = await page.locator(".side").boundingBox();
await page.mouse.move(side.x + 100, side.y + 100, { steps: 4 });
await page.mouse.up();
assert.equal(await waiting(), before + 1);
await page.getByRole("button", { name: "Cofnij" }).click();
assert.equal(await waiting(), before);

// Collisions stop publishing. A free time from the list solves each of them.
await page.getByRole("button", { name: /^Rozwiąż/ }).click();
assert.ok((await collisions()) > 0);
for (let left = await collisions(); left; left = await collisions()) {
  await page.locator(".card.clash").first().click();
  await page.locator(".free button").first().click();
  assert.ok((await collisions()) < left);
}
await page.getByRole("button", { name: "Przejdź do publikacji" }).click();
await page.getByText("Plan nie ma kolizji").waitFor();

// A requirement warns at once, and more hours add classes to the list.
await tab("Wymogi");
const seats = page.getByLabel("Centrum Biomedyczne 110, wykładowa");
await seats.fill("50");
await tab("Problemy");
await page.getByText("Sala 110 jest za mała").first().waitFor();
assert.equal(await collisions(), 0);
await tab("Do ułożenia");
const now = await waiting();
await tab("Wymogi");
await page.getByLabel("Rok 1: Histologia, wykład").fill("60");
await tab("Do ułożenia");
assert.equal(await waiting(), now + 1);

// Every view, without a mouse, and on a narrow screen.
for (const name of ["Sale", "Prowadzący", "Grupy", "Cały tydzień"]) {
  await page.locator(".bar").getByText(name, { exact: true }).click();
  assert.ok(await page.locator(".tile").count(), name);
}
const tile = page.locator(".tile[tabindex='0']").first();
await tile.focus();
const id = await tile.getAttribute("data-item");
const label = () =>
  page.locator(`.tile[data-item="${id}"]`).first().innerText();
const old = await label();
await page.keyboard.press("ArrowRight");
assert.notEqual(await label(), old);
for (const dark of [false, true]) {
  await page.emulateMedia({ colorScheme: dark ? "dark" : "light" });
  for (const name of ["Wtorek", "Cały tydzień"]) {
    await page.locator(".bar").getByText(name, { exact: true }).click();
    for (const part of ["Problemy", "Wymogi", "Do ułożenia"]) {
      await tab(part);
      await page.waitForTimeout(250);
      if (!(await page.evaluate(() => "axe" in window)))
        await page.evaluate(axe);
      const { violations } = await page.evaluate(() => axe.run());
      assert.deepEqual(
        violations.map((v) => [v.id, v.nodes[0].html]),
        [],
      );
    }
  }
}
await page.setViewportSize({ width: 390, height: 844 });
assert.ok(
  await page.evaluate(() => document.body.scrollWidth <= innerWidth),
  "no sideways scrolling on a phone",
);
assert.deepEqual(errors, []);
await browser.close();
console.log("planner mockup: drag, collisions, requirements, keyboard, axe");
