import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
const browser = await launch();
try {
  const p = await browser.newPage({ colorScheme: "dark" });
  p.setDefaultTimeout(15000);
  await p.goto(process.env.TEST_URL || "http://localhost:5290");
  await p.click("[data-lang=PL]");
  await p.click('[data-login="0"]');
  await p.waitForSelector(".timetable");
  for (const width of [1440, 390, 768, 1024]) {
    await p.setViewportSize({ width, height: 900 });
    // Without the side column the switch is in the profile, not in the header.
    if (width < 1051) {
      assert.equal(await p.locator("[data-lang]:visible").count(), 0);
      await p.click("nav [data-a=Profile]");
    }
    for (const code of ["EN", "PL"]) {
      await p.click("[data-lang=" + code + "]:visible");
      assert.equal(
        await p.locator("html").getAttribute("lang"),
        code.toLowerCase(),
      );
      assert.equal(
        await p.locator("nav [data-a=Calendar] span").innerText(),
        code === "PL" ? "Kalendarz" : "Calendar",
      );
      assert.equal(await p.locator("dialog[open]").count(), 0);
      assert.equal(await p.locator("[data-lang]:visible").count(), 2);
      assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
    }
    await p.screenshot({ path: "/tmp/menu" + width + ".png" });
    await p.click("nav [data-a=Home]");
    console.log(width, "OK");
  }
  await p.click("nav [data-a=Profile]");
  await p.click("[data-lang=EN]:visible");
  await p.reload();
  await p.waitForSelector(".person");
  assert.equal(await p.locator("html").getAttribute("lang"), "en");
  await p.click("[data-lang=PL]:visible");
  assert.equal(await p.locator("html").getAttribute("lang"), "pl");
} finally {
  await browser.close();
}
