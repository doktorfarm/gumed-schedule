import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
const browser = await launch();
const url = process.env.TEST_URL;
const phone = { width: 390, height: 844 };
const open = async (role, page, time, options = {}) => {
  const context = await browser.newContext({
    reducedMotion: "reduce",
    timezoneId: "Europe/Warsaw",
    ...options,
  });
  const p = await context.newPage();
  p.setDefaultTimeout(12000);
  if (time) await p.clock.setFixedTime(new Date(time));
  await p.goto(url + "#start");
  await p.evaluate((role) => {
    localStorage.language = "0";
    sessionStorage.demo = role;
  }, String(role));
  await p.goto("about:blank");
  await p.goto(url + "#/" + page);
  await p.waitForSelector(".workspace");
  return p;
};
const click = (p, a) => p.locator(`[data-a="${a}"]:visible`).first().click();
const inside = (p, selector) =>
  p.locator(selector).evaluate((e) => {
    const r = e.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight;
  });
const morning = "2026-12-22T09:20:00Z";

const forms = async () => {
  for (const viewport of [{ width: 1440, height: 900 }, phone]) {
    const p = await open(1, "Requests", morning, { viewport });
    // The send button is in reach without scrolling.
    await click(p, "new");
    assert.ok(await inside(p, "dialog .send .primary"));
    // An untouched form closes at once, a filled one asks first.
    await p.keyboard.press("Escape");
    assert.equal(await p.locator("dialog[open]").count(), 0);
    await click(p, "new");
    await p.fill("dialog [name=Name]", "My class");
    for (const leave of [
      () => p.keyboard.press("Escape"),
      () => click(p, "close"),
    ]) {
      await leave();
      assert.ok(await p.locator(".discard").isVisible());
      await click(p, "keep");
      assert.ok(await p.locator(".discard").isHidden());
      assert.equal(await p.inputValue("dialog [name=Name]"), "My class");
    }
    await p.keyboard.press("Escape");
    await click(p, "discard");
    assert.equal(await p.locator("dialog[open]").count(), 0);
    // The message names the result and stands above the open preview.
    await click(p, "new");
    for (const [name, value] of Object.entries({
      Name: "My class",
      Date: "2026-12-23",
      From: "19:00",
      To: "20:00",
      Reason: "Extra",
    }))
      await p.fill(`dialog [name=${name}]`, value);
    await p.click("dialog .send .primary");
    await p.waitForSelector("#toast:popover-open");
    assert.equal(await p.innerText("#toast"), "Published in the timetable");
    assert.equal(await p.locator("dialog[open]").count(), 1);
    await p.context().close();
  }
};

const requests = async () => {
  const p = await open(2, "Requests", morning, { viewport: phone });
  // One draft has nothing to merge with.
  assert.equal(await p.locator("#requests input").count(), 0);
  await p.locator("[data-a^='job:']").first().click();
  // Only what changes, old value first, with the decision in reach.
  const rows = p.locator(".compare > dl > div");
  assert.equal(await rows.count(), 2);
  assert.match(await rows.last().innerText(), /201[\s\S]*104/);
  assert.ok(await inside(p, "[data-a^='reject']"));
  await p.goto(url + "#/Calendar");
  await p.waitForSelector(".row, .event");
  // Rows only carry a checkbox where the action for them is.
  assert.equal(
    (await p.locator("main input[type=checkbox]:visible").count()) > 0,
    (await p.locator("[data-a=bulk]").count()) > 0,
  );
  await p.context().close();
};

const student = async () => {
  // During a class the card also says where to go after it.
  const p = await open(0, "Home", morning);
  assert.match(await p.innerText(".afterThis"), /11:00[\s\S]*104/);
  await p.click(".afterThis");
  assert.match(await p.innerText("dialog"), /Biochemistry/);
  await click(p, "close");
  // Search starts with what is still ahead.
  await click(p, "search");
  await p.fill("dialog input", "anat");
  const order = await p.evaluate(() => {
    const all = [...document.querySelectorAll("#results > *")];
    const past = all.findIndex((e) => e.tagName === "H4");
    return {
      past,
      first: all.findIndex((e) => /22 Dec|Dec 22/.test(e.innerText)),
    };
  });
  assert.ok(order.first >= 0);
  assert.ok(order.past < 0 || order.first < order.past);
  await p.context().close();
};

const landing = async () => {
  const p = await open(0, "Home", null, {
    viewport: phone,
    reducedMotion: "no-preference",
  });
  // Weeks slide the way time runs and settle in place.
  await click(p, "Calendar");
  await p.waitForTimeout(700);
  await click(p, "next");
  await p.waitForTimeout(900);
  assert.equal(
    await p.evaluate(
      () =>
        [...document.querySelectorAll("main *")].filter((e) => {
          const s = getComputedStyle(e);
          return (
            e.style.transform &&
            !/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/.test(s.transform)
          );
        }).length,
    ),
    0,
  );
  // There is a way past the day from its first scene.
  await p.goto("about:blank");
  await p.goto(url + "#plan");
  await p.waitForSelector(".skipDay");
  await p.waitForTimeout(600);
  await p.evaluate(() => {
    const day = document.querySelector(".day");
    scrollTo({ top: day.offsetTop + innerHeight, behavior: "instant" });
  });
  await p.waitForTimeout(400);
  assert.ok(await inside(p, ".skipDay"));
  await p.click(".skipDay");
  await p.waitForFunction(
    () =>
      Math.abs(document.querySelector("#demo").getBoundingClientRect().top) <
      200,
  );
  await p.context().close();
};

// The sign and the plan below it always speak about the same day.
const nextDay = async () => {
  const heading = (p) => p.locator(".desk h2").first().textContent();
  const p = await open(0, "Home", "2026-12-22T22:53:00Z", { viewport: phone });
  assert.match(await p.locator(".signWhen").textContent(), /tomorrow/);
  assert.match(await heading(p), /^Tomorrow, .*23/);
  await click(p, "today");
  assert.match(await heading(p), /^Today, .*22/);
  await p.context().close();
  const day = await open(0, "Home", morning);
  assert.match(await heading(day), /^Today, .*22/);
  await day.context().close();
};

try {
  await Promise.all([forms(), requests(), student(), landing(), nextDay()]);
} finally {
  await browser.close();
}
