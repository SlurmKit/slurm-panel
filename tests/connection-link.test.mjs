import assert from "node:assert/strict";
import test from "node:test";
import { consumeConnectionLink, removeEndpoint } from "../packages/ui/components/connection-link.js";

const site = "https://panel.example.com/dashboard/";
const endpoint = "https://slurm.example.com/cluster-a";
const encoded = encodeURIComponent(endpoint);
const marker = "example.payload.signature";

function read(suffix) {
  const edits = [];
  const input = consumeConnectionLink(site + suffix, url => edits.push(url));
  return { input, edits };
}

test("removing the endpoint preserves the selected record, other parameters and history state", () => {
  const hash = "#/clusters/00112233445566778899aabb/keys/00112233445566778899aabb/jobs/job/42";
  const location = {href: site + "?page=jobs&endpoint=" + encoded + "&version=auto&embed=1" + hash};
  const state = {fromList: true, jobAttempt: 3};
  const edits = [];
  const history = {state, replaceState(previous, title, url) {
    assert.equal(previous, state);
    location.href = url;
    edits.push(url);
  }};
  removeEndpoint({location, history});
  removeEndpoint({location, history});
  assert.deepEqual(edits, [site + "?page=jobs&version=auto&embed=1" + hash]);
});

test("an endpoint-only query leaves no trailing question mark after connecting", () => {
  const edits = [];
  removeEndpoint({
    location: {href: site + "?endpoint=" + encoded + "#/profiles"},
    history: {replaceState: (_, __, href) => edits.push(href)},
  });
  assert.deepEqual(edits, [site + "#/profiles"]);
});

test("a fragment can supply a private endpoint and JWT without copying them into the replacement URL", () => {
  const { input, edits } = read(`?embed=1#endpoint=${encoded}&jwt=${marker}&page=jobs&version=auto`);
  assert.deepEqual(input, {endpoint, token: marker, page: "jobs", version: "auto", error: null});
  assert.deepEqual(edits, [site + "?embed=1#/profiles"]);
});

test("existing endpoint and page parameters still work with a token fragment", () => {
  const query = `?endpoint=${encoded}&page=history&version=v0.0.45`;
  const { input, edits } = read(query + "#jwt=SLURM_JWT%3D" + marker);
  assert.deepEqual(input, {endpoint, token: marker, page: "history", version: "v0.0.45", error: null});
  assert.deepEqual(edits, [site + query + "#/profiles"]);
});

test("a token can be imported without an endpoint or from the connections page", () => {
  for (const suffix of ["#jwt=", "#token=", "#/profiles?jwt="]) {
    const { input, edits } = read(suffix + marker);
    assert.equal(input.token, marker);
    assert.equal(input.endpoint, null);
    assert.deepEqual(edits, [site + "#/profiles"]);
  }
});

test("credentials in a query string are scrubbed and never imported", () => {
  for (const key of ["jwt", "token", "JWT"]) {
    const { input, edits } = read(`?page=jobs&${key}=${marker}#jwt=other`);
    assert.equal(input.error, "query");
    assert.equal(input.token, "");
    assert.deepEqual(edits, [site + "?page=jobs#/profiles"]);
  }
});

test("empty or ambiguous links cannot fall back to another credential", () => {
  for (const link of ["#jwt=", "#jwt=%20", "#jwt=x&jwt=y", "#token=x&jwt=y",
    `?endpoint=${encoded}#endpoint=https://other.example.com&jwt=x`]) {
    const { input, edits } = read(link);
    assert.equal(input.error, "invalid");
    assert.equal(input.token, "");
    assert.equal(edits.length, 1);
    assert.equal(new URL(edits[0]).hash, "#/profiles");
  }
});

test("normal profile links, settings and deep links are left intact", () => {
  for (const suffix of ["", "?page=jobs", "?endpoint=" + encoded, "#/profiles", "#/settings",
    "#/clusters/00112233445566778899aabb/keys/00112233445566778899aabb/jobs/job/42"]) {
    assert.deepEqual(read(suffix), {input: null, edits: []});
  }
});
