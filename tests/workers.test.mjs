import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, globSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("Workers stages only the embedded UI, static settings and hosting rules", t => {
  const root = mkdtempSync(join(tmpdir(), "slurm-panel-workers-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const config = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url)));
  const output = join(root, config.assets.directory);
  const source = join(root, "packages/ui");
  for (const path of ["packages/ui", "deploy/cloudflare", "scripts/build-workers.mjs"]) {
    cpSync(new URL("../" + path, import.meta.url), join(root, path), { recursive: true });
  }
  writeFileSync(join(root, "VERSION"), "1.2.3\n");
  writeFileSync(join(source, ".env"), "PRIVATE=example");
  writeFileSync(join(source, "slurm", "debug.log"), "private");
  mkdirSync(output, { recursive: true });
  writeFileSync(join(output, "obsolete.js"), "stale");

  // Check the complete input file set without downloading the CLI during unit tests.
  const [node, script, mode] = config.build.command.split(" ");
  assert.equal(node, "node");
  assert.equal(mode, "--bundle");
  execFileSync(process.execPath, [script], { cwd: root });

  const embed = readFileSync(join(source, "assets.go"), "utf8").match(/^\/\/go:embed (.+)$/m);
  const assets = globSync(embed[1].split(" "), { cwd: source });
  const files = readdirSync(output, { recursive: true, withFileTypes: true })
    .filter(file => file.isFile()).map(file => join(file.parentPath, file.name));
  const extras = ["_headers", "_redirects", "settings"];
  assert.deepEqual(files.sort(), [...assets, ...extras].map(file => join(output, file)).sort());
  for (const file of assets) {
    assert.deepEqual(readFileSync(join(output, file)), readFileSync(join(source, file)));
  }
  assert.deepEqual(JSON.parse(readFileSync(join(output, "settings"))), { version: "1.2.3", forwarding: false });
  assert.match(readFileSync(join(output, "_headers"), "utf8"), /\/settings\s+Content-Type: application\/json/);
  assert.equal(readFileSync(join(output, "_redirects"), "utf8"),
    readFileSync(join(root, "deploy/cloudflare/_redirects"), "utf8"));
});
