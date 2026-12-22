import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
const b = await launch();
try {
  const p = await b.newPage();
  const url = process.env.TEST_URL || "http://localhost:5192";
  await p.goto(url);
  const preview = p.locator(".livePlan .orbit");
  await preview.waitFor();
  const transform = () =>
    preview.evaluate((el) => getComputedStyle(el).transform);
  await p.locator(".days button[aria-pressed=false]").first().click();
  await p.locator(".lessonList button").first().click();
  assert.equal(await p.locator(".lessonList [aria-expanded=true]").count(), 1);
  await p.evaluate(() => window.scrollTo({ top: 300, behavior: "instant" }));
  await p.waitForTimeout(500);
  assert(
    await preview.evaluate(
      (el) => new DOMMatrix(getComputedStyle(el).transform).a < 1,
    ),
  );
  await p.click(".motion");
  assert.equal(await transform(), "none");
  await p.reload();
  assert.equal(await p.locator(".landing").getAttribute("data-paused"), "true");
  await p.click(".motion");
  await p.click('.pitch a[href="#plan"]');
  await p
    .locator("#how")
    .evaluate((el) => el.scrollIntoView({ behavior: "instant" }));
  await p.waitForSelector(".step.in-view");
  assert.equal(
    await p
      .locator(".step.in-view path")
      .first()
      .evaluate((el) => getComputedStyle(el).animationName),
    "draw",
  );
  await p.emulateMedia({ reducedMotion: "reduce" });
  // The page reacts to the preference change asynchronously.
  await p.waitForFunction(
    () =>
      getComputedStyle(document.querySelector(".livePlan .orbit")).transform ===
      "none",
  );
  assert.equal(
    await p
      .locator(".step path")
      .first()
      .evaluate((el) => getComputedStyle(el).animationName),
    "none",
  );
  await p.click('[data-login="0"]');
  await p.click(".white");
  assert.equal(
    await p
      .locator("dialog[open]")
      .evaluate((el) => getComputedStyle(el).animationName),
    "none",
  );
  await p.keyboard.press("Escape");
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await p.click(".white");
  assert.equal(
    await p
      .locator("dialog[open]")
      .evaluate((el) => getComputedStyle(el).animationName),
    "slide",
  );
  console.log(
    "Schedule preview, persistent pause, drawing, drawer and reduced motion OK",
  );
} finally {
  await b.close();
}
