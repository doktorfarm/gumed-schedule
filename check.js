import { chromium } from "playwright";
let browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
let p = await browser.newPage();
p.setDefaultTimeout(8000);
p.on("pageerror", console.error);
await p.clock.setFixedTime(new Date("2026-12-21T07:15:00Z"));
await p.goto(process.env.TEST_URL || "http://localhost:5173");
await p.selectOption("select", "0");
await p.click('[data-login="0"]');
await p.waitForSelector(".hero");
let click = (a) =>
  p
    .locator('[data-a="' + a + '"]:visible')
    .first()
    .click();
for (let width of [390, 768, 1024, 1440]) {
  await p.setViewportSize({ width, height: 970 });
  console.log(width, await p.evaluate(() => document.body.scrollWidth));
  await p.screenshot({ path: "/tmp/" + width + ".png" });
}
for (let code of ["PL", "NB", "SV", "IT", "DE", "EN"]) {
  await click("language");
  await p.selectOption("dialog select", code);
  await p.setViewportSize({ width: 390, height: 900 });
  console.log(code, await p.evaluate(() => document.body.scrollWidth));
  await p.setViewportSize({ width: 1440, height: 970 });
}
await click("Notifications");
await click("unread");
await click("note:0");
await p.keyboard.press("Escape");
await p.waitForSelector('[data-a="note:0"]', { state: "hidden" });
await click("Home");
await p.addScriptTag({
  path: new URL(import.meta.resolve("axe-core/axe.min.js")).pathname,
});
console.log(
  await p.evaluate(async () =>
    (await axe.run()).violations.map((v) => [
      v.id,
      v.nodes.map((n) => n.target),
      v.nodes[0].failureSummary,
    ]),
  ),
);
let role = async (r) => {
  await click("Profile");
  await click("accounts");
  await click("role:" + r);
};
await role(1);
await p.locator(".white").press("Enter");
await p.keyboard.press("Escape");
console.log(await p.evaluate(() => document.activeElement.className));
await p.locator(".white").click();
await p.locator('[data-a^="edit:"]').click();
await p.fill("[name=Name]", "Changed");
await p.fill("[name=Reason]", "Correction");
await p.click("form button");
await click("close");
await role(2);
await click("Requests");
await click("job:0");
await click("publish:0");
for (let i of [1, 0]) {
  await role(i);
  console.log(await p.innerText(".hero h2"));
}
await p.clock.setFixedTime(new Date("2026-12-21T20:00:00Z"));
await p.reload();
if ((await p.innerText(".hero")).includes("Changed")) throw Error("past class");
await click("Calendar");
await click("export");
const download = p.waitForEvent("download");
await click("ics:Week");
const content = (await import("node:fs")).readFileSync(
  await (await download).path(),
  "utf8",
);
if (
  !content.includes("DTSTART:20261221T080000Z") ||
  !content.includes("SUMMARY:Changed")
)
  throw Error("ICS");
await browser.close();
