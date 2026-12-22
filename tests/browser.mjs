import { existsSync } from "node:fs";
import { chromium } from "playwright";
const system = "/usr/bin/chromium";
export const launch = () =>
  chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH || (existsSync(system) ? system : undefined),
    args: ["--no-sandbox"],
  });
