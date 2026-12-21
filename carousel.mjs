import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({ hasTouch: true });
  await p.goto(process.env.TEST_URL || "http://localhost:5231");
  const frame = p.locator(".walkthrough .frame");
  await frame.waitFor();
  for (const width of [390, 768, 1024, 1440]) {
    await p.setViewportSize({ width, height: 844 });
    for (const n of [-1, 0, 1, 2, 3, 4, 3, 2, 1, 0]) {
      await p.locator("#plan").evaluate(
        (el, n) =>
          window.scrollTo({
            top:
              window.scrollY +
              el.getBoundingClientRect().top +
              ((el.offsetHeight - el.firstElementChild.clientHeight) * n) / 3,
            behavior: "instant",
          }),
        n,
      );
      await p.waitForTimeout(300);
      const scale = await frame.evaluate(
        (f) => new DOMMatrix(getComputedStyle(f).transform).a,
      );
      const label = await p.locator(".deck output").innerText();
      if (n < 0 || n > 3) assert(scale < 0.95, String(scale));
      else {
        assert(label.startsWith("0" + (n + 1)), label);
        assert(scale > 0.95, String(scale));
        await p.waitForFunction(
          (i) =>
            Math.abs(
              document
                .querySelectorAll(".rail article")
                [i].getBoundingClientRect().left -
                document.querySelector(".deck").getBoundingClientRect().left,
            ) < 1,
          n,
          { timeout: 3000 },
        );
      }
    }
    console.log(width, "scroll OK");
  }
  await p
    .getByRole("button", { name: "Następne zajęcia", exact: true })
    .click({ timeout: 5000 });
  const index = () => p.locator("output").first().innerText();
  assert.match(await index(), /^02/);
  await p.keyboard.press("ArrowLeft");
  await p.waitForTimeout(300);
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
  await p.waitForFunction(
    () => !document.querySelector(".walkthrough .frame").style.transform,
  );
  assert.equal(
    await frame.evaluate((f) => getComputedStyle(f).animationName),
    "none",
  );
} finally {
  await browser.close();
}
