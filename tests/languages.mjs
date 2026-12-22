import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createServer } from "vite";
// Load the dictionaries themselves, so a missing text is caught in the source.
const root = new URL("../", import.meta.url).pathname;
const vite = await createServer({
  root,
  logLevel: "error",
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  appType: "custom",
  optimizeDeps: { noDiscovery: true },
});
const { en } = await vite.ssrLoadModule("/locales/en.ts");
const { pl } = await vite.ssrLoadModule("/locales/pl.ts");
const { polishNames } = await vite.ssrLoadModule("/locales/names.ts");
await vite.close();
assert.deepEqual(Object.keys(pl).sort(), Object.keys(en).sort());
const missing = readdirSync(root)
  .filter((f) => f.endsWith(".tsx"))
  .flatMap((f) =>
    [
      ...readFileSync(root + f, "utf8").matchAll(/\bt\(\s*"([^"]+)",?\s*\)/g),
    ].map((m) => m[1]),
  )
  .filter((key) => !(key in en));
assert.deepEqual(missing, [], "texts used in the code but not translated");

const browser = await launch();
// These tests stop the clock, which would also stop the animations.
try {
  const p = await browser.newPage({ reducedMotion: "reduce" });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(12000);
  await p.clock.setFixedTime(new Date("2026-12-21T07:15Z"));
  await p.goto(process.env.TEST_URL);
  await p.evaluate(() => {
    localStorage.language = "1";
    sessionStorage.demo = "2";
  });
  await p.goto(process.env.TEST_URL);
  const click = (a) => p.locator(`[data-a="${a}"]:visible`).first().click();
  const saved = () => p.evaluate(() => JSON.parse(localStorage.campus));
  const language = (code) => p.click(`[data-lang=${code}]:visible`);
  const english = Object.keys(polishNames),
    polish = Object.values(polishNames);
  const leftovers = async (names, where) => {
    const text = await p.innerText("body");
    assert.deepEqual(
      names.filter((n) => text.includes(n)),
      [],
      where,
    );
  };
  await p.waitForSelector(".workspace");
  for (const page of [
    "Home",
    "Calendar",
    "Campus",
    "Notifications",
    "Requests",
    "Reports",
  ]) {
    await click(page);
    await language("PL");
    await leftovers(english, "English names in Polish " + page);
    await language("EN");
    await leftovers(polish, "Polish names in English " + page);
  }

  // Editing in Polish must save the original names, not translated copies.
  await language("PL");
  await click("Calendar");
  await p.locator(".event").first().click();
  assert.match(await p.innerText("dialog"), /Anatomia człowieka/);
  await p.click("dialog .formal summary");
  assert.match(await p.innerText("dialog"), /Wydział Lekarski/);
  await p.locator('[data-a^="edit:"]').click();
  assert.equal(await p.inputValue("dialog [name=Name]"), "Anatomia człowieka");
  await p.fill("dialog [name=Reason]", "Test");
  await p.click("dialog form .primary");
  await p.waitForSelector("dialog .formError");
  await p.selectOption("dialog [name=Location]", { label: "Biblioteka" });
  await p.click("dialog form .primary");
  const { after } = (await saved()).jobs[0].items[0];
  assert.equal(after.name, "Human Anatomy");
  assert.equal(after.place, "Library");
  await click("reject:0");

  // History written in one language is readable in the other.
  await click("Profile");
  await click("History");
  assert.match(await p.innerText("main"), /Odrzucono: Anatomia człowieka/);
  await language("EN");
  assert.match(await p.innerText("main"), /Rejected: Human Anatomy/);

  // Search finds a class by either name, whatever the language is.
  for (const query of ["histologia", "Histology"]) {
    await click("search");
    await p.fill("dialog input", query);
    await p.waitForSelector("#results details");
    await click("close");
  }

  await click("Campus");
  await p.locator("main input:visible").first().fill("szpital");
  assert.equal(await p.locator('main [data-a^="place:"]').count(), 2);

  // Exports use the language of the interface.
  await language("PL");
  await click("Calendar");
  await click("export");
  const waiting = p.waitForEvent("download");
  await click("ics:Week");
  const ics = readFileSync(await (await waiting).path(), "utf8");
  assert.ok(ics.includes("SUMMARY:Anatomia człowieka"));
  assert.ok(ics.includes("Biblioteka"));
  assert.deepEqual(errors, []);
  console.log("Both dictionaries, names, editing, history, search, export OK");
} finally {
  await browser.close();
}
