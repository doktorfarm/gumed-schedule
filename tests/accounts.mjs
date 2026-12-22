import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
// Own accounts: creating, signing in, personal choices, profile and removal.
const b = await launch();
try {
  const context = await b.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
  });
  const errors = [];
  const watch = (p) => {
    p.setDefaultTimeout(12000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    return p;
  };
  const p = watch(await context.newPage());
  await p.clock.setFixedTime(new Date("2026-12-21T07:15Z"));
  const url = process.env.TEST_URL;
  const click = (a, q = p) =>
    q.locator(`[data-a="${a}"]:visible`).first().click();
  const axe = new URL(import.meta.resolve("axe-core/axe.min.js")).pathname;
  const accessible = async (where) => {
    if (!(await p.evaluate(() => !!window.axe)))
      await p.addScriptTag({ path: axe });
    for (const dark of [false, true]) {
      await p.evaluate((d) => document.body.classList.toggle("dark", d), dark);
      for (const width of [360, 768, 1440]) {
        await p.setViewportSize({ width, height: 900 });
        assert.ok(
          (await p.evaluate(
            () => document.documentElement.scrollWidth - innerWidth,
          )) <= 0,
          where + " " + width,
        );
        assert.deepEqual(
          await p.evaluate(async () =>
            (await axe.run()).violations.flatMap((v) =>
              v.nodes.map((n) => v.id + " " + n.target),
            ),
          ),
          [],
          where + " " + width + (dark ? " dark" : ""),
        );
      }
    }
    await p.evaluate(() => document.body.classList.remove("dark"));
  };

  await p.goto(url);
  await p.click('.mast a[href="#signin"]');
  await p.fill("[name=email]", "nobody@example.com");
  await p.fill("[name=password]", "whatever");
  await p.click(".enter");
  await p.waitForSelector(".problem");
  await accessible("sign in");

  // A new student gets their own group; a short password is refused.
  await p.click('.entryCard a[href="#signup"]');
  await p.waitForSelector(".problem", { state: "detached" });
  await accessible("sign up");
  await p.fill("[name=name]", "Jan Próba");
  await p.fill("[name=email]", "Jan@Example.com");
  await p.selectOption("[name=group]", "M2/B");
  await p.fill("[name=password]", "short");
  await p.click(".enter");
  assert.equal(await p.locator(".entryCard").count(), 1);
  await p.fill("[name=password]", "long-enough");
  await p.click(".enter");
  await p.waitForSelector(".workspace");
  assert.match(await p.innerText("main h1"), /, Jan$/);
  const stored = await p.evaluate(() => localStorage.accounts);
  assert.ok(!stored.includes("long-enough"), "the password is never stored");

  // Personal choices stay apart from the demo student.
  await click("Notifications");
  await click("Profile");
  await click("electives");
  assert.ok(await p.locator("dialog").isVisible());
  await click("close");
  await accessible("profile");
  await click("Settings");
  await accessible("settings");
  assert.equal(await p.inputValue("#details [name=group]"), "M2/B");
  await p.selectOption("#details [name=group]", "M2/A/1");
  await p.fill("#details [name=person]", "Janina Próba");
  await p.click("#details .primary");
  await p.waitForSelector(".done:not(:empty)");
  await p.setInputFiles('input[type="file"]', {
    name: "a.svg.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  await p.waitForSelector(".top .avatar img");
  await click("Notifications");
  await click("read");
  assert.equal(await p.locator(".note.unseen").count(), 0);
  const data = await p.evaluate(() => JSON.parse(localStorage.campus));
  assert.deepEqual(data.read, [0, 0, 0]);
  assert.deepEqual(data.joined, []);
  await click("Profile");
  assert.match(await p.innerText(".person"), /Janina Próba[\s\S]*M2\/A\/1/);
  // A bar of the week opens that day.
  await p.locator(".load button").nth(1).click();
  assert.match(p.url(), /#\/Calendar$/);
  assert.match(await p.innerText(".calendar h2"), /22 grudnia/);

  // The session lasts through a reload, but not in a new tab.
  await p.reload();
  await p.waitForSelector(".workspace");
  const other = watch(await context.newPage());
  await other.goto(url);
  await other.waitForSelector(".landing");
  await other.close();

  // Password change, then signing in with the new one and staying signed in.
  await click("Profile");
  await click("Settings");
  await p.fill("#password [name=old]", "wrong-one");
  await p.fill("#password [name=next]", "even-longer");
  await p.click("#password .primary");
  await p.waitForSelector(".formError");
  await p.fill("#password [name=old]", "long-enough");
  await p.click("#password .primary");
  await p.waitForSelector(".done:not(:empty)");
  await click("logout");
  await p.waitForSelector(".landing");
  await p.click('.mast a[href="#signin"]');
  await p.fill("[name=email]", "jan@example.com");
  await p.fill("[name=password]", "long-enough");
  await p.click(".enter");
  await p.waitForSelector(".problem");
  await p.fill("[name=password]", "even-longer");
  await p.check("[name=stay]");
  await p.click(".enter");
  await p.waitForSelector(".workspace");
  const again = watch(await context.newPage());
  await again.goto(url);
  await again.waitForSelector(".workspace");
  await again.close();

  // The same address cannot be used twice; removal clears the account.
  await click("Profile");
  await click("logout");
  await p.waitForSelector(".landing");
  await p.click('.pitch a[href="#signup"]');
  await p.fill("[name=name]", "Ktoś");
  await p.fill("[name=email]", "JAN@example.com");
  await p.fill("[name=password]", "long-enough");
  await p.click(".enter");
  await p.waitForSelector(".problem");
  // An employee follows the chosen lecturer and sends signed requests.
  await p.fill("[name=email]", "lis@example.com");
  await p.locator("[name=role]").nth(1).check();
  await p.selectOption("[name=teacher]", "Dr. Julia Lis");
  await p.click(".enter");
  await p.waitForSelector(".workspace");
  assert.match(await p.innerText(".hero"), /Julia Lis|Biochemia/);
  await click("Requests");
  assert.equal(await p.locator("#requests .request").count(), 0);
  await click("Home");
  await p.locator(".white").click();
  await p.locator('[data-a^="edit:"]').click();
  await p.selectOption("dialog [name=Location]", { label: "Biblioteka" });
  await p.fill("dialog [name=Reason]", "Test");
  await p.click("dialog form .primary");
  await click("close");
  assert.match(await p.innerText("#requests"), /Ktoś, powód: Test/);
  await click("Profile");
  await click("Settings");
  await p.getByRole("button", { name: "Usuń konto" }).click();
  await p.click(".delete");
  await p.waitForSelector(".landing");
  assert.equal(
    await p.evaluate(() => JSON.parse(localStorage.accounts).length),
    1,
  );
  assert.deepEqual(errors, []);
  console.log("Accounts, sessions, profile, password and removal OK");
} finally {
  await b.close();
}
