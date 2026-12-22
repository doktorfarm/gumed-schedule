import { existsSync } from "node:fs";
import { chromium } from "playwright";
// The second one is where Claude Code in the cloud keeps its browser.
const system = ["/usr/bin/chromium", "/opt/pw-browsers/chromium"];
export const launch = () =>
  chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || system.find(existsSync),
    args: ["--no-sandbox"],
  });
