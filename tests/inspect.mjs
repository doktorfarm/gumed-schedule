import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
const browser = await launch();
try {
  const p = await browser.newPage();
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.message));
  p.setDefaultTimeout(12000);
  await p.goto(process.env.TEST_URL || "http://localhost:5173");
  for (const width of [1440, 1024, 768, 390]) {
    await p.setViewportSize({ width, height: 900 });
    for (const [i, lang] of ["en", "pl"].entries()) {
      await p.click("[data-lang=" + lang.toUpperCase() + "]");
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
  await p.click("[data-lang=PL]");
  await p.click('.pitch a[href="#plan"]');
  await p.waitForURL("**/#plan");
  await p.goBack();
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.click('.mast a[href="#demo"]');
  await p.waitForURL("**/#demo");
  await p.click('[data-login="0"]');
  await p.waitForSelector(".hero");
  await p.setViewportSize({ width: 390, height: 900 });
  await p.locator("[data-a=Calendar]:visible").first().click();
  assert.ok((await p.locator(".dayGroup").count()) > 0);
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
  await p.locator("[data-a=Campus]:visible").first().click();
  // The next class already has the address of its building.
  assert.match(await p.inputValue("#walk input"), /^(ul|al)\. .+, .*Gdańsk$/);
  await p.locator('[data-a="place:3"]').click();
  assert.match(
    await p.innerText("dialog"),
    /Centrum Medycyny Nieinwazyjnej[\s\S]*ul\. Smoluchowskiego 17, 80-214 Gdańsk/,
  );
  assert.match(
    decodeURIComponent(
      await p.locator("dialog a", { hasText: "Google" }).getAttribute("href"),
    ),
    /Centrum Medycyny Nieinwazyjnej, ul\. Smoluchowskiego 17/,
  );
  await p.locator("dialog [data-a=close]").first().click();
  await p.fill("#walk input", "Gdańsk");
  assert.match(
    await p.locator("#walk .mapSide a").first().getAttribute("href"),
    /travelmode=walking&destination=Gda%C5%84sk/,
  );
  assert.deepEqual(errors, []);
  console.log("Landing, board, assistant, feedback and walking directions OK");
} finally {
  await browser.close();
}
