import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage();
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.message));
  p.setDefaultTimeout(12000);
  await p.goto(process.env.TEST_URL || "http://localhost:5173");
  for (const width of [1440, 1024, 768, 390]) {
    await p.setViewportSize({ width, height: 900 });
    for (const [i, lang] of ["en", "pl", "nb", "sv", "it", "de"].entries()) {
      await p.selectOption("select", String(i));
      await p.waitForSelector('html[lang="' + lang + '"]');
      assert(
        await p.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            [...document.querySelectorAll(".mast,.pitch,.roles button")].every(
              (x) => x.scrollWidth <= x.clientWidth + 1,
            ),
        ),
        lang + " " + width,
      );
    }
  }
  await p.selectOption("select", "1");
  await p.click('.pitch a[href="#plan"]');
  await p.waitForURL("**/#plan");
  await p.click('#how a[href="#demo"]');
  await p.click('[data-login="0"]');
  await p.waitForSelector(".hero");
  await p.getByRole("button", { name: "Tablica" }).click();
  assert.equal(await p.locator(".board section").count(), 4);
  await p.locator("[data-a=Assistant]").first().click();
  await p.getByRole("button", { name: "Następne", exact: true }).click();
  await p.waitForSelector("[role=log] button");
  await p.click('[aria-label="Opinia +"]');
  await p.fill("dialog[open] textarea", "Test");
  await p.click("dialog[open] .primary");
  assert(
    await p.evaluate(() =>
      Object.keys(localStorage).some((k) => k.startsWith("campus-feedback-")),
    ),
  );
  await p.locator("[data-a=Profile]:visible").first().click();
  await p.fill("#walk input", "Gdańsk");
  assert.match(
    await p.locator("#walk a").first().getAttribute("href"),
    /travelmode=walking&destination=Gda%C5%84sk/,
  );
  assert.deepEqual(errors, []);
  console.log("Landing, board, assistant, feedback and walking directions OK");
} finally {
  await browser.close();
}
