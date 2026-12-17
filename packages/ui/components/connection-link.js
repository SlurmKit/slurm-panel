// Fragments stay in the browser. Never treat query-string credentials as a login.
export function consumeConnectionLink(href, replace) {
  const url = new URL(href);
  const query = url.searchParams;
  const fragment = url.hash.slice(1);
  const separator = fragment.startsWith("/") ? fragment.indexOf("?") : -1;
  const fields = new URLSearchParams(fragment.slice(separator + 1));
  const credentials = ["jwt", "token"];
  const queryKeys = [...query.keys()].filter(key => credentials.includes(key.toLowerCase()));
  const tokens = credentials.flatMap(key => fields.getAll(key));
  if (!queryKeys.length && !tokens.length && !fields.has("endpoint")) return null;

  // Replace this history entry before rendering, restoring a session or contacting Slurm.
  for (const key of queryKeys) query.delete(key);
  url.hash = "/profiles";
  replace(url.href);

  const endpoints = [...query.getAll("endpoint"), ...fields.getAll("endpoint")];
  const token = (tokens[0] || "").trim().replace(/^SLURM_JWT=/, "").trim();
  const invalid = endpoints.length > 1 || tokens.length > 1 || (tokens.length && !token);
  const error = queryKeys.length ? "query" : invalid ? "invalid" : null;
  return {
    endpoint: endpoints.length === 1 ? endpoints[0] : null,
    token: error ? "" : token,
    page: fields.get("page") ?? query.get("page"),
    version: fields.get("version") ?? query.get("version"),
    error,
  };
}

function capture() {
  return consumeConnectionLink(location.href, href => history.replaceState(null, "", href));
}

// Keep the history entry and any record selection intact for Back and refresh.
export function removeEndpoint({ location, history }) {
  const url = new URL(location.href);
  if (!url.searchParams.has("endpoint")) return;
  url.searchParams.delete("endpoint");
  history.replaceState(history.state, "", url.href);
}

// This module loads before the main application's dependency graph.
let initial = typeof window === "undefined" ? null : capture();
export function takeConnectionLink() {
  const next = capture() ?? initial;
  initial = null;
  return next;
}
