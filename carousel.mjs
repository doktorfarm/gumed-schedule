import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({ hasTouch: true });
  await p.goto(process.env.TEST_URL || "http://localhost:5212");
  const frame = p.locator(".walkthrough .frame");
  await frame.waitFor();
  for (const width of [390, 768, 1024, 1440]) {
    await p.setViewportSize({ width, height: 844 });
    const scales = [];
    for (const pos of [0.9, 0.5, 0.1, 0.5, 0.9]) {
      await frame.evaluate(
        (f, pos) =>
          window.scrollTo({
            top:
              f.getBoundingClientRect().top +
              scrollY +
              f.getBoundingClientRect().height / 2 -
              innerHeight * pos,
            behavior: "instant",
          }),
        pos,
      );
      await p.waitForTimeout(150);
      scales.push(
        await frame.evaluate(
          (f) => new DOMMatrix(getComputedStyle(f).transform).a,
        ),
      );
    }
    console.log(width, scales);
    assert(
      scales[0] < scales[1] &&
        scales[1] > scales[2] &&
        scales[2] < scales[3] &&
        scales[3] > scales[4],
    );
  }
  await p
    .getByRole("button", { name: "Następne zajęcia", exact: true })
    .click({ timeout: 5000 });
  const index = () => p.locator("output").first().innerText();
  assert.match(await index(), /^02/);
  await p.keyboard.press("ArrowLeft");
  assert.match(await index(), /^01/);
  const deck = p.locator(".deck");
  await deck.dispatchEvent("touchstart", {
    touches: [{ identifier: 1, clientX: 10, clientY: 100 }],
  });
  await deck.dispatchEvent("touchend", {
    changedTouches: [{ identifier: 1, clientX: 180, clientY: 100 }],
  });
  assert.match(await index(), /^04/);
  await p.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(
    await frame.evaluate((f) => getComputedStyle(f).animationName),
    "none",
  );
} finally {
  await browser.close();
}
