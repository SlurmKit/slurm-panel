import { t } from "../i18n/index.js";

export function isPermissionDenied(error) {
  return error.status === 403 || (Array.isArray(error.result?.errors) &&
    error.result.errors.some(entry => Number(entry?.error_number) === 2002));
}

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

  async function request(target, path, method = "GET", body, signal) {
    if (!target || !/^\/(?:openapi\/v3$|(?:slurmdb|slurm|util)\/)/.test(path))
      throw Error(t("Invalid API request"));
    signal?.throwIfAborted?.();
    const history = method === "GET" && /^\/slurmdb\/v[\d.]+\/jobs\/?(?:\?|$)/.test(path);
    const timeout = AbortSignal.timeout(history ? 120000 : 30000);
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
      signal: signal && AbortSignal.any ? AbortSignal.any([signal, timeout]) : timeout,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.status === 304 && method === "GET" && /[?&]update_time=/.test(path)) return null;
    const raw = await response.text();
    signal?.throwIfAborted?.();
    const auth = response.status === 401 || response.status === 403;
    let status = `HTTP ${response.status}`;
    if (response.status === 401) {
      status = t("Authentication rejected") + " (HTTP 401) · " + path.split("?")[0] +
        "\n" + t("Check the token for this connection and try again.");
    } else if (response.status === 403) {
      status = t("Insufficient permission") + " (HTTP 403)";
    }
    if (response.status === 400 && /Unexpected HTTP body provided when URL Query provided/i.test(raw)) {
      const error = Error(status + " · " + t("Slurm rejected the combination of URL query parameters and a JSON body. Send only one of them."));
      error.status = response.status;
      throw error;
    }
    let result;
    try {
      result = raw ? JSON.parse(raw) : {};
    } catch {
      const error = Error(auth ? status : status + t(" · Expected JSON. Check the API endpoint.") +
        (response.ok ? "" : "\n" + raw));
      error.status = response.status;
      throw error;
    }
    if (!response.ok || result.errors?.length) {
      const details = (Array.isArray(result.errors) ? result.errors : []).map(entry => {
        if (typeof entry === "string") return entry;
        const parts = [entry?.source, entry?.error_number, entry?.error, entry?.description]
          .filter(value => value != null && value !== "");
        return [...new Set(parts)].join(" · ") || JSON.stringify(entry);
      });
      if (result.error) details.push(result.error);
      const error = Error([status, ...details].join("\n") +
        (!details.length && !auth ? " · " + response.statusText : ""));
      error.status = response.status;
      error.result = result;
      error.connectionExpired = response.status === 410 && response.headers.get("X-Panel-Connection-Expired") === "1";
      if (isPermissionDenied(error)) {
        const detail = response.status === 403 ? status : t("Insufficient permission") + ` (HTTP ${response.status})`;
        error.message = [detail, t("Switch to a connection with access to this operation."), ...details].join("\n");
      }
      throw error;
    }
    return result;
  }

  // Only explicit reads are retryable. Slurm also uses GET for requeue and reconfigure.
  const reconnecting = new WeakMap();
  async function read(target, path, signal) {
    const previousId = target?.id;
    const get = () => request(target, path, "GET", undefined, signal);
    try {
      return await get();
    } catch (error) {
      signal?.throwIfAborted?.();
      if (previousId && error.connectionExpired) {
        // Concurrent reads can receive a delayed 410 for an already replaced ID.
        if (target.id === previousId) {
          let pending = reconnecting.get(target);
          if (!pending) {
            pending = connect(target.endpoint, target.token, true)
              .then(fresh => { target.id = fresh.id; })
              .finally(() => reconnecting.delete(target));
            reconnecting.set(target, pending);
          }
          await pending;
        }
        return get();
      }
      if (error.status !== 401 || !target.token) throw error;
      await new Promise(resolve => setTimeout(resolve, 350));
      return get();
    }
  }

  return { settings, connect, request, read };
}
