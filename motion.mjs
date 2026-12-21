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
  const slot = p.locator(".slot").first();
  const matrix = () => slot.evaluate((el) => getComputedStyle(el).transform);
  for (const width of [390, 768, 1024, 1440]) {
    await p.setViewportSize({ width, height: 844 });
    assert(
      await p.evaluate(() => {
        const cards = [...document.querySelectorAll(".slot")];
        const title = document
          .querySelector(".pitch h1")
          .getBoundingClientRect();
        return (
          cards.length === 4 &&
          cards.every((card) => {
            const anim = card.getAnimations()[0];
            const time = anim.currentTime;
            for (let ms = 0; ms < 8000; ms += 400) {
              anim.currentTime = ms;
              const r = card.getBoundingClientRect();
              if (
                r.left < 0 ||
                r.right > innerWidth ||
                (r.bottom > title.top && r.top < title.bottom)
              )
                return false;
            }
            anim.currentTime = time;
            return true;
          })
        );
      }),
      String(width),
    );
  }
  const start = await matrix();
  await p.waitForTimeout(500);
  assert.notEqual(start, await matrix());
  await p.click(".motion");
  const paused = await matrix();
  await p.waitForTimeout(350);
  assert.equal(paused, await matrix());
  await p.reload();
  assert.equal(
    await slot.evaluate((el) => getComputedStyle(el).animationPlayState),
    "paused",
  );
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
  assert.equal(
    await slot.evaluate((el) => getComputedStyle(el).animationName),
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
    "Agenda cards, persistent pause, drawing, drawer and reduced motion OK",
  );
} finally {
  await b.close();
}
