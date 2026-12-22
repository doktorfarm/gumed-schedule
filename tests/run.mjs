// Starts one dev server and runs every browser test against it, three at a time.
import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { createServer } from "vite";
const dir = new URL("./", import.meta.url);
const only = process.argv.slice(2);
const queue = readdirSync(dir)
  .filter((f) => f.endsWith(".mjs") && !["run.mjs", "browser.mjs"].includes(f))
  .filter((f) => !only.length || only.includes(f.replace(".mjs", "")));
const server = await createServer({
  root: new URL("../", import.meta.url).pathname,
  logLevel: "error",
  server: { port: 0, hmr: false, watch: null },
});
await server.listen();
const url = server.resolvedUrls.local[0];
const failed = [];
const run = (file) =>
  new Promise((done) => {
    let output = "";
    const child = spawn(process.execPath, [new URL(file, dir).pathname], {
      env: { ...process.env, TEST_URL: url },
    });
    for (const stream of [child.stdout, child.stderr])
      stream.on("data", (x) => (output += x));
    child.on("close", (code) => {
      if (code) failed.push(file);
      console.log((code ? "FAIL " : "ok   ") + file + "\n" + output.trim());
      done();
    });
  });
await Promise.all(
  [1, 2, 3].map(async () => {
    while (queue.length) await run(queue.shift());
  }),
);
await server.close();
if (failed.length) {
  console.error("Failed: " + failed.join(", "));
  process.exit(1);
}
