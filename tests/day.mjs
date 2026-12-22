import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
// The scrolled day on the landing page: scenes, clock, axis and still version.
const b = await launch();
try {
  const p = await b.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(12000);
  await p.goto(process.env.TEST_URL || "http://localhost:5271");
  const time = () => p.locator(".dayAxis .dayClock").innerText();
  // Scrolls to a number of scenes into the day; .3 is where scenes are read.
  const go = async (scenes) => {
    await p.locator("#plan").evaluate((el, n) => {
      const height = el.querySelector(".scene").offsetHeight;
      scrollTo({ top: el.offsetTop + n * height, behavior: "instant" });
    }, scenes);
    await p.waitForTimeout(250);
  };
  const front = () =>
    p.evaluate(() => {
      const hit = document
        .elementsFromPoint(innerWidth / 2, innerHeight - 4)
        .find((el) => el.closest(".scene"));
      return [...document.querySelectorAll(".scene")].indexOf(
        hit?.closest(".scene"),
      );
    });
  for (const [width, height] of [
    [1440, 900],
    [1024, 700],
    [768, 1024],
    [390, 844],
    [375, 667],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForSelector(".day.moving");
    let last = "";
    for (const i of [0, 1, 2, 3, 4]) {
      await go(i * 1.6 + 0.3);
      const where = width + " scene " + i;
      assert.equal(await front(), i, where);
      const now = await time();
      assert(now > last, where + ": " + now + " after " + last);
      last = now;
      // The scene fills the screen and nothing is cut off or overlapping.
      const fit = await p.evaluate((i) => {
        const box = (el) => el.getBoundingClientRect();
        const scene = document.querySelectorAll(".scene")[i];
        const card = box(scene.querySelector(".sceneCard"));
        const text = box(scene.querySelector("h2"));
        const last = box(scene.querySelector(".sceneText p"));
        const clock = box(document.querySelector(".dayAxis .dayClock"));
        const axis = box(document.querySelector(".axis"));
        return {
          top: Math.abs(box(scene).top) < 1,
          link: (() => {
            const link = box(scene.querySelector(".sceneLink"));
            return (
              link.bottom <= innerHeight &&
              link.top >= last.bottom &&
              (link.top >= card.bottom || link.right <= card.left)
            );
          })(),
          card: card.bottom <= innerHeight && card.top >= 0,
          text: last.bottom <= innerHeight,
          clock: clock.bottom <= text.top,
          axis: axis.bottom <= text.top || axis.right <= text.left,
          width: document.documentElement.scrollWidth <= innerWidth,
        };
      }, i);
      for (const [name, ok] of Object.entries(fit))
        assert(ok, where + ": " + name);
    }
    // Scrolling back turns the clock back.
    await go(0.3);
    assert.equal(await front(), 0);
    assert((await time()) < last);
  }

  // The next scene rises from the bottom edge over the previous one.
  await go(1.1);
  const top = await p
    .locator(".scene")
    .nth(1)
    .evaluate((el) => el.getBoundingClientRect().top / innerHeight);
  assert(Math.abs(top - 0.5) < 0.02, String(top));

  // A class on the axis takes you to its scene.
  await p.locator(".axis button").nth(2).click();
  await p.waitForFunction(
    () =>
      document
        .querySelectorAll(".axis button")[2]
        .getAttribute("aria-current") === "step",
  );
  await p.waitForTimeout(1200);
  assert.equal(await front(), 2);
  assert.match(await p.locator(".scene").nth(2).innerText(), /13:00[^]*13:30/);

  // Paused, reduced motion and low windows show every scene as a plain list.
  const still = () => p.waitForSelector(".day:not(.moving)");
  await p.emulateMedia({ reducedMotion: "reduce" });
  await still();
  assert.equal(await p.locator(".axis").count(), 0);
  assert.equal(await p.locator(".scene time:visible").count(), 5);
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await p.waitForSelector(".day.moving");
  await p.setViewportSize({ width: 844, height: 390 });
  await still();
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.waitForSelector(".day.moving");
  await p.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await p.click(".motion");
  await still();

  await p.click('[data-login="0"]');
  await p.waitForSelector(".timetable");
  for (const width of [1440, 390, 768, 1024]) {
    await p.setViewportSize({ width, height: 960 });
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  }
  await p.locator(".timetable .event").first().click();
  await p.waitForSelector("dialog[open]");
  assert.deepEqual(errors, []);
  console.log("Scenes, clock, axis, still version and app widths OK");
} finally {
  await b.close();
}
