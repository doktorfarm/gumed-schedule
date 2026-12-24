import { launch } from "./browser.mjs";
import { accountServer, staffCode } from "./lib/supabase.mjs";
import { seed } from "../demo.ts";
import { academicOf, partsOf, tracksOf } from "../years.ts";
import assert from "node:assert/strict";
// Year coordinators: the rules on both sides, the page that confirms them and
// the timetable as a coordinator sees it.
const now = "2027-06-07T07:15Z";
const lessons = seed("2027-06-07").events;
const server = accountServer({ now, lessons });
const db = await server.open();

// The browser and the database read the same years out of a class.
for (const [group, extra, date] of [
  ["M2", [], "2026-09-30"],
  ["M2", ["M3/EN", "M2/A/1"], "2026-10-01"],
  ["M4/EN/2", ["M4/PL"], "2027-01-05"],
  ["M4/ENG", ["M1"], "2027-12-31"],
  ["M12", ["X"], "2027-02-01"],
  ["M7", ["m2"], "2027-02-01"],
]) {
  const e = { group, extra, date };
  const { rows } = await db.query("select * from private.tracks($1)", [
    JSON.stringify(e),
  ]);
  const text = (x) => `${x.program} ${x.year ?? x.study ?? 0} ${x.academic}`;
  assert.deepEqual(
    [...new Set(tracksOf(e).map(text))].sort(),
    [...new Set(rows.map(text))].sort(),
    group,
  );
}
assert.equal(academicOf("2027-09-30"), 2026);
assert.equal(
  partsOf([
    { before: lessons[0], after: { ...lessons[0], group: "M3" }, reason: "" },
  ])[0].length,
  2,
);

const b = await launch();
try {
  const errors = [];
  const axe = new URL(import.meta.resolve("axe-core/axe.min.js")).pathname;
  const open = async (hash) => {
    const context = await b.newContext({
      reducedMotion: "reduce",
      locale: "pl-PL",
    });
    await server.serve(context);
    const p = await context.newPage();
    p.setDefaultTimeout(12000);
    p.on("pageerror", (e) => errors.push(e.message));
    await p.clock.setFixedTime(new Date(now));
    await p.goto(process.env.TEST_URL + hash);
    return p;
  };
  const click = (p, a) => p.locator(`[data-a="${a}"]:visible`).first().click();
  const button = (p, name) => p.getByRole("button", { name });
  const accessible = async (p, where) => {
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
  const shot = (p, name) =>
    process.env.SHOTS &&
    p.screenshot({ path: process.env.SHOTS + "/" + name + ".png" });

  // In June the demo asks to confirm the next year; the old list is a proposal.
  const demo = await open("");
  await demo.evaluate(() => (sessionStorage.demo = "2"));
  await demo.reload();
  await click(demo, "Home");
  await button(demo, "Potwierdź opiekunów na rok 2027/28").click();
  await demo.getByText("Te osoby były opiekunami w roku 2026/27").waitFor();
  assert.equal(await demo.locator(".keeper.maybe").count(), 12);
  await accessible(demo, "proposal");
  await shot(demo, "proposal");
  await button(demo, "Potwierdź: dr Marek Nowak, rok 3 PL").click();
  await button(demo, "Odbierz rok: dr Marek Nowak, rok 3 PL").waitFor();
  await button(demo, "Potwierdź wszystkich z listy (11)").click();
  await demo.locator(".keeper.maybe").first().waitFor({ state: "detached" });
  await button(demo, "Odbierz rok: dr Marek Nowak, rok 3 PL").click();
  assert.equal(await demo.locator(".keeper").count(), 12);
  await button(demo, "2026/27").click();
  assert.equal(await demo.locator(".keeper:not(.maybe)").count(), 12);
  await demo.context().close();

  // An account: the person teaches in year 2 and arranges year 3.
  const sign = async (name, email, teacher) => {
    const p = await open("#signup");
    await p.fill("[name=name]", name);
    await p.fill("[name=email]", email);
    await p.fill("[name=password]", "long-enough");
    await p.locator("[name=role]").nth(1).check();
    await p.selectOption("[name=teacher]", teacher);
    await p.click(".enter");
    await p.waitForSelector(".workspace");
    const { id } = [...server.users.values()].at(-1);
    await server.as(id, "select public.confirm_staff($1)", [staffCode]);
    return { p, id };
  };
  const newest = (p) =>
    p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const admin = await sign("Ewa Lis", "ewa@example.com", "");
  await db.query("update public.profiles set role = 2 where id = $1", [
    admin.id,
  ]);
  const marek = await sign("Marek", "marek@example.com", "Dr. Marek Nowak");
  const { p } = marek;
  // Somebody without classes has no own ones to change.
  await admin.p.reload();
  await admin.p.waitForSelector("body.admin");
  assert.equal(await admin.p.locator(".scope").count(), 0);
  await click(admin.p, "Years");
  await button(admin.p, "2026/27").click();
  await admin.p.locator("#coordinator [name=study]").selectOption("3");
  await admin.p.locator("#coordinator .primary").click();
  await button(admin.p, "Odbierz rok: dr Marek Nowak, rok 3 PL").waitFor();
  await accessible(admin.p, "administrator");
  await shot(admin.p, "administrator");
  await admin.p.locator("#whole button").click();
  await button(admin.p, "Odbierz prawo: dr Marek Nowak").click();
  await admin.p.locator("#whole").waitFor();

  await p.reload();
  await p.waitForSelector("body.admin");
  assert.match(await p.innerText(".top .profile"), /Opiekun roku/);
  await click(p, "Calendar");
  await button(p, "Plan roku 3 PL").waitFor();
  // A new class starts in the own year; other groups are not offered.
  await click(p, "new");
  assert.deepEqual(
    await p.locator("dialog[open] [name=Group] option").allInnerTexts(),
    ["M3/PL"],
  );
  await click(p, "close");
  // The class of year 2 cannot be dragged, not even an own one.
  await p.locator(".filters > summary").click();
  await click(p, "clearFilters");
  await p.locator(".timetable .event").first().waitFor();
  assert.equal(await p.locator(".timetable .movable").count(), 0);
  await p.locator(".timetable .event", { hasText: "Anatomia" }).first().click();
  await p.locator("dialog[open] .locked").waitFor();
  assert.match(
    await p.innerText("dialog[open] .locked"),
    /Tylko podgląd\. Rok 2 PL: brak opiekuna/,
  );
  await accessible(p, "view only");
  await p.setViewportSize({ width: 1440, height: 900 });
  await shot(p, "view-only");
  await click(p, "close");
  // Arranging: only own courses and groups, saved without touching the rest.
  await click(p, "mode:Arrange");
  await p.locator(".tabs button", { hasText: "Wymogi" }).click();
  await p.getByText("Widzisz przedmioty i grupy swoich lat").waitFor();
  assert.deepEqual(
    await p.locator(".addCourse [name=for] option").allInnerTexts(),
    ["M3/PL"],
  );
  await p.locator(".addCourse [name=total]").fill("2");
  await p.locator(".addCourse button").click();
  await p.locator(".tabs button", { hasText: "Do ułożenia" }).click();
  await p.locator("[data-course]").click();
  await p.locator(".chosen .free .outline").first().click();
  await shot(p, "arrange");
  await p.getByRole("button", { name: "Zapisz i przejdź" }).click();
  await p.locator('dialog[open] [data-a^="publish:"]').click();
  await p.getByText("Zmiana jest już w planie").waitFor();
  await click(p, "close");
  const [{ campus }] = await server.as(marek.id, "select public.campus()");
  assert.equal(campus.settings.needs.courses[0].academic, 2026);
  assert.equal(campus.events.at(-1).group, "M3/PL");
  // In the own view the same person changes own classes of any year.
  await click(p, "Calendar");
  await click(p, "scope:own");
  await p.waitForSelector("body:not(.admin)");
  await p.locator(".timetable .movable").first().waitFor();
  await p.setViewportSize({ width: 390, height: 844 });
  await click(p, "scope:all");
  await shot(p, "phone");
  // Taken back: the second view is gone at once.
  await button(admin.p, "Odbierz rok: dr Marek Nowak, rok 3 PL").click();
  await admin.p
    .locator(".keeper", { hasText: "Marek" })
    .waitFor({ state: "detached" });
  await newest(p);
  await p.waitForSelector("body:not(.admin)");
  assert.equal(await p.locator(".scope").count(), 0);
  assert.deepEqual(errors, []);
  console.log("Coordinators: years, proposal, own view, rights OK");
} finally {
  await b.close();
}
