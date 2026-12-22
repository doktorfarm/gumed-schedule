import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
// The sequence of moves: opening, into the app, between screens, and back.
const b = await launch();
try {
  const url = process.env.TEST_URL || "http://localhost:5271";
  const start = async (viewport, options = {}) => {
    const p = await (await b.newContext({ viewport, ...options })).newPage();
    p.errors = [];
    p.on("pageerror", (e) => p.errors.push(e.message));
    p.on("console", (m) => m.type() === "error" && p.errors.push(m.text()));
    p.setDefaultTimeout(12000);
    await p.route("https://tile.openstreetmap.org/**", (r) =>
      r.fulfill({ path: "public/icon.svg", contentType: "image/svg+xml" }),
    );
    // Counts every sheet that appears, however short.
    await p.addInitScript(() => {
      window.sheets = 0;
      new MutationObserver((list) => {
        for (const m of list)
          for (const n of m.addedNodes)
            if (n.classList?.contains("curtain")) window.sheets++;
      }).observe(document, { childList: true, subtree: true });
    });
    await p.goto(url);
    await p.waitForSelector(".landing");
    return p;
  };
  const clear = (p) =>
    p.waitForFunction(() => !document.querySelector(".curtain"));
  // Nothing may stay shifted or faded once a move is over.
  const settled = (p, where, selector) =>
    p
      .waitForFunction(
        (s) =>
          [...document.querySelectorAll(s)].every((el) => {
            const style = getComputedStyle(el);
            return style.transform === "none" && style.opacity === "1";
          }) && !document.querySelector(".mark"),
        selector,
        { timeout: 5000 },
      )
      .catch(() => assert.fail(where + " did not settle"));

  const walk = async (viewport) => {
    const where = String(viewport.width);
    const p = await start(viewport);
    await settled(
      p,
      where + " opening",
      ".mast, .pitch *, .livePlan, .lessonList button",
    );

    // The sign-in card comes up, its background beats, and the logo leads back.
    await p.click('.mast a[href="#signin"]');
    await settled(p, where + " sign in", ".entryCard");
    await p.waitForTimeout(900);
    await p.click(".home");
    await p.waitForSelector(".pitch");
    await settled(p, where + " back from sign in", ".mast, .pitch *");
    assert.deepEqual(p.errors, [], where + " sign in");

    // Two quick clicks make one move. The sheet covers the screen meanwhile.
    await p.locator(".pitch .glow").dblclick();
    await p.waitForFunction(() => {
      const box = document.querySelector(".curtain")?.getBoundingClientRect();
      return box && Math.abs(box.top) < 1 && box.height >= innerHeight;
    });
    await p.waitForSelector(".workspace");
    await clear(p);
    assert.equal(await p.evaluate(() => window.sheets), 1, where);
    await settled(p, where + " dashboard", "main, main *:not(svg, svg *)");

    // Between screens the menu mark slides and no sheet is used.
    for (const page of ["Calendar", "Campus", "Notifications", "Home"]) {
      await p.locator(`.side nav [data-a="${page}"]`).click();
      await settled(p, where + " " + page, "main > *");
      assert.equal(
        await p.locator(".side nav [aria-current]").getAttribute("data-a"),
        page,
      );
    }
    // Fast clicks and Back end on the right screen.
    await p.evaluate(() => {
      for (const page of ["Calendar", "Campus", "Calendar"])
        document.querySelector(`.side nav [data-a="${page}"]`).click();
      history.back();
    });
    await p.waitForURL("**/#/Campus");
    await settled(p, where + " Back", "main > *");
    assert.equal(await p.evaluate(() => window.sheets), 1, where);

    // Another role arrives under the sheet, then logging out goes back.
    await p.locator('[data-a="Profile"]:visible').first().click();
    await p.locator('[data-a="accounts"]:visible').first().click();
    await p.locator('dialog [data-a="role:2"]').click();
    await p.waitForSelector(".workspace .admin, body.admin");
    await clear(p);
    assert.equal(await p.evaluate(() => window.sheets), 2, where);
    await p.locator('[data-a="Profile"]:visible').first().click();
    // The landing page opens at its top, wherever the app was scrolled.
    await p.evaluate(() => {
      document.querySelector("main").style.minHeight = "3000px";
      scrollTo({ top: 224, behavior: "instant" });
      document.querySelector('main [data-a="logout"]').click();
    });
    await p.waitForSelector(".landing");
    await clear(p);
    await settled(p, where + " return", ".mast, .livePlan");
    assert.equal(
      await p.evaluate(() => document.body.style.background + scrollY),
      "0",
    );
    assert.deepEqual(p.errors, [], where);
  };

  // Paused or reduced motion: the same moves happen at once, without a sheet.
  const still = async (options, paused) => {
    const p = await start({ width: 1440, height: 900 }, options);
    if (paused) await p.click(".motion");
    await p.locator(".pitch .glow").click();
    await p.waitForSelector(".workspace");
    await p.locator('.side nav [data-a="Calendar"]').click();
    assert.equal(
      await p.evaluate(
        () => getComputedStyle(document.querySelector("main .heading")).opacity,
      ),
      "1",
    );
    await p.locator('[data-a="Profile"]:visible').first().click();
    await p.locator('[data-a="logout"]:visible').first().click();
    await p.waitForSelector(".landing");
    assert.equal(await p.evaluate(() => window.sheets), 0);
    assert.deepEqual(p.errors, []);
  };
  await Promise.all([
    walk({ width: 1440, height: 900 }),
    walk({ width: 390, height: 844 }),
    still({ reducedMotion: "reduce" }, false),
    still({}, true),
  ]);
  console.log("Opening, entry, screens, roles, return and still version OK");
} finally {
  await b.close();
}
