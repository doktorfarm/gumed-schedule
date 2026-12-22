import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
const browser = await launch();
// These tests stop the clock, which would also stop the animations.
try {
  const p = await browser.newPage({ reducedMotion: "reduce" });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  // The map tiles need the network, which the test must not depend on.
  await p.route("https://tile.openstreetmap.org/**", (r) =>
    r.fulfill({ path: "public/icon.svg", contentType: "image/svg+xml" }),
  );
  p.setDefaultTimeout(12000);
  await p.clock.setFixedTime(new Date("2026-12-21T08:30Z"));
  await p.goto(process.env.TEST_URL);
  await p.evaluate(() => {
    sessionStorage.demo = "0";
    localStorage.language = "0";
  });
  await p.goto(process.env.TEST_URL);
  const click = (a) => p.locator(`[data-a="${a}"]:visible`).first().click();
  const heading = () => p.innerText("main h1");

  // 09:30 in Gdańsk: the running class stays on the sign until it ends.
  assert.match(await p.innerText(".hero"), /In progress, ends at 10:30/);
  const box = async (sel) => p.locator(sel).boundingBox();
  const block = await box(".timetable .event >> nth=0");
  const line = await box(".nowLine");
  assert.equal(await p.locator(".timetable .running").count(), 1);
  assert.ok(
    (await box(".nowLine b")).height < 26,
    "the time stays on one line",
  );
  const share = (line.y - block.y) / block.height;
  assert.ok(share > 0.28 && share < 0.4, "now line at " + share);

  // Back, forward, reload and direct addresses keep the page.
  await click("Calendar");
  await click("Campus");
  await p.goBack();
  assert.equal(await heading(), "Calendar");
  await p.goForward();
  assert.equal(await heading(), "Campus");
  await p.reload();
  await p.waitForSelector(".doors");
  await p.evaluate(() => (location.hash = "#/Requests"));
  await p.waitForTimeout(200);
  assert.equal(await heading(), "Campus", "students have no requests page");

  // The week is a scaled grid on a wide screen and a list on a phone.
  await click("Calendar");
  assert.equal(await p.locator(".compact .column").count(), 5);
  await p.selectOption("[name=filter-type]", "Laboratory", { force: true });
  assert.ok((await p.locator(".block").count()) < 5);
  assert.match(await p.innerText(".filters summary"), /\(1\)/);
  await p.click(".filters summary");
  await click("clearFilters");
  assert.ok((await p.locator(".block").count()) > 5);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForSelector(".dayGroup");

  // No page may scroll sideways or break accessibility rules, in either theme.
  const axe = new URL(import.meta.resolve("axe-core/axe.min.js")).pathname;
  for (const role of [0, 1, 2]) {
    await p.evaluate((r) => {
      sessionStorage.demo = String(r);
      localStorage.theme = r === 1 ? "Dark" : "Light";
    }, role);
    await p.goto(process.env.TEST_URL);
    await p.waitForSelector(".workspace");
    await p.addScriptTag({ path: axe });
    for (const page of [
      "Home",
      "Calendar",
      "Campus",
      "Notifications",
      "Profile",
      "Settings",
      "Assistant",
      ...(role ? ["Requests"] : []),
      "Reports",
    ]) {
      await p.evaluate((x) => (location.hash = "#/" + x), page);
      await p.waitForTimeout(80);
      for (const width of [360, 768, 1280]) {
        await p.setViewportSize({ width, height: 900 });
        const wide = await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        assert.ok(wide <= 0, `${role} ${page} ${width}: ${wide}px too wide`);
      }
      const problems = await p.evaluate(async () =>
        (await axe.run(document, { exclude: [["iframe"]] })).violations.flatMap(
          (v) =>
            v.nodes.map((n) => v.id + " " + n.target + " " + n.failureSummary),
        ),
      );
      assert.deepEqual(problems, [], role + " " + page);
    }
  }
  assert.deepEqual(errors, []);
  console.log("Addresses, running class, week grid, widths, accessibility OK");
} finally {
  await browser.close();
}
