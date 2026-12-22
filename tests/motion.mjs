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
  // Both backgrounds move, and stop with the pause button or reduced motion.
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  const changes = async (name) => {
    const picture = () =>
      p
        .locator(name)
        .first()
        .evaluate((el) => el.toDataURL());
    const before = await picture();
    await p.waitForTimeout(1200);
    return before !== (await picture());
  };
  assert(await changes(".intro .flow"), "gradient moves");
  assert(await changes(".intro .crosses"), "crosses move");
  await p.click(".motion");
  assert.equal(await transform(), "none");
  assert(!(await changes(".intro .flow")), "gradient stops");
  assert(!(await changes(".intro .crosses")), "crosses stop");
  await p.reload();
  assert.equal(await p.locator(".landing").getAttribute("data-paused"), "true");
  await p.click(".motion");
  await p.click('.pitch a[href="#plan"]');
  await p.waitForSelector(".day.moving");
  await p.emulateMedia({ reducedMotion: "reduce" });
  // The page reacts to the preference change asynchronously.
  await p.waitForFunction(
    () =>
      getComputedStyle(document.querySelector(".livePlan .orbit")).transform ===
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
    "Schedule preview, persistent pause, drawer and reduced motion OK",
  );
} finally {
  await b.close();
}
