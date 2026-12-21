import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await b.newPage();
  p.on("pageerror", (e) => console.log(e.message));
  await p.goto((process.env.TEST_URL || "http://localhost:5271") + "#how");
  for (const width of [1440, 390]) {
    await p.setViewportSize({ width, height: 900 });
    for (const i of [0, 1, 2, 3, 1]) {
      await p
        .locator(".journey .step")
        .nth(i)
        .evaluate((el) =>
          el.scrollIntoView({ block: "center", behavior: "instant" }),
        );
      await p.waitForTimeout(600);
      const rect = await p.locator(".journeyPass").boundingBox();
      console.log(width, i, rect?.x, rect?.y);
      if (i === 1) await p.screenshot({ path: "/tmp/path" + width + ".png" });
      assert(Math.abs(rect.y + rect.height / 2 - 450) < 30);
    }
  }
  await p.click('[data-login="0"]');
  await p.waitForSelector(".folders");
  for (const width of [1440, 390, 768, 1024]) {
    await p.setViewportSize({ width, height: 960 });
    await p.screenshot({ path: "/tmp/dd" + width + ".png" });
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
    if (width === 1440)
      assert(
        await p.evaluate(
          () =>
            document.querySelector(".deskSide").getBoundingClientRect().right <=
            document.querySelector(".folder").getBoundingClientRect().left,
        ),
      );
  }
  await p.locator(".folder").first().click();
  await p.waitForSelector("dialog[open]");
} finally {
  await b.close();
}
