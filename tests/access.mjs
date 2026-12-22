import { launch } from "./browser.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// Both stylesheets are loaded in the app, so they must not share class names.
const classes = (file) =>
  new Set(
    readFileSync(new URL("../" + file, import.meta.url), "utf8").match(
      /\.[a-z][\w-]*(?=[^{}]*\{)/gi,
    ),
  );
const app = classes("app.css");
assert.deepEqual(
  [...classes("landing.css")].filter((c) => app.has(c)).sort(),
  // Only used below .pitch and .intro, or shared from style.css.
  [".actions", ".langSwitch", ".plate"],
);
// Automated accessibility check of the landing page, moving and still.
const b = await launch();
try {
  const p = await b.newPage();
  await p.goto(process.env.TEST_URL || "http://localhost:5271");
  await p.waitForSelector(".day");
  await p.addScriptTag({
    path: new URL(import.meta.resolve("axe-core/axe.min.js")).pathname,
  });
  const check = async (where) =>
    assert.deepEqual(
      await p.evaluate(async () =>
        (await axe.run()).violations.flatMap((v) =>
          v.nodes.map((n) => v.id + " " + n.target),
        ),
      ),
      [],
      where,
    );
  for (const colorScheme of ["light", "dark"])
    for (const width of [1440, 390]) {
      await p.setViewportSize({ width, height: 900 });
      await p.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await p.waitForSelector(".day:not(.moving)");
      await check(`${colorScheme} ${width} still`);
      await p.emulateMedia({ colorScheme, reducedMotion: "no-preference" });
      await p.waitForSelector(".day.moving");
      for (const i of [0, 1, 2, 3, 4]) {
        await p.locator("#plan").evaluate((el, i) => {
          const height = el.querySelector(".scene").offsetHeight;
          scrollTo({
            top: el.offsetTop + (i * 1.6 + 0.3) * height,
            behavior: "instant",
          });
        }, i);
        await p.waitForTimeout(200);
        await check(`${colorScheme} ${width} scene ${i}`);
      }
    }
  console.log("Landing page accessibility OK");
} finally {
  await b.close();
}
