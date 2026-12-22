import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
// "Arrange for me": what the solver promises, then the proposal in the app.
const b = await launch();
try {
  const p = await b.newPage({
    reducedMotion: "reduce",
    viewport: { width: 1440, height: 1000 },
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(8000);
  await p.clock.setFixedTime(new Date("2026-12-22T07:15Z"));
  await p.goto(process.env.TEST_URL);

  // Made-up timetables, from almost empty to impossible to finish.
  const wrong = await p.evaluate(async () => {
    const { solve: steps, finish, holidays } = await import("/solver.ts"),
      { check, demoNeeds } = await import("/arrange.ts"),
      { conflicts } = await import("/conflicts.ts");
    const solve = (...x) => finish(steps(...x));
    const found = [],
      say = (ok, text) => ok || found.push(text);
    say(holidays(2027).includes("2027-03-29"), "Easter 2027");
    say(holidays(2027).includes("2027-05-27"), "Corpus Christi 2027");
    let seed = 7;
    const any = (list) =>
      list[(seed = (seed * 48271) % 2147483647) % list.length];
    const places = ["A", "B", "C", "D"],
      leaves = ["X/1/a", "X/1/b", "X/2", "Y"],
      groups = ["X", "X/1", ...leaves],
      teachers = ["T1", "T2", "T3", "T4"],
      kinds = ["Lecture", "Laboratory"],
      starts = ["08:00", "09:30", "11:00", "12:30", "14:00"];
    let solved = 0,
      missing = 0;
    for (let i = 0; i < 12; i++) {
      const needs = {
        ...demoNeeds(),
        meal: any([null, 30, 45]),
        groups: { "X/1/a": 12, "X/1/b": 12, "X/2": 24, Y: 30 },
        seats: {
          A: { seats: 80 },
          B: { seats: 30 },
          C: { seats: 24, type: "Laboratory" },
        },
        courses: Array.from({ length: 2 + i * 2 }, (_, n) => ({
          id: n + 1,
          name: "Course " + n,
          type: any(kinds),
          group: any(groups),
          teacher: any(teachers),
          length: any([45, 90, 135]),
          hours: any([4, 30, 90]),
        })),
      };
      const w = {
        needs,
        places,
        leaves,
        tn: (x) => x,
        walk: (a, b) => (a === b ? 0 : a === "D" || b === "D" ? 20 : 5),
      };
      const plan = Array.from({ length: 40 }, (_, n) => {
        const start = any(starts);
        return {
          id: n + 1,
          name: "Old " + (n % 6),
          type: any(kinds),
          group: any(groups),
          teacher: any(teachers),
          place: any(places),
          date: "2027-01-" + String(4 + (n % 19)).padStart(2, "0"),
          start,
          end: start.replace(/^../, (h) => String(+h + 1).padStart(2, "0")),
          series: null,
          async: false,
          cancelled: n % 13 === 0,
        };
      });
      const asked = {
        day: "2026-12-22",
        now: "2026-12-22T08:15",
        semester: (d) => (d < "2027-02-10" ? "W" : "S"),
        better: i % 3 > 0,
        skip: [],
        first: 1000,
        used: 0,
      };
      const r = solve(w, plan, asked),
        lessons = r.rows.flatMap((x) => x.lessons),
        ids = new Set(lessons.map((e) => e.id)),
        after = [...plan.filter((e) => !ids.has(e.id)), ...lessons];
      solved += lessons.length;
      missing += r.rows.reduce((n, x) => n + x.missing, 0);
      say(
        JSON.stringify(solve(w, plan, asked)) === JSON.stringify(r),
        i + ": the same answer twice",
      );
      say(ids.size === lessons.length, i + ": numbers repeat");
      say(
        !conflicts(after).some((c) => ids.has(c.a.id) || ids.has(c.b.id)),
        i + ": a proposed class is in conflict",
      );
      // A requirement may be broken only where it was broken before.
      const old = new Set(
        check(w, [...new Set(plan.map((e) => e.date))], plan).map((x) => x.key),
      );
      const dates = [...new Set(after.map((e) => e.date))];
      for (const x of check(w, dates, after))
        say(
          old.has(x.key) || !x.ids.some((id) => ids.has(id)),
          `${i}: ${x.title} ${x.text}`,
        );
      for (const e of lessons) {
        const old = plan.find((x) => x.id === e.id);
        say(
          e.type !== "Laboratory" || e.place === "C" || e.place === old?.place,
          i + ": laboratory outside its room",
        );
        say(new Date(e.date).getUTCDay() % 6, i + ": weekend");
        say(
          e.date !== "2027-01-06" && e.date !== "2027-01-01",
          i + ": day off",
        );
        say(e.start >= "08:00" && e.end <= "20:00", i + ": hours");
        say(e.date < "2027-02-10", i + ": next semester");
        say(e.id < 1000 || e.date >= "2026-12-29", i + ": too soon");
      }
      const clash = new Set(conflicts(plan).flatMap((c) => [c.a.id, c.b.id]));
      const week = (d) => Math.floor((Date.parse(d) / 86400000 + 3) / 7);
      for (const x of r.rows)
        for (const [n, a] of x.before.entries()) {
          say(
            !x.lessons.length ||
              x.missing ||
              week(a.date) === week(x.lessons[n].date),
            i + ": another week",
          );
          say(!x.gain === clash.has(a.id), i + ": moved without a need");
        }
      if (!asked.better) say(!r.rows.some((x) => x.gain), i + ": not asked");
      for (const x of r.rows)
        say(!x.missing === !x.why, i + ": a missing class needs a reason");
      // What the person leaves out stays, and the rest is still right.
      const key = r.rows[0]?.key;
      if (key) {
        const less = solve(w, plan, { ...asked, skip: [key] });
        say(!less.rows.some((x) => x.key === key), i + ": left out");
        say(
          less.skipped.some((x) => x.key === key),
          i + ": can be put back",
        );
      }
      const few = solve(w, plan, { ...asked, used: 397 });
      say(few.rows.flatMap((x) => x.lessons).length <= 3, i + ": full draft");
    }
    // Two classes in each other's way: only moving both closes the gaps.
    const day = (id, group, teacher, start, end, more) => ({
      ...{ id, name: "C" + id, type: "Seminar", group, teacher, start, end },
      ...{ place: "P" + id, date: "2027-01-12", series: null, async: false },
      ...more,
    });
    const plan = [
      day(1, "G", "T1", "08:00", "09:30"),
      day(2, "G", "T2", "14:30", "16:00"),
      day(3, "H", "T2", "09:45", "11:15"),
      day(4, "H", "T3", "14:30", "16:00", { type: "Examination" }),
      day(5, "G", "T4", "18:00", "19:30", { type: "Test" }),
    ];
    const small = {
      ...{ places: [1, 2, 3, 4, 5].map((n) => "P" + n), leaves: ["G", "H"] },
      ...{ needs: { ...demoNeeds(), courses: [], groups: {}, seats: {} } },
      ...{ tn: (x) => x, walk: () => 5 },
    };
    const asked = {
      ...{ day: "2026-12-22", now: "2026-12-22T08:15", first: 1000, used: 0 },
      ...{ skip: [], better: true, semester: () => "W" },
    };
    const r = solve(small, plan, asked);
    say(r.will.gap < r.was.gap / 2, `gaps ${r.was.gap} > ${r.will.gap}`);
    say(
      !r.rows.some((x) => x.before.some((e) => e.id > 3)),
      "examinations and tests stay",
    );
    say(
      r.rows.every((x) => x.lessons[0].place === x.before[0].place),
      "undescribed rooms are not exchanged",
    );
    say(!solve(small, plan, { ...asked, better: false }).rows.length, "off");
    say(solved > 300, "only " + solved + " placed");
    say(missing > 0, "nothing was impossible");
    return found;
  });
  assert.deepEqual(wrong.slice(0, 10), []);

  const saved = () => p.evaluate(() => JSON.parse(localStorage.campus));
  const click = (a) => p.locator(`[data-a="${a}"]:visible`).first().click();
  const button = (name) => p.getByRole("button", { name });
  const unsaved = async () =>
    +(await p.locator(".arrange .status p").innerText()).replace(/\D/g, "");
  const axe = async (name) => {
    if (!(await p.evaluate(() => "axe" in window)))
      await p.addScriptTag({
        path: new URL(import.meta.resolve("axe-core/axe.min.js")).pathname,
      });
    const { violations } = await p.evaluate(() => axe.run());
    assert.deepEqual(
      violations.map((v) => [v.id, v.nodes[0].html]),
      [],
      name,
    );
  };
  await p.evaluate(() => (sessionStorage.demo = "2"));
  await p.goto(process.env.TEST_URL + "#/Calendar");
  await p.reload();
  await p.waitForSelector(".workspace");
  // Two published classes in conflict, next week.
  const pair = await p.evaluate(() => {
    const data = JSON.parse(localStorage.campus),
      [a, b] = data.events.filter((e) => e.date === "2026-12-29");
    Object.assign(b, { start: a.start, end: a.end, place: a.place });
    localStorage.campus = JSON.stringify(data);
    return [a.id, b.id];
  });
  await p.reload();
  await click("mode:Arrange");
  const before = await saved();
  await button("Ułóż za mnie").click();
  const rows = p.locator(".offer");
  await rows.first().waitFor();
  const count = await rows.count();
  assert.ok(count > 1);
  assert.match(await p.locator(".offers").innerText(), /Żeby usunąć konflikty/);
  assert.match(await p.locator(".offers").innerText(), /Lepsze miejsca/);
  assert.match(await p.locator(".offers table").innerText(), /Okienka/);
  assert.match(await p.locator(".offers").innerText(), /Czego nie sprawdzono/);
  assert.ok(await p.locator(".tile.offered").count());
  // It is only a proposal.
  assert.deepEqual(await saved(), before);
  await axe("proposal");
  await p.getByText(/^Lepsze miejsca/).click();
  // Leaving one out and putting it back.
  await rows.last().getByRole("checkbox").uncheck();
  await p.getByText("Pominięte przez Ciebie").waitFor();
  assert.equal(await p.locator(".offer :checked").count(), count - 1);
  await p.locator(".offer input:not(:checked)").click();
  assert.equal(await p.locator(".offer :checked").count(), count);
  await rows.last().locator(".link").first().click();
  assert.equal(await p.locator('.tile[aria-pressed="true"]').count(), 1);
  await button("Odrzuć propozycję").click();
  assert.equal(await unsaved(), 0);
  // Accepted, it is the same unsaved work as after dragging: one step back.
  await button("Ułóż za mnie").click();
  await button("Przyjmij propozycję").click();
  const all = await unsaved();
  assert.ok(all > 1);
  await button("Cofnij").click();
  assert.equal(await unsaved(), 0);
  await button("Ułóż za mnie").click();
  await button("Przyjmij propozycję").click();
  await p.getByText("Wszystko z wymogów ma już swoje miejsce.").waitFor();
  await button("Ułóż za mnie").click();
  await p.getByLabel("Poprawiaj też zajęcia bez konfliktu").uncheck();
  await p.getByText("Nie ma czego zaproponować").waitFor();
  await button("Zamknij").click();
  // Published through the same one draft.
  await button(/^Zapisz i przejdź/).click();
  await p.waitForSelector("dialog[open]");
  assert.equal((await saved()).jobs.length, before.jobs.length + 1);
  await p.locator('dialog [data-a="publish:0"]').click();
  const now = await saved();
  assert.equal(now.jobs[0].status, "Approved");
  assert.equal(now.jobs[0].items.length, all);
  const [x, y] = pair.map((id) => now.events.find((e) => e.id === id));
  assert.ok(
    x.date !== y.date || x.end <= y.start || y.end <= x.start,
    "the conflict is gone",
  );
  await p.keyboard.press("Escape");

  // Without requirements it says so. Also dark, on a phone.
  await p.evaluate(() => {
    const data = JSON.parse(localStorage.campus);
    data.needs = { unit: 45, meal: null, courses: [], groups: {}, seats: {} };
    localStorage.campus = JSON.stringify(data);
  });
  await p.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(process.env.TEST_URL + "#/Calendar");
  await p.reload();
  await click("mode:Arrange");
  await button("Ułóż za mnie").click();
  await p.getByText(/Nikt nie wpisał godzin/).waitFor();
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  await axe("phone");
  assert.deepEqual(errors, []);
  console.log("solver: promises, proposal, one draft, missing data, axe");
} finally {
  await b.close();
}
