import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await b.newPage();
  const url = process.env.TEST_URL || "http://localhost:5192";
  await p.goto(url);
  const cursor = p.locator(".pointer").first();
  const matrix = () => cursor.evaluate((el) => getComputedStyle(el).transform);
  const start = await matrix();
  await p.waitForTimeout(500);
  assert.notEqual(start, await matrix());
  await p.click(".motion");
  const paused = await matrix();
  await p.waitForTimeout(350);
  assert.equal(paused, await matrix());
  await p.reload();
  assert.equal(
    await cursor.evaluate((el) => getComputedStyle(el).animationPlayState),
    "paused",
  );
  await p.click(".motion");
  await p.click('.pitch a[href="#how"]');
  await p.waitForSelector(".step.in-view");
  assert.equal(
    await p
      .locator(".step.in-view path")
      .first()
      .evaluate((el) => getComputedStyle(el).animationName),
    "draw",
  );
  await p.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(
    await cursor.evaluate((el) => getComputedStyle(el).animationName),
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
    "Cursors, persistent pause, drawing, drawer and reduced motion OK",
  );
} finally {
  await b.close();
}
