import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({ colorScheme: "dark" });
  p.setDefaultTimeout(15000);
  await p.goto(process.env.TEST_URL || "http://localhost:5290");
  await p.click("[data-lang=PL]");
  await p.click('[data-login="0"]');
  await p.waitForSelector(".folder");
  for (const width of [1440, 390, 768, 1024]) {
    await p.setViewportSize({ width, height: 900 });
    for (const code of ["EN", "PL"]) {
      await p.click("[data-lang=" + code + "]:visible");
      assert.equal(
        await p.locator("html").getAttribute("lang"),
        code.toLowerCase(),
      );
      assert.equal(
        await p.locator(".deskTitle h1").innerText(),
        code === "PL" ? "Plan" : "Schedule",
      );
      assert.equal(await p.locator("dialog[open]").count(), 0);
      assert.equal(await p.locator("[data-lang]:visible").count(), 2);
      assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
    }
    await p.screenshot({ path: "/tmp/menu" + width + ".png" });
    console.log(width, "OK");
  }
  await p.click("[data-lang=EN]:visible");
  await p.reload();
  await p.waitForSelector(".folder");
  assert.equal(await p.locator("html").getAttribute("lang"), "en");
  await p.click("nav [data-a=Calendar]");
  await p.click("[data-lang=PL]:visible");
  assert.equal(await p.locator("html").getAttribute("lang"), "pl");
} finally {
  await browser.close();
}
