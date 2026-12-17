import { execSync } from "node:child_process";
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

for (const file of ["_headers", "demo.html", "demo.js"]) {
  copyFileSync(join("deploy/cloudflare", file), join(output, file));
}
writeFileSync(join(output, "settings"), JSON.stringify({ version, forwarding: false }) + "\n");

if (process.argv.includes("--bundle")) {
  // Keep the early fragment reader as a single shared module so it consumes the JWT only once.
  // Older tabs can still request the individual modules they started loading before a deploy.
  execSync([
    "npx --yes esbuild@0.28.2 packages/ui/app.js",
    "--bundle --format=esm --target=es2022 --minify --charset=utf8",
    "--external:./components/connection-link.js --external:/wails/runtime.js",
    "--outfile=dist/workers/app.js",
  ].join(" "), { stdio: "inherit" });
}
