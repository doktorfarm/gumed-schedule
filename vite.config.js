import { createHash } from "node:crypto";
import { defineConfig } from "vite";

/** Only what the site really uses; anything injected into the page is blocked.
    GitHub Pages sends no headers of its own, so the rules go into the page. */
const rules = (scripts) =>
  [
    "default-src 'none'",
    `script-src 'self' ${scripts.join(" ")}`,
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self' data: https://tile.openstreetmap.org",
    "connect-src 'self' https://wjvopvryjdkxgvmpujig.supabase.co",
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");

export default defineConfig({
  plugins: [
    {
      name: "content-security-policy",
      // The dev server puts styles into the page, so only the build is closed.
      apply: "build",
      transformIndexHtml: {
        order: "post",
        handler(html) {
          const inline = [...html.matchAll(/<script>([^]*?)<\/script>/g)].map(
            ([, code]) =>
              `'sha256-${createHash("sha256").update(code).digest("base64")}'`,
          );
          return html.replace(
            '<html lang="pl">',
            `$&<meta http-equiv="Content-Security-Policy" content="${rules(inline)}" />`,
          );
        },
      },
    },
  ],
});
