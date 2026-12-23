// Walks through every flow of the app as each role, on a computer and a phone.
// Leaves a screenshot of every step and report.json in .flow/. It starts its own
// server and a stand-in for the account server, so real accounts are not touched.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "vite";
import { launch } from "../../../tests/browser.mjs";
import { accountServer } from "../../../tests/lib/supabase.mjs";
import { seed } from "../../../demo.ts";
const root = new URL("../../../", import.meta.url).pathname;
const out = root + ".flow/";
const axe = new URL(import.meta.resolve("axe-core/axe.min.js")).pathname;
const only = process.argv.slice(2);

const click = (p, a) => p.locator(`[data-a="${a}"]:visible`).first().click();
const go = (page) => [page, (p) => goTo(p, page)];
// On a phone some pages are only linked from the profile, so use the address.
async function goTo(p, page) {
  await p.evaluate((x) => (location.hash = "#/" + x), page);
  await p.waitForFunction(
    (x) => location.hash === "#/" + x && document.querySelector("main h1"),
    page,
  );
}
const demo = (role) => async (p) => {
  await p.locator(`[data-login="${role}"]`).click();
  await p.waitForSelector(".workspace");
};
/** Continues as another demo role with the same data. */
const become = (role) => async (p) => {
  await goTo(p, "Profile");
  await click(p, "accounts");
  await click(p, "role:" + role);
  await p.waitForSelector(
    ["body:not(.staff)", "body.staff:not(.admin)", "body.admin"][role],
  );
  await p.waitForFunction(() => !document.querySelector(".curtain"));
};
const say = (text) => async (p) => {
  await p.fill(".companion form input", text);
  await p.click(".companion form .primary");
};
const fill = (p, name, value) => p.fill(`dialog[open] [name="${name}"]`, value);
const newClass = (from, to) => async (p) => {
  await fill(p, "Name", "Histologia");
  await fill(p, "Date", "2026-12-23");
  await fill(p, "From", from);
  await fill(p, "To", to);
  await fill(p, "Reason", "Zajęcia dodatkowe");
};
const send = (p) => p.click("dialog[open] form .primary");
const expect = (text) => (p) =>
  p.locator("dialog[open]").getByText(text).first().waitFor();

/** A flow is a list of steps: a name and what the person does. */
const flows = {
  // One change by the employee, to the student, and taken back.
  request: [
    ["employee home", demo(1)],
    ["class details", (p) => p.locator('.nextUp [data-a^="event:"]').click()],
    ["change form", (p) => p.locator('[data-a^="edit:"]').click()],
    [
      "change published",
      async (p) => {
        await p.check("dialog[open] [name=cancelled]");
        await fill(p, "Reason", "Choroba prowadzącego");
        await send(p);
      },
    ],
    ["list after sending", (p) => click(p, "close")],
    ["cancelled in the plan", (p) => goTo(p, "Calendar")],
    ["student", become(0)],
    ["student's notifications", (p) => goTo(p, "Notifications")],
    ["employee again", become(1)],
    ["employee's changes", (p) => goTo(p, "Requests")],
    ["one change", (p) => click(p, "job:0")],
    ["change undone", (p) => click(p, "undo:0")],
    ["class back in the plan", (p) => goTo(p, "Calendar")],
    ["administrator", become(2)],
    ["whole plan's changes", (p) => goTo(p, "Requests")],
    ["free rooms and times", (p) => click(p, "next:solve:2")],
    [
      "conflict solved",
      async (p) => {
        await p.locator("#solve label").first().click();
        await send(p);
        await expect("Zmiana jest już w planie")(p);
      },
    ],
    ["close solved", (p) => click(p, "close")],
    ["administrator's history", (p) => goTo(p, "History")],
  ],
  // The three short changes, from the class itself and from the assistant.
  actions: [
    ["employee home", demo(1)],
    ["class details", (p) => p.locator('.nextUp [data-a^="event:"]').click()],
    ["change room", (p) => p.locator('[data-a^="room:"]').click()],
    [
      "room published",
      async (p) => {
        await p.locator(".roomChoice label").first().click();
        await p.locator(".reasons button").first().click();
        await send(p);
        await expect("Zmiana jest już w planie")(p);
      },
    ],
    ["home again", (p) => goTo(p, "Home")],
    ["the same class", (p) => p.locator('.nextUp [data-a^="event:"]').click()],
    ["move", (p) => p.locator('[data-a^="move:"]').click()],
    [
      "move to a taken time",
      async (p) => {
        await fill(p, "From", "11:00");
        await p.waitForSelector(".conflictCheck .danger");
      },
    ],
    [
      "free room filled in",
      async (p) => {
        await p.locator(".free button").first().click();
        await expect("Brak konfliktów")(p);
      },
    ],
    ["close move", (p) => click(p, "close")],
    ["discard", (p) => click(p, "discard")],
    go("Assistant"),
    ["answer as cards", say("co mam jutro")],
    [
      "details from a card",
      (p) => p.locator("[role=log] .event").first().click(),
    ],
    ["close details", (p) => click(p, "close")],
    ["command fills the short form", say("Odwołaj najbliższą biochemię")],
    [
      "cancelled",
      async (p) => {
        await p.locator(".reasons button").first().click();
        await send(p);
        await expect("Zmiana jest już w planie")(p);
      },
    ],
    ["administrator", become(2)],
    ["class of anybody", (p) => p.locator(".event:visible").last().click()],
  ],
  account: [
    ["landing", (p) => p.waitForSelector(".landing")],
    ["sign in form", (p) => p.click('.mast a[href="#signin"]')],
    [
      "wrong password",
      async (p) => {
        await p.fill("[name=email]", "nobody@example.com");
        await p.fill("[name=password]", "whatever");
        await p.click(".enter");
        await p.waitForSelector(".problem");
      },
    ],
    ["sign up form", (p) => p.click('.entryCard a[href="#signup"]')],
    [
      "first screen",
      async (p) => {
        await p.fill("[name=name]", "Jan Próba");
        await p.fill("[name=email]", "jan@example.com");
        await p.fill("[name=password]", "long-enough");
        await p.click(".enter");
        await p.waitForSelector(".workspace");
      },
    ],
    go("Profile"),
    go("Settings"),
  ],
  student: [
    ["home", demo(0)],
    go("Calendar"),
    ["class details", (p) => p.locator(".event:visible").first().click()],
    ["close details", (p) => click(p, "close")],
    ["electives", (p) => click(p, "electives")],
    ["close electives", (p) => click(p, "close")],
    go("Notifications"),
    ["one change", (p) => click(p, "note:0")],
    ["close change", (p) => click(p, "close")],
    go("Campus"),
    go("Reports"),
    go("Assistant"),
    ["question", say("co mam jutro")],
    ["command refused", say("dodaj biochemię jutro")],
  ],
  employee: [
    ["home", demo(1)],
    go("Calendar"),
    ["new class form", (p) => click(p, "new")],
    [
      "conflict shown live",
      async (p) => {
        await newClass("09:00", "10:30")(p);
        await p.waitForSelector(".conflictCheck .danger");
      },
    ],
    [
      "free slot",
      async (p) => {
        await newClass("19:00", "20:00")(p);
        await expect("Brak konfliktów")(p);
      },
    ],
    ["change published", send],
    ["close change", (p) => click(p, "close")],
    go("Assistant"),
    ["command fills the form", say("Dodaj biochemię jutro 18:00–19:30")],
    ["close form", (p) => click(p, "close")],
    go("Profile"),
  ],
  administrator: [
    ["calendar", demo(2)],
    [
      "conflicts",
      async (p) => {
        // On a phone the rarer actions are in the "More" menu.
        if (!(await p.locator('[data-a="inspect"]:visible').count()))
          await p.locator(".more summary").click();
        await click(p, "inspect");
      },
    ],
    ["close conflicts", (p) => click(p, "close")],
    ["new class form", (p) => click(p, "new")],
    [
      "draft preview",
      async (p) => (await newClass("19:00", "20:00")(p), send(p)),
    ],
    ["published", (p) => click(p, "publish:0")],
    go("Requests"),
    ["one request", (p) => click(p, "job:1")],
    ["close request", (p) => click(p, "close")],
    go("Home"),
    go("Reports"),
    go("History"),
    go("Assistant"),
  ],
};
const screens = {
  computer: { viewport: { width: 1440, height: 900 } },
  phone: {
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  },
};

const unknown = only.filter((x) => !flows[x]);
if (unknown.length) {
  console.error("Unknown: " + unknown + ". Flows: " + Object.keys(flows));
  process.exit(2);
}
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const server = await createServer({
  root,
  logLevel: "error",
  server: { port: 0, hmr: false, watch: null },
});
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await launch();
const report = [];

async function walk(flow, screen) {
  const context = await browser.newContext({
    ...screens[screen],
    reducedMotion: "reduce",
    locale: "pl-PL",
  });
  await accountServer({
    now: "2026-12-22T07:15Z",
    lessons: seed("2026-12-22").events,
  }).serve(context);
  await context.route("https://tile.openstreetmap.org/**", (r) =>
    r.fulfill({ path: "public/icon.svg", contentType: "image/svg+xml" }),
  );
  const p = await context.newPage();
  p.setDefaultTimeout(8000);
  let errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on(
    "console",
    (m) =>
      m.type() === "error" &&
      // The browser logs every refused sign-in by itself.
      !/^Failed to load resource/.test(m.text()) &&
      errors.push(m.text()),
  );
  await p.clock.setFixedTime(new Date("2026-12-22T07:15Z"));
  await p.goto(url);
  for (const [i, [name, act]] of flows[flow].entries()) {
    const step = { flow, screen, step: i + 1, name, problems: [] };
    report.push(step);
    try {
      await act(p);
      await p.waitForTimeout(150);
    } catch (e) {
      step.problems.push("stopped: " + e.message.split("\n")[0]);
    }
    const stopped = step.problems.length > 0;
    step.image = `${flow}-${screen}-${String(i + 1).padStart(2, "0")}.png`;
    await p.screenshot({ path: out + step.image });
    step.problems.push(...errors.map((e) => "error: " + e));
    errors = [];
    if (stopped) break;
    if (!(await p.evaluate(() => !!window.axe)))
      await p.addScriptTag({ path: axe });
    step.problems.push(
      ...(await p.evaluate(async (phone) => {
        const found = [];
        const wide = document.documentElement.scrollWidth - innerWidth;
        if (wide > 0) found.push("wider than the screen by " + wide + " px");
        const area = document.querySelector("dialog[open]") || document.body;
        if (phone)
          for (const el of area.querySelectorAll("button, a[href]")) {
            // What a closed list holds has a size but cannot be seen.
            if (!el.checkVisibility()) continue;
            const { width, height } = el.getBoundingClientRect();
            // Links inside a sentence are allowed to be small.
            if (width && !el.closest("p") && Math.min(width, height) < 24)
              found.push(
                `small target ${Math.round(width)}x${Math.round(height)}: ` +
                  (el.innerText || el.ariaLabel || "").trim().slice(0, 40),
              );
          }
        for (const v of (await axe.run()).violations)
          found.push(
            `accessibility ${v.id}: ` + v.nodes.map((n) => n.target).join(", "),
          );
        return found;
      }, screen === "phone")),
    );
  }
  await context.close();
}
try {
  const names = only.length ? only : Object.keys(flows);
  const queue = names.flatMap((f) => Object.keys(screens).map((x) => [f, x]));
  await Promise.all(
    [1, 2, 3, 4].map(async () => {
      while (queue.length) await walk(...queue.shift());
    }),
  );
} finally {
  await browser.close();
  await server.close();
}
report.sort(
  (a, b) =>
    (a.flow + a.screen).localeCompare(b.flow + b.screen) || a.step - b.step,
);
writeFileSync(out + "report.json", JSON.stringify(report, null, 2));
const bad = report.filter((x) => x.problems.length);
for (const x of bad)
  console.log(
    `${x.flow} / ${x.screen} / ${x.step}. ${x.name} (${x.image})\n  ` +
      x.problems.join("\n  "),
  );
console.log(`${report.length} steps, ${bad.length} with problems. See .flow/`);
if (bad.some((x) => x.problems.some((y) => /^(stopped|error)/.test(y))))
  process.exitCode = 1;
