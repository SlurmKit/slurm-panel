import { t } from "../i18n/index.js";

export function normalize(input) {
  const url = new URL(input);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error(t("Enter an HTTP(S) URL without credentials or a query string."));
  return url.href.replace(/\/+$/, "");
}

export function createSlurmClient(hostUrl, fetchRequest = fetch) {
  const protocol = new URL(hostUrl).protocol;
  const baseUrl = ["http:", "https:", "wails:"].includes(protocol) ? hostUrl : null;

  async function settings() {
    if (!baseUrl) return null;
    try {
      const response = await fetchRequest(new URL("./settings", baseUrl));
      return response.ok ? await response.json() : null;
    } catch {
      return null;
    }
  }

  async function connect(endpoint, token, forwarding) {
    const target = {
      endpoint,
      token,
      base: endpoint,
    };
    if (forwarding) {
      if (!baseUrl) throw Error(t("Panel forwarding requires an HTTP server."));
      const response = await fetchRequest(new URL("./connections", baseUrl), {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Panel-Request": "1" },
        body: JSON.stringify({ endpoint }),
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
      const result = await response.json();
      if (!response.ok || !result.id) throw Error(result.error || response.statusText);
      target.id = result.id;
      target.base = new URL("./api", baseUrl).href;
    }
    return target;
  }

  async function request(target, path, method = "GET", body) {
    if (!target || !/^\/(?:openapi\/v3$|(?:slurmdb|slurm|util)\/)/.test(path))
      throw Error(t("Invalid API request"));
    const response = await fetchRequest(target.base + path, {
      method,
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      headers: {
        Accept: "application/json",
        ...(target.id ? { "X-Panel-Request": "1", "X-Panel-Connection": target.id } : {}),
        ...(target.token ? { "X-SLURM-USER-TOKEN": target.token } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      signal: AbortSignal.timeout(30000),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if ([401, 403].includes(response.status)) {
      const error = Error(
        t(response.status === 401 ? "Authentication rejected" : "Insufficient permission") +
          " (HTTP " +
          response.status +
          ")",
      );
      error.status = response.status;
      throw error;
    }
    const raw = await response.text();
    let result;
    try {
      result = raw ? JSON.parse(raw) : {};
    } catch {
      throw Error(
        "HTTP " + response.status + t(" · Expected JSON. Check the API endpoint."),
      );
    }
    if (!response.ok || result.errors?.length) {
      const error = Error(
        "HTTP " +
          response.status +
          " · " +
          (result.errors
            ?.map((e) => e.description || e.error || JSON.stringify(e))
            .join(" / ") ||
            result.error ||
            response.statusText),
      );
      error.result = result;
      throw error;
    }
    return result;
  }

  return { settings, connect, request };
}
