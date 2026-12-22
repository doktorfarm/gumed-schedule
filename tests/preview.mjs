import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
const b = await launch();
// These tests stop the clock, which would also stop the animations.
try {
  const p = await b.newPage({
    reducedMotion: "reduce",
    timezoneId: "America/Los_Angeles",
  });
  await p.clock.setFixedTime(new Date("2026-12-21T23:15:00Z"));
  await p.goto(process.env.TEST_URL || "http://localhost:5281");
  await p.waitForSelector(".lessonList");
  assert.equal(
    await p.locator(".days [aria-pressed=true] b").innerText(),
    "22",
  );
  for (const width of [1440, 390, 768, 1024]) {
    await p.setViewportSize({ width, height: 930 });
    for (const lang of [0, 1]) {
      await p.click(lang ? "[data-lang=PL]" : "[data-lang=EN]");
      assert(
        await p.evaluate(() =>
          [
            ...document.querySelectorAll(".pitch,.mast,.welcome,.orbit,.days"),
          ].every((el) => el.scrollWidth <= el.clientWidth + 1),
        ),
        width + " " + lang,
      );
    }
  }
  await p.click(".themePick");
  await p.waitForSelector("body.dark");
  await p.click(".days button:last-child");
  await p.click(".dayOff button");
  await p.locator(".lessonList button").first().click();
  assert.match(
    await p.locator(".lessonList [aria-expanded=true]").innerText(),
    /Sala 201/,
  );
  console.log(
    "Warsaw time, layout, language, dark mode, empty day and room OK",
  );
} finally {
  await b.close();
}
