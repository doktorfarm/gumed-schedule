import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
const b = await launch();
// These tests stop the clock, which would also stop the animations.
try {
  const p = await b.newPage({
    reducedMotion: "reduce",
    timezoneId: "America/New_York",
  });
  p.setDefaultTimeout(10000);
  p.on("pageerror", console.error);
  await p.clock.setFixedTime(new Date("2026-12-21T07:15Z"));
  await p.goto(process.env.TEST_URL || "http://localhost:5173");
  const click = (a) =>
    p
      .locator('[data-a="' + a + '"]:visible')
      .first()
      .click();
  const role = async (r) => {
    await click("Profile");
    await click("accounts");
    await click("role:" + r);
  };
  await p.click('[data-login="2"]');
  await click("new");
  await p.fill("[name=Name]", "Overlap");
  await p.fill("[name=From]", "09:00");
  await p.fill("[name=To]", "10:30");
  await p.fill("[name=Reason]", "Check");
  await p.click("form .primary");
  assert.equal(await p.locator('[data-a^="publish:"]').count(), 0);
  await click("reject:0");
  await click("Calendar");
  await p.locator(".event").first().click();
  await p.locator('[data-a^="edit:"]').click();
  await p.check("[name=cancelled]");
  await p.fill("[name=Reason]", "Cancelled");
  await p.click("form .primary");
  await click("publish:0");
  await role(0);
  assert.equal(await p.innerText(".hero h2"), "Biochemia");
  await click("Profile");
  await click("Settings");
  await p.selectOption("[name=membership]", "M6/EN");
  await click("Profile");
  await click("Reports");
  assert.equal(await p.locator("tbody tr").count(), 0);
  await click("Profile");
  await click("Settings");
  await p.selectOption("[name=membership]", "M2/A/1");
  await click("Profile");
  await click("Reports");
  assert.ok((await p.locator("tbody tr").count()) > 0);
  await click("search");
  await p.fill("dialog input", "Biochemistry");
  await p.waitForSelector("#results button:visible");
  await click("close");
  await click("Profile");
  await click("electives");
  await p.locator('[data-a^="join:"]').first().click();
  await click("Calendar");
  await click("mode:Agenda");
  assert.equal(await p.locator(".event .tag.c4").count(), 1);
  await role(2);
  await p.click(".more summary");
  await click("resources");
  await click("resource:places");
  await click("locationEdit:5");
  await p.fill("[name=Name]", "Campus Q");
  await p.fill("[name=Room]", "102");
  await p.click("form .primary");
  await click("Campus");
  await click("place:5");
  assert.match(await p.innerText("dialog"), /Campus Q/);
  await click("close");
  // An address entered by an administrator replaces the built-in one.
  await click("place:0");
  await click("locationEdit:0");
  await p.fill("[name=Address]", "Testowa 5, Gdańsk");
  await p.click("form .primary");
  await click("place:0");
  assert.match(await p.innerText("dialog"), /Testowa 5/);
  assert.doesNotMatch(await p.innerText("dialog"), /Atheneum/);
  await click("close");
  await click("Calendar");
  for (const hour of ["06", "07"]) {
    await click("Calendar");
    await click("new");
    await p.fill("[name=Name]", "Class" + hour);
    await p.fill("[name=From]", hour + ":00");
    await p.fill("[name=To]", hour + ":30");
    await p.fill("[name=Reason]", "Check");
    await p.click("form .primary");
    await click("close");
  }
  await p.locator("#requests input").nth(0).check();
  await p.locator("#requests input").nth(1).check();
  await p.click("#requests button.outline");
  await click("publish:0");
  await p.waitForSelector("#requests small");
  assert.match(await p.innerText("#requests"), /Wersja/);
  console.log("Conflict, rejection, cancellation, membership, report OK");
} finally {
  await b.close();
}
