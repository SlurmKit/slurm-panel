import { copyFileSync, globSync, lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const source = "packages/ui";
const output = "dist/workers";
const version = readFileSync("VERSION", "utf8").trim();

// Match the web assets embedded by packages/ui/assets.go. Never publish the repository root.
const files = [
  "index.html", "icon.png", "icon.svg", "favicon.png", "style.css", "app.js",
  ...globSync(["components/*.js", "i18n/*.js", "i18n/locales/*.js", "slurm/*.js"], { cwd: source }),
];

rmSync(output, { recursive: true, force: true });
for (const file of files) {
  const input = join(source, file);
  const target = join(output, file);
  if (!lstatSync(input).isFile()) throw new Error(`Expected a regular file at ${input}`);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(input, target);
}

copyFileSync("deploy/cloudflare/_headers", join(output, "_headers"));
writeFileSync(join(output, "settings"), JSON.stringify({ version, forwarding: false }) + "\n");
