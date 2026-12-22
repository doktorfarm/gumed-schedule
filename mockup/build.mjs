// Puts the mockup into one HTML file that opens without a server.
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const here = new URL("./", import.meta.url).pathname;
const { outputFiles } = await build({
  entryPoints: [here + "planner.tsx"],
  bundle: true,
  minify: true,
  write: false,
  outdir: "out",
  jsx: "automatic",
  loader: { ".woff2": "dataurl" },
  define: { "process.env.NODE_ENV": '"production"' },
});
const part = (type) => outputFiles.find((f) => f.path.endsWith(type)).text;
const page = readFileSync(here + "index.html", "utf8")
  .replace("</head>", () => `<style>${part(".css")}</style></head>`)
  .replace(
    /<script type="module".*<\/script>/,
    () =>
      `<script>${part(".js").replaceAll("</script", "<\\/script")}</script>`,
  );
mkdirSync(here + "../dist-mockup", { recursive: true });
writeFileSync(here + "../dist-mockup/index.html", page);
