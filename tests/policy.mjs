import { launch } from "./browser.mjs";
import { accountServer } from "./lib/supabase.mjs";
import { seed } from "../demo.ts";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build, preview } from "vite";
// The published page carries a content security policy that the dev server does
// not have, so this one builds the site and walks through it.
const root = new URL("../", import.meta.url).pathname,
  outDir = mkdtempSync(join(tmpdir(), "gumed-"));
const common = { root, base: "./", logLevel: "error" };
await build({ ...common, build: { outDir, emptyOutDir: true } });
const site = await preview({
  ...common,
  build: { outDir },
  preview: { port: 0 },
});
const b = await launch();
try {
  const context = await b.newContext({ locale: "pl-PL" });
  const server = accountServer({
    now: new Date().toISOString(),
    lessons: seed(new Date().toISOString().slice(0, 10)).events,
  });
  await server.serve(context);
  await context.route("https://tile.openstreetmap.org/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>',
    }),
  );
  await context.addInitScript(() => {
    window.blocked = [];
    document.addEventListener("securitypolicyviolation", (e) =>
      window.blocked.push(e.violatedDirective + " " + e.blockedURI),
    );
  });
  const p = await context.newPage();
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (/Content Security Policy/.test(m.text())) errors.push(m.text());
  });
  const url = site.resolvedUrls.local[0];
  await p.goto(url);
  await p.waitForSelector(".day");
  // Signing up reaches the account server, and the whole app opens.
  await p.goto(url + "#signup");
  await p.fill("[name=name]", "Ola");
  await p.fill("[name=email]", "ola@example.com");
  await p.fill("[name=password]", "long-enough");
  await p.click(".enter");
  await p.waitForSelector(".workspace");
  const click = (a) => p.locator(`[data-a="${a}"]:visible`).first().click();
  await click("Calendar");
  await p.locator(".event:visible").first().waitFor();
  await click("Campus");
  await p.waitForSelector(".leaflet-tile-loaded", { state: "attached" });
  // A picture is drawn, saved and shown.
  await click("Profile");
  await click("Settings");
  await p.setInputFiles("input[type=file]", {
    name: "me.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  await p.waitForFunction(
    () => document.querySelector(".photo img")?.naturalWidth === 192,
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(await p.evaluate(() => window.blocked), []);
  // Injected code does not run and nothing leaves for another address.
  const attack = await p.evaluate(async () => {
    const box = document.createElement("div");
    box.innerHTML = '<img src="x" onerror="window.ran = 1">';
    document.body.append(box);
    const script = document.createElement("script");
    script.textContent = "window.ran = 2";
    document.body.append(script);
    const sent = await fetch("https://example.com/").then(
      () => true,
      () => false,
    );
    await new Promise((r) => setTimeout(r, 300));
    return { ran: window.ran, sent, blocked: window.blocked.length };
  });
  assert.equal(attack.ran, undefined);
  assert.equal(attack.sent, false);
  assert.ok(attack.blocked >= 3, String(attack.blocked));
  console.log(
    "Published page works under its security policy, injection fails",
  );
} finally {
  await b.close();
  await site.close();
  rmSync(outDir, { recursive: true, force: true });
}
