import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, globSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { consumeConnectionLink } from "../packages/ui/components/connection-link.js";

test("Workers stages only the embedded UI, demo entry, headers and static settings", t => {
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
  const extras = ["_headers", "settings", "demo.html", "demo.js"];
  assert.deepEqual(files.sort(), [...assets, ...extras].map(file => join(output, file)).sort());
  for (const file of assets) {
    assert.deepEqual(readFileSync(join(output, file)), readFileSync(join(source, file)));
  }
  assert.deepEqual(JSON.parse(readFileSync(join(output, "settings"))), { version: "1.2.3", forwarding: false });
  assert.match(readFileSync(join(output, "_headers"), "utf8"), /\/settings\s+Content-Type: application\/json/);
  assert.doesNotMatch(readFileSync(join(output, "index.html"), "utf8"), /demo\.js/);
  assert.match(readFileSync(join(output, "demo.html"), "utf8"), /src="\/demo\.js"/);
});

async function launchDemo(response) {
  const source = readFileSync(new URL("../deploy/cloudflare/demo.js", import.meta.url), "utf8");
  const retry = {hidden: true}, status = {}, requests = [], redirects = [];
  await runInNewContext("(async () => {" + source + "})()", {
    URLSearchParams, AbortSignal,
    document: {documentElement: {}, querySelector: selector => selector === "a" ? retry : status},
    localStorage: {getItem: () => "zh-CN"},
    location: {replace: url => redirects.push(new URL(url, "https://panel.example.com/demo"))},
    fetch: async (url, init) => {
      requests.push({url, ...init});
      return response;
    },
  });
  return {retry, status, requests, redirects};
}

test("the demo requests an isolated session and passes it to the existing connection form", async () => {
  const token = "example.payload.signature";
  const {requests, redirects, retry} = await launchDemo({ok: true, json: () => ({token, expires_in: 7200})});
  assert.equal(requests.length, 1);
  const [request] = requests;
  assert.equal(request.url, "https://slurm-panel-demo.vktest.workers.dev/session");
  assert.equal(request.method, "POST");
  assert.equal(request.credentials, "omit");
  assert.equal(request.redirect, "error");
  assert.equal(request.body, undefined);
  assert.equal(retry.hidden, true);
  assert.equal(redirects.length, 1);
  assert.equal(redirects[0].search, "");
  const cleaned = [];
  const fields = consumeConnectionLink(redirects[0].href, href => cleaned.push(href));
  assert.equal(fields.endpoint, "https://slurm-panel-demo.vktest.workers.dev/api");
  assert.equal(fields.token, token);
  assert.equal(fields.page, "home");
  assert.deepEqual(cleaned, ["https://panel.example.com/#/profiles"]);
});

test("an unavailable or invalid session offers retry without opening any saved profile", async () => {
  for (const response of [{ok: false}, {ok: true, json: () => ({token: "bad", expires_in: 7200})},
    {ok: true, json: () => ({token: "example.payload.signature"})}]) {
    const {retry, status, redirects} = await launchDemo(response);
    assert.equal(retry.hidden, false);
    assert.match(status.textContent, /演示会话/);
    assert.deepEqual(redirects, []);
  }
});
