import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
// A change with a conflict: its list entry says what to do, and one choice of a
// free room or time publishes it. Also the first screen on narrow phones.
const b = await launch();
try {
  const p = await b.newPage({
    reducedMotion: "reduce",
    viewport: { width: 402, height: 760 },
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(12000);
  await p.clock.setFixedTime(new Date("2026-12-22T07:15Z"));
  const start = async (role) => {
    await p.goto(process.env.TEST_URL);
    await p.evaluate((r) => (sessionStorage.demo = r), role);
    await p.goto(process.env.TEST_URL);
    await p.waitForSelector(".workspace");
  };
  const click = (a) => p.locator(`[data-a="${a}"]:visible`).first().click();
  const saved = () => p.evaluate(() => JSON.parse(localStorage.campus));
  for (const role of ["1", "2"]) {
    await p.goto(process.env.TEST_URL);
    await p.evaluate(() => localStorage.removeItem("campus"));
    await start(role);
    await click("Requests");
    const open = (await saved()).jobs.filter((j) =>
      ["Pending", "Draft"].includes(j.status),
    );
    const mine = role === "1" ? 1 : open.length;
    const todo = p.locator("#requests section").first();
    assert.match(await todo.innerText(), /Do zrobienia/);
    assert.equal(await todo.locator(".row").count(), mine);
    // Every open change has exactly one main button.
    assert.equal(await todo.locator(".primary").count(), mine);
    const wanted = (await saved()).jobs[0].items[0];
    await click("next:solve:0");
    await p.click("dialog[open] form .primary");
    assert.ok(await p.isVisible("#solve"), "a choice is needed");
    // The employee takes a room, the planner a time.
    const list = p
      .locator("#solve fieldset")
      [role === "1" ? "first" : "last"]();
    await list.locator("label").first().click();
    const pick = JSON.parse(await list.locator(":checked").inputValue());
    await p.click("dialog[open] form .primary");
    assert.match(await p.innerText("dialog[open] .stage"), /już w planie/);
    const now = await saved();
    const lesson = now.events.find((e) => e.id === wanted.after.id);
    if (pick.place) assert.equal(lesson.place, pick.place);
    else assert.equal(lesson.start, pick.start);
    assert.equal(now.jobs[0].status, "Approved");
    assert.equal(now.changes[0].after.id, wanted.after.id);
    await click("undo:0");
    assert.deepEqual(
      (({ place, start, end }) => ({ place, start, end }))(
        (await saved()).events.find((e) => e.id === wanted.after.id),
      ),
      (({ place, start, end }) => ({ place, start, end }))(wanted.before),
    );
  }
  // On the first screen nothing in the header leaves its button or the page.
  for (const signed of [true, false]) {
    if (!signed) await p.evaluate(() => sessionStorage.clear());
    for (const width of [
      320, 360, 375, 390, 393, 402, 414, 430, 500, 640, 700,
    ]) {
      await p.setViewportSize({ width, height: 760 });
      await p.goto(process.env.TEST_URL + "#start");
      await p.reload();
      await p.waitForSelector(".mast .glow");
      const wrong = await p.evaluate(() => {
        const items = [
          ...document.querySelectorAll(
            ".mast > :is(.home, .langSwitch, .glow)",
          ),
        ];
        return items.flatMap((e, i) => {
          const text = document.createRange();
          text.selectNodeContents(e);
          const t = text.getBoundingClientRect(),
            r = e.getBoundingClientRect(),
            next = items[i + 1]?.getBoundingClientRect();
          return t.right > r.right + 1 ||
            t.left < r.left - 1 ||
            r.right > innerWidth ||
            (next && t.right > next.left)
            ? [e.className]
            : [];
        });
      });
      assert.deepEqual(wrong, [], `${width}, signed in: ${signed}`);
    }
  }
  assert.deepEqual(errors, []);
  console.log("Solving a conflict and the narrow header OK");
} finally {
  await b.close();
}
