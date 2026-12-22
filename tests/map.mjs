import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
// The campus map: every building, the full screen and the walks of the day.
const b = await launch();
const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
try {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    const phone = viewport.width < 500;
    const context = await b.newContext({
      viewport,
      isMobile: phone,
      hasTouch: phone,
      reducedMotion: "reduce",
      timezoneId: "Europe/Warsaw",
    });
    const p = await context.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(12000);
    let online = true;
    await p.route("https://tile.openstreetmap.org/**", (r) =>
      online ? r.fulfill({ body: pixel, contentType: "image/png" }) : r.abort(),
    );
    await p.clock.setFixedTime(new Date("2026-12-22T06:00Z"));
    await p.goto(process.env.TEST_URL);
    await p.evaluate(() => {
      localStorage.language = "1";
      sessionStorage.demo = "0";
    });
    await p.goto("about:blank");
    await p.goto(process.env.TEST_URL + "#/Campus");
    const inline = p.locator("#walk > .mapBox");
    await inline.locator(".pin").nth(4).waitFor();
    assert.equal(await inline.locator(".pin").count(), 5);
    // The building of the next class is chosen, and picking another works.
    assert.equal(await inline.locator(".pin.chosen").count(), 1);
    await inline.locator('[data-pin="3"]').click();
    assert.match(
      await inline.locator(".mapSide").innerText(),
      /Centrum Medycyny Nieinwazyjnej/,
    );
    assert.match(
      await inline.locator(".mapSide a").first().getAttribute("href"),
      /destination=54\.36\d+%2C18\.62\d+$/,
    );
    // Full screen keeps the choice; the keyboard works; Escape closes it.
    await p.getByRole("button", { name: "Cały ekran" }).click();
    const whole = p.locator("dialog.wholeMap[open]");
    await whole.locator('.pin.chosen[data-pin="3"]').waitFor();
    // All the buildings are inside the picture.
    const area = await whole.locator(".mapArea").boundingBox();
    for (const pin of await whole.locator(".pin").all()) {
      const { x, y } = await pin.boundingBox();
      assert.ok(x > area.x && x < area.x + area.width, "pin in view");
      assert.ok(y > area.y && y < area.y + area.height, "pin in view");
    }
    for (const a of await whole.locator(".leaflet-bar a, .locate").all())
      assert.ok((await a.boundingBox()).height >= 44, "large enough to tap");
    const box = await whole.boundingBox();
    assert.ok(box.width >= viewport.width - 33, "full width");
    assert.ok(box.height >= viewport.height - 33, "full height");
    await whole.locator('[data-pin="0"]').focus();
    await p.keyboard.press("Enter");
    await whole.locator('.pin.chosen[data-pin="0"]').waitFor();
    assert.match(await whole.innerText(), /Atheneum Gedanense Novum/);
    assert.equal(
      await p.evaluate(() => document.activeElement.dataset.pin),
      "0",
    );
    // One walk on its own, then all of them again.
    const walks = whole.locator(".legs button");
    const lines = whole.locator(".leaflet-overlay-pane path");
    const count = await walks.count();
    assert.ok(count > 0, "the day has a walk");
    assert.match(await walks.first().innerText(), /\d+ min pieszo/);
    assert.equal(await lines.count(), count * 2);
    const drawn = await whole
      .locator(".leaflet-overlay-pane svg")
      .boundingBox();
    assert.ok(drawn.width >= viewport.width / 2, "the walks are visible");
    await walks.first().click();
    assert.equal(await lines.count(), 2);
    await walks.first().click();
    assert.equal(await lines.count(), count * 2);
    await p.keyboard.press("Escape");
    await whole.waitFor({ state: "detached" });
    assert.equal(
      await p.evaluate(() => document.activeElement.textContent),
      "Cały ekran",
    );
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    // "Directions" of a class opens the same map, with the way from the class
    // before it. Its full screen closes on its own.
    const seen = p.locator("body > dialog[open]");
    await p.evaluate(() => (location.hash = "#/Home"));
    await p.locator('.hero [data-a^="place:"]').click();
    await seen.locator(".placeMap .pin.chosen").waitFor();
    assert.equal(await seen.locator(".fromBefore").count(), 0, "first class");
    await seen.locator("[data-a=close]").first().click();
    await p.locator('main [data-a^="event:"].event').nth(1).click();
    await seen.locator('[data-a^="place:"]').click();
    await seen.locator(".placeMap .pin.chosen").waitFor();
    assert.match(
      await seen.innerText(),
      /Z poprzednich zajęć[\s\S]*\d+ min pieszo/,
    );
    assert.equal(
      await seen.locator(".placeMap .leaflet-overlay-pane path").count(),
      2,
    );
    await seen.getByRole("button", { name: "Cały ekran" }).click();
    await whole.locator(".pin.chosen").waitFor();
    await p.keyboard.press("Escape");
    await whole.waitFor({ state: "detached" });
    // Another pin leads to that building.
    const other = seen.locator(".placeMap .pin:not(.chosen)").first();
    const name = (await other.getAttribute("aria-label")).split(", ")[1];
    await other.focus();
    await p.keyboard.press("Enter");
    await seen.locator("dl", { hasText: name }).waitFor();
    await p.keyboard.press("Escape");
    await seen.waitFor({ state: "detached" });
    // Everywhere else a building is named, its window has the map too.
    for (const page of ["Campus", "Calendar"]) {
      await p.evaluate((x) => (location.hash = "#/" + x), page);
      await p.waitForFunction((x) => location.hash === "#/" + x, page);
      await p.locator('main [data-a^="place:"], .legend button').last().click();
      await seen.locator(".placeMap .pin.chosen").waitFor();
      await seen.locator("[data-a=close]").first().click();
    }
    await p.evaluate(() => (location.hash = "#/Campus"));
    await inline.locator(".pin").nth(4).waitFor();
    // Without the tiles the buildings and the directions stay.
    online = false;
    await p.reload();
    await inline.getByText("Mapa się nie wczytała").waitFor();
    assert.equal(await inline.locator(".pin").count(), 5);
    // The whole timetable belongs to many people, so it has no walks.
    await p.evaluate(() => (sessionStorage.demo = "2"));
    await p.reload();
    await inline.locator(".pin").nth(4).waitFor();
    assert.equal(await p.locator(".legs").count(), 0);
    assert.deepEqual(errors, []);
    await context.close();
  }
  console.log("Campus map, full screen, walks and missing tiles OK");
} finally {
  await b.close();
}
