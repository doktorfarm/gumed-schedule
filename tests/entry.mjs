import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
// Every way from the landing page into the app opens the right dashboard.
const b = await launch();
try {
  const url = process.env.TEST_URL || "http://localhost:5271";
  const open = async (viewport, button, page, name) => {
    const context = await b.newContext({ viewport });
    const p = await context.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await p.route("https://tile.openstreetmap.org/**", (r) =>
      r.fulfill({ path: "public/icon.svg", contentType: "image/svg+xml" }),
    );
    p.setDefaultTimeout(12000);
    await p.goto(url);
    await p.locator(button).click();
    const where = viewport.width + " " + button;
    await p.waitForURL("**/#/" + page);
    await p.waitForSelector(".workspace");
    assert.equal(await p.locator(".landing").count(), 0, where);
    assert.equal(await p.evaluate(() => scrollY), 0, where);
    if (viewport.width > 900)
      assert.match(await p.innerText("body"), new RegExp(name), where);
    // The account stays after a reload, and logging out leads back.
    await p.reload();
    await p.waitForSelector(".workspace");
    assert.ok(p.url().endsWith("#/" + page), where);
    if (page === "Home" && viewport.width > 900) {
      await p.locator('[data-a="Profile"]:visible').first().click();
      await p.locator('[data-a="logout"]:visible').first().click();
      await p.waitForSelector(".landing");
    }
    assert.deepEqual(errors, [], where);
    await context.close();
  };
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ])
    await Promise.all([
      open(viewport, ".pitch .glow", "Home", "Anna Kowalska"),
      open(viewport, '[data-login="0"]', "Home", "Anna Kowalska"),
      open(viewport, '[data-login="1"]', "Home", "Marek Nowak"),
      open(viewport, '[data-login="2"]', "Calendar", "Ewa Lis"),
      ...["Home", "Calendar", "Notifications", "Campus", "Calendar"].map(
        (page, i) =>
          open(viewport, `.sceneLink >> nth=${i}`, page, "Anna Kowalska"),
      ),
    ]);
  // The logo leads to the landing page and keeps the session.
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    const context = await b.newContext({ viewport });
    const p = await context.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(12000);
    await p.goto(url);
    await p.locator('[data-login="1"]').click();
    const clear = () =>
      p.waitForFunction(() => !document.querySelector(".curtain"));
    for (const [way, page] of [
      [".mast .glow", "Home"],
      [".sceneLink >> nth=1", "Calendar"],
    ]) {
      await p.waitForSelector(".workspace");
      await clear();
      await p.locator(".brand:visible").click();
      await p.waitForSelector(".landing");
      await clear();
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await p.locator(way).click();
      await p.waitForURL("**/#/" + page);
      await p.waitForSelector("body.staff .workspace");
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
  console.log("Entry buttons, accounts, scene links, reload and logout OK");
} finally {
  await b.close();
}
