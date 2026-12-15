import { bodyEditor } from "./components/form.js";
import { language, setLanguage, t } from "./i18n/index.js";
import { createSlurmClient, normalize } from "./slurm/client.js";
import { catalog, resolveSchema } from "./slurm/openapi.js";
import { describe, pages } from "./slurm/resources.js";

const client = createSlurmClient(location.href);
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
function el(tag, value, className) {
  const node = document.createElement(tag);
  if (value != null) node.textContent = value;
  if (className) node.className = className;
  return node;
}
function pageOperations(page) {
  const unique = new Map();
  for (const op of operations) {
    if (describe(op).page !== page) continue;
    const key =
      op.method + op.path.replace(op.version, "").replace(/\{[^}]+\}/g, "{}");
    if (!unique.has(key)) unique.set(key, op);
  }
  return [...unique.values()];
}
let forwarding = false,
  connection,
  current,
  spec,
  operations = [],
  selected,
  data = [],
  seq = 0;
function feedback(node, value, tone = "info") {
  node.textContent = value;
  node.dataset.tone = tone;
}
const message = (value, tone) => feedback($("#message"), value, tone);

function clearLoginError() {
  const note = $("#loginFeedback");
  feedback(note, "");
  for (const field of $$("#login [aria-invalid]")) {
    field.removeAttribute("aria-invalid");
    field.removeAttribute("aria-describedby");
  }
}
function showLoginError(field, value) {
  const note = $("#loginFeedback");
  (field.closest(".clear-field") || field).after(note);
  field.setAttribute("aria-invalid", "true");
  field.setAttribute("aria-describedby", note.id);
  feedback(note, value, "error");
  field.focus({ preventScroll: true });
  note.scrollIntoView({ block: "nearest" });
}
function taskFeedback(value, tone) {
  const note = $("#taskMessage");
  feedback(note, value, tone);
  if (value) note.scrollIntoView({ block: "nearest" });
}
const state = (value) =>
  Array.isArray(value) ? value.join(", ") : (value ?? "—");
const number = (v) => (typeof v === "number" ? v : v?.set ? v.number : "—");
const maxJobs = (row) => number(row.max?.jobs?.active);

function preference(key, fallback) {
  try {
    return localStorage.getItem("slurm-panel." + key) || fallback;
  } catch {
    return fallback;
  }
}
setLanguage(preference("language", "en"));
function applyPreferences() {
  document.documentElement.lang = language;
  document.documentElement.dataset.theme = $("#theme").value;
  $("#language").value = language;
  document.title = "Slurm Panel · " + t("Cluster management");
  for (const node of $$("[data-text]")) node.textContent = t(node.dataset.text);
  for (const attr of ["aria-label", "placeholder"])
    for (const node of $$("[data-" + attr + "]"))
      node.setAttribute(attr, t(node.getAttribute("data-" + attr)));
  $("#status").textContent = t(connection ? "Connected" : "Offline");
  $("#address").textContent = connection?.endpoint || t("No cluster connected");
  $("#crumb").textContent = t(current ? pages[current][0] : "Connection settings");
  if (current) {
    $("#title").textContent = $("#listName").textContent = t(pages[current][0]);
    if (columns[current]) drawMainTools();
    if (columns[current]) render();
    else pageControls();
    if (selected)
      $("#opName").textContent = $("#runOperation").textContent = t(
        describe(selected).title,
      );
  }
  if (!$("#detailPage").hidden) updateDetailTitle(readDetailRoute().id);
  $("#copy-command").textContent = t("Copy command");
  updateMode();
}
const savedTheme = preference("theme", "light");
$("#theme").value = ["light", "dark", "system"].includes(savedTheme)
  ? savedTheme
  : "light";
for (const key of ["theme", "language"]) {
  $("#" + key).onchange = (event) => {
    const value = event.target.value;
    try {
      localStorage.setItem("slurm-panel." + key, value);
    } catch {
      /* Session-only preferences. */
    }
    if (key === "language") {
      setLanguage(value);
      applyPreferences();
    } else document.documentElement.dataset.theme = value;
  };
}
const link = new URLSearchParams(location.search);
const requestedPage = Object.hasOwn(pages, link.get("page"))
  ? link.get("page")
  : null;
if (link.get("embed") === "1") document.body.classList.add("embedded");
$("#connectVersion").value = link.get("version") || "";
const addressKey = "slurm-panel.address";
const credentialKey = "slurm-panel.credential";
let autofilledFor = "";

function addEndpointChoice(endpoint) {
  const choices = $("#endpointChoices");
  if (endpoint && !Array.from(choices.options).some(option => option.value === endpoint))
    choices.append(new Option(endpoint, endpoint));
}

function savedCredential() {
  try {
    const saved = JSON.parse(localStorage.getItem(credentialKey));
    if (typeof saved?.token === "string" && typeof saved?.endpoint === "string")
      return saved;
  } catch {
    /* Invalid or inaccessible browser storage. */
  }
  return null;
}

function fillMatchingToken() {
  const input = $("#token");
  if (autofilledFor) input.value = "";
  autofilledFor = "";
  if (input.value || !$("#rememberToken").checked) return;
  const saved = savedCredential();
  if (!saved) return;
  try {
    if (normalize($("#endpoint").value.trim()) === saved.endpoint) {
      input.value = saved.token;
      autofilledFor = saved.endpoint;
    }
  } catch {
    /* An address may be incomplete while the user types. */
  }
}
$("#token").oninput = () => {
  autofilledFor = "";
};
$("#endpoint").oninput = fillMatchingToken;
for (const [selector, key] of [
  ["#rememberAddress", addressKey],
  ["#rememberToken", credentialKey],
]) {
  $(selector).onchange = (event) => {
    if (!event.target.checked) {
      try {
        localStorage.removeItem(key);
      } catch {
        message(t("The browser could not clear the saved data."));
      }
    }
  };
}
const sessionKey = "slurm-panel.active-session";
function clearSession() {
  try {
    sessionStorage.removeItem(sessionKey);
  } catch {
    /* Storage can be disabled. */
  }
}
function saveSession() {
  try {
    sessionStorage.setItem(
      sessionKey,
      JSON.stringify({
        endpoint: connection.endpoint,
        token: connection.token,
        version: connection.version,
        page: current,
        entry: location.pathname + location.search,
      }),
    );
    return true;
  } catch {
    return false;
  }
}
async function restoreSession() {
  if (performance.getEntriesByType("navigation")[0]?.type !== "reload") {
    clearSession();
    return;
  }
  let saved;
  try {
    saved = JSON.parse(sessionStorage.getItem(sessionKey));
  } catch {
    clearSession();
    return;
  }
  if (!saved) return;
  try {
    if (
      saved.entry !== location.pathname + location.search ||
      !Object.hasOwn(pages, saved.page) ||
      typeof saved.token !== "string" ||
      !saved.token ||
      normalize(saved.endpoint) !== saved.endpoint
    ) {
      clearSession();
      return;
    }
  } catch {
    clearSession();
    return;
  }
  $("#startup").textContent = t("Restoring connection…");
  $("#endpoint").value = saved.endpoint;
  $("#connectVersion").value = saved.version || "";
  autofilledFor = saved.endpoint;
  $("#token").value = saved.token;
  updateMode();
  await checkConnection(true, saved.page);
}
function rememberConnection(endpoint, token) {
  try {
    if ($("#rememberAddress").checked)
      localStorage.setItem(addressKey, endpoint);
    if ($("#rememberToken").checked)
      localStorage.setItem(credentialKey, JSON.stringify({ endpoint, token }));
    return "";
  } catch {
    return t("Connected, but the browser could not save these settings.");
  }
}

function call(path, method = "GET", body, target = connection) {
  return client.request(target, path, method, body);
}

function disconnect() {
  seq++;
  connection = null;
  spec = null;
  operations = [];
  data = [];
  current = null;
  selected = null;
  updateResourceNav();
  $("#address").textContent = t("No cluster connected");
  $("#connection").classList.add("active");
  $("#status").textContent = t("Offline");
  $("#status").className = "";
  $("#crumb").textContent = t("Connection settings");
  if (!$("#detailPage").hidden) leaveDetailPage();
  $("#connect").hidden = false;
  $("#panel").hidden = true;
  delete $("#taskDialog").dataset.changed;
  $("#taskDialog").close();
  $("#resourceResult").replaceChildren();
  $("#token").value = "";

  $("#summaryTable tbody").replaceChildren();
  $$("nav button").forEach((b) => {
    b.disabled = true;
    b.hidden = false;
    b.classList.remove("active");
  });
  message("");
}
const copyCommand = $("#copy-command");
let copyFeedbackTimer;
const lifespanSelect = $("#token-lifespan");
function updateTokenCommand() {
  $("#token-command").textContent = "scontrol token lifespan=" + lifespanSelect.value;
  clearTimeout(copyFeedbackTimer);
  copyCommand.textContent = t("Copy command");
}
lifespanSelect.onchange = updateTokenCommand;
updateTokenCommand();
copyCommand.onclick = async () => {
  const command = $("#token-command");
  clearTimeout(copyFeedbackTimer);
  try {
    await navigator.clipboard.writeText(command.textContent);
    copyCommand.textContent = t("Copied");
  } catch {
    const range = document.createRange();
    range.selectNodeContents(command);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    copyCommand.textContent = t("Copy manually");
  }
  copyFeedbackTimer = setTimeout(() => {
    copyCommand.textContent = t("Copy command");
  }, 2400);
};

let checkId = 0,
  lastProbe;
function updateMode() {
  const version = $("#connectVersion").value.trim();
  $("#versionMode").textContent =
    version && version !== "auto" ? version : t("Auto-detect");
  const line = $("#probeStatus");
  line.hidden = !lastProbe;
  if (lastProbe)
    line.textContent =
      t("Token accepted by server") +
      " · " +
      lastProbe.versions.join(", ") +
      (lastProbe.exp
        ? " · " +
          t("Expires") +
          " " +
          new Date(lastProbe.exp * 1000).toLocaleString(language)
        : "");
}
function resetProbe() {
  clearLoginError();
  message("");
  checkId++;
  lastProbe = null;
  $("#login button[type=submit]").disabled = $("#detect").disabled = false;
  $("#versions").replaceChildren(new Option("auto", "auto"));
  updateMode();
}
for (const selector of ["#endpoint", "#token", "#connectVersion"])
  $(selector).addEventListener("input", resetProbe);
function tokenExpiry(token) {
  try {
    const parts = token.split(".");
    if (
      parts.length !== 3 ||
      parts.some((p) => !p || !/^[A-Za-z0-9_-]+$/.test(p))
    )
      throw Error();
    const decode = (part) =>
      JSON.parse(
        new TextDecoder().decode(
          Uint8Array.from(
            atob(part.replace(/-/g, "+").replace(/_/g, "/")),
            (c) => c.charCodeAt(0),
          ),
        ),
      );
    const header = decode(parts[0]),
      claims = decode(parts[1]);
    if (
      typeof header?.alg !== "string" ||
      !header.alg ||
      header.alg.toLowerCase() === "none" ||
      !claims ||
      Array.isArray(claims) ||
      typeof claims !== "object"
    )
      throw Error();
    if (["exp", "nbf"].some((k) => k in claims && !Number.isFinite(claims[k])))
      throw Error();
    return { exp: claims.exp, nbf: claims.nbf };
  } catch {
    throw Error(t("Invalid JWT format"));
  }
}
async function requiresToken(path, target) {
  try {
    await call(path, "GET", undefined, { ...target, token: "" });
    return false;
  } catch (e) {
    if (e.status === 401 || e.status === 403) return true;
    throw e;
  }
}
async function checkConnection(login, resumePage = null) {
  if (!$("#endpoint").reportValidity() || !$("#token").reportValidity()) return;
  if (!$("#connectVersion").checkValidity()) {
    $("#advancedConnection").open = true;
    $("#connectVersion").reportValidity();
    return;
  }
  const id = ++checkId,
    button = $("#login button[type=submit]");
  button.disabled = $("#detect").disabled = true;
  lastProbe = null;
  updateMode();
  clearLoginError();
  let errorField = $("#endpoint");
  message(t("Checking…"));
  try {
    const endpoint = normalize($("#endpoint").value.trim());
    errorField = $("#token");
    if (autofilledFor && endpoint !== autofilledFor)
      throw Error(t("The endpoint changed. Enter its token."));
    const token = $("#token")
      .value.trim()
      .replace(/^SLURM_JWT=/, "")
      .trim();
    const { exp, nbf } = tokenExpiry(token),
      now = Date.now() / 1000;
    if (exp !== undefined && exp <= now) throw Error(t("Token expired. Generate a new token and paste it here."));
    if (nbf !== undefined && nbf > now) throw Error(t("Token is not yet valid"));
    errorField = $("#endpoint");
    const target = await client.connect(endpoint, token, forwarding);
    const doc = await call("/openapi/v3", "GET", undefined, target);
    if (id !== checkId) return;
    let ops = catalog(doc);
    const versions = [...new Set(ops.map((o) => o.version))];
    if (!versions.length) throw Error(t("No supported Slurm OpenAPI operations found."));
    $("#versions").replaceChildren(
      ...["auto", ...versions].map((v) => new Option(v, v)),
    );
    const manual = $("#connectVersion").value.trim();
    if (manual && manual !== "auto") {
      const wanted = manual.startsWith("v") ? manual : "v" + manual;
      if (!versions.includes(wanted)) {
        errorField = $("#connectVersion");
        $("#advancedConnection").open = true;
        throw Error(
          wanted + " · " + t("Available versions") + ": " + versions.join(", "),
        );
      }
      ops = ops.filter((o) => o.version === wanted);
    }
    const knownRead =
      /^\/(slurm|slurmdb)\/v[0-9.]+\/(ping|diag|nodes|partitions|accounts|users|clusters|jobs|conf)\/?$/;
    const candidates = ops.filter(
      (o) =>
        o.method === "GET" &&
        knownRead.test(o.path) &&
        !o.params.some((p) => p.required),
    );
    const ordered = [
      ...new Set([
        ...candidates.filter((o) => o.path.endsWith("/ping/")),
        ...candidates,
      ]),
    ];
    let verified = await requiresToken("/openapi/v3", target);
    if (!ordered.length && !verified)
      throw Error(t("No read-only operation available for validation"));
    let accepted = !ordered.length && verified;
    const tried = new Set();
    for (const probe of ordered) {
      if (id !== checkId) return;
      if (tried.has(probe.path.replace(probe.version, ""))) continue;
      tried.add(probe.path.replace(probe.version, ""));
      try {
        await call(probe.path, "GET", undefined, target);
        accepted = true;
        if (verified || (await requiresToken(probe.path, target))) {
          verified = true;
          break;
        }
      } catch (e) {
        if (e.status !== 403) throw e;
      }
      if (id !== checkId) return;
    }
    if (id !== checkId) return;
    if (!accepted) throw Error(t("Insufficient permission") + " (HTTP 403)");
    if (!verified) throw Error(t("The endpoints allow anonymous reads; token validity could not be verified."));
    lastProbe = { versions, exp };
    updateMode();
    message("");
    if (!login) return;
    const previousPage = connection?.endpoint === endpoint ? current : null;
    target.version = manual;
    if (connection?.endpoint !== endpoint) {
      foldedAccounts.clear();
      listViews.clear();
      $("#search").value = "";
    }
    connection = target;
    document.body.classList.remove("editing-connection");
    addEndpointChoice(endpoint);
    spec = doc;
    operations = ops;
    const storageMessage = resumePage
      ? ""
      : rememberConnection(endpoint, token);
    autofilledFor = "";
    $("#token").value = "";
    $("#connect").hidden = true;
    $("#status").textContent = t("Connected");
    $("#connection").classList.remove("active");
    $("#status").className = "online";
    $("#address").textContent = endpoint;
    for (const b of $$("nav button")) {
      const enabled = Boolean(availablePage(b.dataset.page));
      b.disabled = !enabled;
      b.hidden = !enabled;
    }
    delete document.body.dataset.starting;
    const loadingPage = navigate(
      availablePage(resumePage) || availablePage(previousPage) ||
        availablePage(requestedPage) ||
        Object.keys(pages).map(availablePage).find(Boolean),
    );
    restoreDetailPage();
    await loadingPage;
    if (!saveSession())
      message(t("Tab storage is unavailable. Reconnect after refreshing."));
    else if (storageMessage) message(storageMessage);
  } catch (e) {
    if (resumePage && id === checkId) {
      clearSession();
      $("#token").value = "";
      autofilledFor = "";
    }

    if (id === checkId) {
      delete document.body.dataset.starting;
      message("");
      showLoginError(e.status === 401 ? $("#token") : errorField,
        e instanceof TypeError || e.name === "TimeoutError"
          ? t("Cannot reach the cluster. Check the endpoint, network or CORS settings.")
          : e.message,
      );
    }
  } finally {
    if (id === checkId) button.disabled = $("#detect").disabled = false;
  }
}
$("#detect").onclick = () => checkConnection(false);
$("#login").onsubmit = (e) => {
  e.preventDefault();
  checkConnection(true);
};
$("#connectVersion").addEventListener(
  "invalid",
  () => ($("#advancedConnection").open = true),
);
function closeConnectionSettings() {
  if (!document.body.classList.contains("editing-connection")) return;
  document.body.classList.remove("editing-connection");
  $("#connect").hidden = true;
  $("#connection").classList.remove("active");
  $("#token").value = "";
  autofilledFor = "";
  resetProbe();
}
$("#connection").onclick = () => {
  if (!connection || document.body.classList.contains("editing-connection")) return;
  document.body.classList.add("editing-connection");
  $("#connection").classList.add("active");
  $("#endpoint").value = connection.endpoint;
  $("#token").value = connection.token;
  autofilledFor = connection.endpoint;
  $("#connectVersion").value = connection.version || "";
  $("#connect").hidden = false;
  resetProbe();
  $("#endpoint").focus();
};
$("#returnWorkspace").onclick = closeConnectionSettings;
$("#disconnectCluster").onclick = () => {
  closeConnectionSettings();
  clearSession();
  disconnect();
  fillMatchingToken();
};
const findOp = (method, suffix, group) =>
  operations.find(
    (o) =>
      o.method === method &&
      o.path === "/" + group + "/" + o.version + "/" + suffix,
  );
function availablePage(page) {
  if (!page) return null;
  return (
    (page === "accounts" ? ["accounts", "users", "associations"] : [page]).find(
      (id) => pageOperations(id).length,
    ) || null
  );
}
function limitSchema(op) {
  if (!op) return {};
  const path = ["associations", "*", "max", "jobs", "active"];
  let schema = resolve(op.op.requestBody).content?.["application/json"]?.schema;
  for (const key of path) {
    const obj = resolve(schema);
    schema = key === "*" ? obj.items : obj.properties?.[key];
  }
  return resolve(schema);
}
const isAccounting = (page) =>
  ["accounts", "users", "associations"].includes(page);
const compactNav = matchMedia("(max-width: 720px)");
function updateResourceNav() {
  const nav = $("#resourceNav");
  const compact = compactNav.matches && typeof nav.showPopover === "function";
  nav.toggleAttribute("popover", compact);
  $("#resourceMenu").hidden = !compact || !connection || !nav.querySelector("button:not([hidden])");
  $("#resourceMenu").classList.toggle("active", Boolean(nav.querySelector("button.active")));
}
function revealCurrentNav() {
  if (compactNav.matches) return;
  const nav = $("aside nav"), item = nav.querySelector('[aria-current="page"]');
  if (!item) return;
  const area = nav.getBoundingClientRect(), rect = item.getBoundingClientRect();
  if (rect.top < area.top + 3) nav.scrollTop += rect.top - area.top - 3;
  else if (rect.bottom > area.bottom - 3) nav.scrollTop += rect.bottom - area.bottom + 3;
}
compactNav.addEventListener("change", () => {
  updateResourceNav();
  revealCurrentNav();
});
async function navigate(page) {
  closeConnectionSettings();
  if (!$("#detailPage").hidden) {
    history.replaceState(null, "", location.pathname + location.search);
    leaveDetailPage();
  }
  if (current && columns[current]) mainView().search=$("#search").value;
  const request = ++seq;
  const pageChanged = current !== page;
  current = page;
  $("#search").value=columns[page]?mainView().search:"";
  $("#queueTools").hidden = !columns[page];
  $("#detailLookup").replaceChildren();
  $("#detailLookup").hidden = true;
  if (connection) saveSession();
  message("");
  $("#panel").hidden = false;
  $("#taskDialog").close();
  selected = null;
  $("#resourceResult").replaceChildren();
  $("#crumb").textContent = t(pages[page][0]);
  $$("nav button").forEach((b) =>
    b.classList.toggle(
      "active",
      b.dataset.page === (isAccounting(page) ? "accounts" : page),
    ),
  );
  if ($("#resourceNav").hasAttribute("popover")) $("#resourceNav").hidePopover();
  for (const b of $$("nav button")) {
    if (b.classList.contains("active")) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
  updateResourceNav();
  if (pageChanged) revealCurrentNav();
  if (page !== "associations") associationFilter = "";
  const [name, , group, key] = pages[page];
  $("#title").textContent = t(name);

  $("#listName").textContent = t(name);
  data = [];
  accountGroups = null;
  $("#summaryTable").hidden = $("#metrics").hidden = !columns[page];
  if (!columns[page]) {
    pageControls();
    const primary = pageOperations(page).find(
      (op) =>
        op.method === "GET" &&
        !describe(op).confirm &&
        !op.path.includes("{") &&
        !op.params.some((p) => p.required),
    );
    $("#refresh").hidden = !primary;
    if (primary) {
      message(t("Loading…"));
      try {
        const result = await call(primary.path);
        if (request === seq) {
          showResult($("#resourceResult"), result);
          message("");
        }
      } catch (e) {
        if (request === seq) message(e.message, "error");
      }
    }
    return;
  }
  $("#refresh").hidden = false;
  drawMainTools();
  render();
  message(t("Loading…"));
  try {
    const op = findOp("GET", key + "/", group);
    if (!op) throw Error(t("This endpoint does not expose this operation."));
    const result = await call(op.path);
    if (request !== seq) return;
    if (!Array.isArray(result[key]))
      throw Error(t("The response does not match the API schema."));
    data = result[key];
    drawMainTools();
    if (page === "accounts") {
      accountGroups = null;
      const associations = findOp("GET", "associations/", "slurmdb");
      if (associations) {
        render();
        try {
          const links = await call(associations.path);
          if (request !== seq) return;
          if (Array.isArray(links.associations)) accountGroups = buildAccountGroups(data, links.associations);
        } catch (error) {
          if (request !== seq) return;
          render();
          message(t("Associations unavailable") + " · " + error.message, "error");
          return;
        }
      }
    }
    render();
    message((result.warnings || []).map((w) => w.description).join(" / "));
  } catch (e) {
    if (request === seq) message(e.message, "error");
  }
}
$$("nav button").forEach(
  (b) =>
    (b.onclick = () => {
      navigate(b.dataset.page);
    }),
);
$("#refresh").onclick = () => navigate(current);
$("#search").oninput = () => render();
const jobColumns = [
  ["job_id", "Job ID"], ["name", "Name"], ["user_name", "User"], ["account", "Account"],
  ["partition", "Partitions"], ["job_state", "State"], ["priority", "Priority"], ["state_reason", "Reason"],
  ["submit_time", "Submitted"], ["start_time", "Start time"], ["time_limit", "Time limit (minutes)"],
  ["cpus", "CPUs"], ["node_count", "Nodes"], ["nodes", "Allocated nodes"], ["qos", "QoS"],
];
const listViews = new Map();
function listView(id, defaults) {
  if (!listViews.has(id)) listViews.set(id, {
    filters: new Map(), visible: new Set(defaults), sort: "", direction: 1, search: "",
  });
  return listViews.get(id);
}
function jobValue(row, key) {
  let value = row[key];
  if (Array.isArray(value)) value = value.join(", ");
  else if (value && typeof value === "object")
    value = value.infinite ? Infinity : value.set ? value.number : null;
  if (key === "state_reason" && value === "None") return null;
  if ((key === "start_time" || key === "submit_time") && !value) return null;
  return value === "" ? null : value;
}
function jobText(row, key) {
  const value = jobValue(row, key);
  if (value == null) return "—";
  if (value === Infinity) return "∞";
  if (key === "start_time" || key === "submit_time")
    return new Date(value * 1000).toLocaleString(language);
  return value;
}
function filterValues(value) {
  return (Array.isArray(value) ? value : String(value ?? "").split(","))
    .map(v => String(v).trim()).filter(v => v && v !== "—");
}
function matchesFilters(view, row, valueOf) {
  return [...view.filters].every(([k,v]) => filterValues(valueOf(row,k)).includes(v));
}
function sortList(rows, view, valueOf) {
  if (!view.sort) return rows;
  const collator = new Intl.Collator(language, {numeric:true});
  return rows.sort((a,b) => {
    const x = valueOf(a,view.sort), y = valueOf(b,view.sort);
    const missing = v => v == null || v === "" || v === "—";
    if (missing(x) || missing(y)) return Number(missing(x)) - Number(missing(y));
    return view.direction * (typeof x === "number" && typeof y === "number"
      ? Number(x > y) - Number(x < y) : collator.compare(x,y));
  });
}
// Measure the browser's intrinsic column widths, including labels, badges and row actions.
const columnLayouts = new WeakMap();
function fitColumns(table, fields, view, choices) {
  const wrap = table.parentElement;
  const layout = () => {
    if (!wrap.clientWidth) return;
    const keys = fields.map(([key]) => key);
    const headers = Array.from(table.tHead.rows[0].cells);
    const rows = Array.from(table.tBodies[0].rows);
    const regular = rows.filter(row => row.cells.length === headers.length);
    const spanning = rows.filter(row => row.cells.length === 1);
    for (const cell of headers) cell.hidden = false;
    for (const row of regular) for (const cell of row.cells) cell.hidden = false;
    for (const row of spanning) row.cells[0].colSpan = headers.length;
    const chosen = new Set([keys[0]]);
    if (view.selectedColumns) {
      for (const key of keys) if (view.selectedColumns.has(key)) chosen.add(key);
    } else {
      table.style.width = "1px";
      const widths = headers.map(cell => cell.getBoundingClientRect().width);
      table.style.removeProperty("width");
      let remaining = wrap.clientWidth - widths[keys.length] - widths[0];
      for (const key of [...view.visible, ...keys]) {
        const i = keys.indexOf(key);
        if (i < 0 || chosen.has(key) || widths[i] > remaining) continue;
        chosen.add(key);
        remaining -= widths[i];
      }
    }
    keys.forEach((key,i) => {
      if (chosen.has(key)) return;
      headers[i].hidden = true;
      for (const row of regular) row.cells[i].hidden = true;
    });
    for (const row of spanning) row.cells[0].colSpan = chosen.size + 1;
    for (const box of choices.querySelectorAll("[data-column]")) box.checked = chosen.has(box.dataset.column);
  };
  columnLayouts.set(table, layout);
  layout();
}
let columnLayoutFrame;
function scheduleColumnLayout() {
  cancelAnimationFrame(columnLayoutFrame);
  columnLayoutFrame = requestAnimationFrame(() => {
    for (const table of document.querySelectorAll("table")) columnLayouts.get(table)?.();
  });
}
window.addEventListener("resize", scheduleColumnLayout);
document.addEventListener("toggle", scheduleColumnLayout, true);
function listHeader(head, fields, view, refresh) {
  head.replaceChildren();
  for (const [key,title] of fields) {
    const th = el("th"), button = actionButton(title, () => {
      view.direction = view.sort === key ? -view.direction :
        ["priority","job_id","submit_time","start_time"].includes(key) ? -1 : 1;
      view.sort = key;
      const table=head.closest("table");
      refresh();
      table?.querySelector('[data-sort="'+key+'"]')?.focus({preventScroll:true});
    });
    button.dataset.sort = key;
    if (view.sort === key) th.setAttribute("aria-sort",view.direction === 1 ? "ascending":"descending");
    th.append(button); head.append(th);
  }
  head.append(el("th",t("Actions")));
}
function listTools(filters, choices, fields, keys, rows, view, valueOf, refresh, resetSearch) {
  filters.replaceChildren();
  choices.setAttribute("aria-label", t("Columns"));
  choices.replaceChildren(el("span", t("Columns"), "column-caption"));
  const selects = [];
  for (const key of keys) {
    const label = el("label", t(fields.find(([k])=>k===key)[1]));
    const select = el("select");
    select.dataset.filter=key;
    select.add(new Option(t("All"),""));
    const values = new Set(rows.flatMap(row=>filterValues(valueOf(row,key))));
    if (view.filters.has(key)) values.add(view.filters.get(key));
    for (const value of [...values].sort()) select.add(new Option(value,value));
    select.value=view.filters.get(key)||"";
    select.onchange=()=>{
      if (select.value) view.filters.set(key,select.value); else view.filters.delete(key);
      refresh();
    };
    selects.push(select); label.append(select); filters.append(label);
  }
  filters.append(actionButton("Reset filters",()=>{
    view.filters.clear(); selects.forEach(s=>s.value=""); resetSearch(); refresh();
  }));
  fields.forEach(([key,title],i)=>{
    const label=el("label"),box=el("input");
    box.type="checkbox"; box.checked=view.visible.has(key); box.disabled=i===0;
    box.dataset.column = key;
    box.onchange=()=>{
      view.selectedColumns = new Set(
        Array.from(choices.querySelectorAll("[data-column]:checked"), input => input.dataset.column),
      );
      if (!box.checked && view.sort === key) view.sort="";
      refresh();
    };
    label.append(box,document.createTextNode(t(title))); choices.append(label);
  });
}
const mainKeys = {
  accounts:["name","organization","description"], users:["name","account","administrator_level"],
  nodes:["name","state","cpus","alloc_cpus","real_memory","partitions"],
  partitions:["name","state","nodes","node_count","cpus"],
  associations:["cluster","account","user","partition"],
};
const mainFilters = {
  accounts:["organization"], users:["account","administrator_level"], nodes:["state","partitions"],
  partitions:["state"], associations:["cluster","account","user","partition"],
  jobs:["job_state","user_name","account","partition"],
};
const extraFields = {
  nodes: [["features","Available features"],["weight","Node weight"],["reason","State reason"]],
  partitions: [["qos","QoS"]],
  associations: [["id","ID"],["priority","Priority"],["qos","QoS"]],
};
function mainFields() {
  if (current === "jobs") return jobColumns;
  return [...mainKeys[current].map((k,i)=>[k,columns[current][i]]), ...(extraFields[current] || [])];
}
function mainView() {
  return listView(current,current==="jobs"?jobColumns.slice(0,9).map(f=>f[0]):mainKeys[current]);
}
function mainValue(row,key) {
  const i = mainKeys[current]?.indexOf(key) ?? -1;
  return i < 0 ? jobValue(row,key) : cells(row)[i];
}
function drawMainTools() {
  listTools($("#queueFilters"),$("#queueColumns"),mainFields(),mainFilters[current],data,
    mainView(),mainValue,render,()=>{$("#search").value="";associationFilter="";});
}
const columns = {
  accounts: ["Account", "Organization", "Description", "Actions"],
  users: ["User", "Default account", "Privileges", "Actions"],
  jobs: ["Job ID", "Name", "User", "Account", "Partitions", "State", "Priority", "Reason", "Actions"],
  nodes: [
    "Node",
    "State",
    "CPUs",
    "Allocated CPUs",
    "Memory (MiB)",
    "Partitions",
    "Actions",
  ],
  partitions: ["Partitions", "State", "Node", "Nodes", "Total CPUs", "Actions"],
  associations: ["Cluster", "Account", "User", "Partitions", "Actions"],
};

function cells(r) {
  if (current === "accounts") return [r.name, r.organization, r.description];
  if (current === "users")
    return [r.name, r.default?.account, state(r.administrator_level)];

  if (current === "jobs") return jobColumns
    .map(([key]) => jobText(r, key));
  if (current === "nodes")
    return [
      r.name,
      state(r.state),
      r.cpus,
      r.alloc_cpus,
      r.real_memory,
      state(r.partitions),
    ];
  if (current === "partitions")
    return [
      r.name,
      state(r.partition?.state ?? r.state),
      r.nodes?.configured ?? (typeof r.nodes === "string" ? r.nodes : null),
      r.nodes?.total ?? r.total_nodes,
      r.cpus?.total ?? r.total_cpus,
    ];
  return [
    r.cluster,
    r.account,
    r.user || t("Account level"),
    r.partition || t("All partitions"),
  ];
}
let associationFilter = "";
function actionButton(title, fn) {
  const b = el("button", t(title));
  b.type = "button";
  b.onclick = fn;
  return b;
}
function operationLink(title, method, group, path, params = {}, body) {
  const op = findOp(method, path, group);
  if (!op) return null;
  return actionButton(title, async () => {
    choose(op);
    for (const input of $$("#params [data-key]"))
      if (Object.hasOwn(params, input.dataset.key))
        input.value = params[input.dataset.key];
    if (body !== undefined) setBody(op, body);
  });
}
function addLink(parent, ...args) {
  const b = operationLink(...args);
  if (b) parent.append(b);
}
const jobDetail = { resource: "job", parameter: "job_id", title: "Job details", field: "Job ID" };
const nodeDetail = { resource: "node", parameter: "node_name", title: "Node details", field: "Node" };
const clusterDetail = { resource: "cluster", parameter: "cluster_name", title: "Cluster details", field: "Cluster" };
function detailConfig() {
  if (current === "clusters") return clusterDetail;
  return current === "nodes" ? nodeDetail : jobDetail;
}
function isPageDetail(op) {
  if (!["jobs", "history", "nodes", "clusters"].includes(current) || op.method !== "GET") return false;
  const { resource, parameter } = detailConfig();
  return op.path.replace(/\/$/, "").endsWith("/" + resource + "/{" + parameter + "}");
}
function readDetailRoute() {
  return history.state?.recordDetail || history.state?.jobDetail;
}
function updateDetailTitle(id) {
  const title = t(detailConfig().title);
  $("#crumb").textContent = title;
  $("#detailPageTitle").textContent = title + (detailConfig() === jobDetail ? " #" : " · ") + id;
}
async function loadPageDetail(container, op, id, query = "") {
  const view = el("div", t("Loading…"), "record-view page-detail");
  view.setAttribute("aria-live", "polite");
  container.replaceChildren(view);
  try {
    if (!id || [".", ".."].includes(id) || id.includes("/")) throw Error(t("Invalid path parameter"));
    const result = await call(op.path.replace("{" + detailConfig().parameter + "}", encodeURIComponent(id)) + query);
    if (!view.isConnected) return;
    showResult(view, result, true);
  } catch (error) {
    feedback(view, error.message, "error");
  }
}

let returnFocus;
let listScroll = [];
function openDetailPage(op, id, query = "", push = true) {
  if ($("#taskDialog").open) $("#taskDialog").close();
  if ($("#detailPage").hidden) {
    returnFocus = document.activeElement;
    listScroll = [document.querySelector("main"), ...$$("#panel .overflow")].map(node =>
      [node, node.scrollTop, node.scrollLeft]);
  }
  if (push) {
    const route = { page: current, endpoint: connection.endpoint, id, query };
    history.pushState({ recordDetail: route }, "", "#" + detailConfig().resource + "=" + encodeURIComponent(id));
  }
  $("#panel").hidden = true;
  $("#detailPage").hidden = false;
  updateDetailTitle(id);
  $("main").scrollTop = 0;
  $("#detailPageTitle").focus({ preventScroll: true });
  loadPageDetail($("#detailPageContent"), op, id, query);
}
function leaveDetailPage() {
  $("#detailPage").hidden = true;
  $("#detailPageContent").replaceChildren();
  $("#panel").hidden = !connection;
  scheduleColumnLayout();
  if (current) $("#crumb").textContent = t(pages[current][0]);
  for (const [node, top, left] of listScroll) node.scrollTo(left, top);
  listScroll = [];
  if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  returnFocus = null;
}
function restoreDetailPage() {
  const route = readDetailRoute();
  if (connection && route?.endpoint === connection.endpoint && route.page === current) {
    const op = pageOperations(current).find(isPageDetail);
    if (op) return openDetailPage(op, route.id, route.query, false);
  }
  if (!$("#detailPage").hidden) leaveDetailPage();
}
window.addEventListener("popstate", restoreDetailPage);
$("#backToList").onclick = () => history.back();
function recordDetailButton(op, id) {
  return actionButton(detailConfig().title, () => openDetailPage(op, String(id)));
}

function openDetailLookup(op) {
  const area = $("#detailLookup");
  area.hidden = false;
  const form = el("form");
  area.replaceChildren(form);
  const label = el("label", t(detailConfig().field)), input = el("input");
  input.required = true;
  input.dataset.key = detailConfig().parameter;
  label.append(input);
  form.append(label);
  enhanceInput(input);
  const more = el("details");
  more.append(el("summary", t("More filters")));
  for (const p of op.params.map(p => resolve(p)).filter(p => p.in === "query")) {
    const field = el("label", fieldLabel(p.name));
    const control = el(p.schema?.enum ? "select" : "input");
    if (p.schema?.enum) {
      for (const value of ["", ...p.schema.enum]) control.add(new Option(value, value));
    }
    control.name = p.name;
    control.required = Boolean(p.required);
    field.append(control);
    more.append(field);
  }
  if (more.childElementCount > 1) form.append(more);
  const run = el("button", t("View"), "primary");
  const close = actionButton("Close", () => {
    area.hidden = true;
    area.replaceChildren();
    $("#resourceActions [data-detail-lookup]")?.focus();
  });
  const actions = el("div", null, "lookup-actions");
  actions.append(run, close);
  form.append(actions);
  form.onsubmit = event => {
    event.preventDefault();
    const query = new URLSearchParams();
    for (const [key, value] of new FormData(form)) if (value) query.append(key, value);
    openDetailPage(op, input.value.trim(), query.size ? "?" + query : "");
  };
  input.focus();
}
function pageControls() {
  const tabs = $("#accountTabs"),
    actions = $("#resourceActions");
  tabs.hidden = !isAccounting(current);
  tabs.replaceChildren();
  actions.replaceChildren();
  if (isAccounting(current)) {
    for (const page of ["accounts", "users", "associations"]) {
      if (!pageOperations(page).length) continue;
      const b = actionButton(pages[page][0], () => {
        $("#search").value = "";
        associationFilter = "";
        navigate(page);
      });
      b.classList.toggle("active", page === current);
      tabs.append(b);
    }
  }
  for (const op of pageOperations(current)) {
    if (isPageDetail(op)) {
      const lookup = actionButton(describe(op).title, () => openDetailLookup(op));
      lookup.dataset.detailLookup = "";
      actions.append(lookup);
      continue;
    }
    const b = actionButton(describe(op).title, () => {
      choose(op);
      const suffix = op.path.split("/").slice(3).join("/");
      if (op.method === "POST") {
        const seeds = {
          "accounts/": {
            accounts: [{ name: "", description: "", organization: "" }],
          },
          "users/": { users: [{ name: "" }] },
          "associations/": {
            associations: [
              { account: associationFilter, user: "", cluster: "" },
            ],
          },
          "job/submit": { script: "#!/bin/bash\n", job: { name: "" } },
        };
        if (seeds[suffix] && op.op.requestBody) setBody(op, seeds[suffix]);
      }
    });
    if ($("#resourceNav").querySelector('[data-page="' + current + '"]')) {
      const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      const use = document.createElementNS(icon.namespaceURI, "use");
      use.setAttribute("href", "#i-" + (op.method === "DELETE" ? "remove" :
        describe(op).confirm ? "edit" : "search"));
      icon.setAttribute("class", "icon");
      icon.setAttribute("aria-hidden", "true");
      icon.append(use);
      b.prepend(icon);
      b.classList.add("resource-action");
    }
    actions.append(b);
  }
}
function rowActions(row, td) {
  if (current === "accounts" || current === "users") {
    const account = current === "accounts";
    const group = account ? "account" : "user";
    const key = account
      ? "account_name"
      : findOp("GET", "user/{user_name}", "slurmdb")
        ? "user_name"
        : "name";
    const path = group + "/{" + key + "}";
    const params = { [key]: row.name };
    addLink(td, "Record details", "GET", "slurmdb", path, params);
    const item = account
      ? {
          name: row.name,
          organization: row.organization,
          description: row.description,
        }
      : { name: row.name };
    addLink(
      td,
      "Edit",
      "POST",
      "slurmdb",
      current + "/",
      {},
      { [current]: [item] },
    );
    if (account && availablePage("associations"))
      td.append(
        actionButton("Memberships", () => {
          associationFilter = row.name;
          $("#search").value = "";
          navigate("associations");
        }),
      );
    addLink(td, "Delete", "DELETE", "slurmdb", path, params);
  } else if (current === "associations") {
    const identity = {
      account: row.account,
      cluster: row.cluster,
      user: row.user,
      partition: row.partition,
      ...(row.id == null ? {} : { id: row.id }),
    };
    addLink(
      td,
      "Edit",
      "POST",
      "slurmdb",
      "associations/",
      {},
      { associations: [identity] },
    );
    const limit = limitSchema(findOp("POST", "associations/", "slurmdb"));
    if (limit.properties?.number || limit.type === "integer")
      td.append(actionButton("Edit limit", () => quickAction(row)));
  } else if (current === "jobs") {
    const detail = findOp("GET", "job/{job_id}", "slurm");
    if (detail) td.append(recordDetailButton(detail, row.job_id));
    const edit = findOp("POST", "job/{job_id}", "slurm");
    if (edit) td.append(actionButton("Edit", () => choose(edit, row)));
    if (findOp("DELETE", "job/{job_id}", "slurm"))
      td.append(actionButton("Cancel job", () => quickAction(row)));
  } else {
    const node = current === "nodes";
    const key = node ? "node_name" : "partition_name";
    const path = (node ? "node" : "partition") + "/{" + key + "}";
    if (node) {
      const detail = findOp("GET", path, "slurm");
      if (detail) td.append(recordDetailButton(detail, row.name));
      nodeMaintenanceActions(row, td, path);
    } else addLink(td, "Record details", "GET", "slurm", path, { [key]: row.name });
    if (node) {
      const edit = findOp("POST", path, "slurm");
      if (edit) td.append(actionButton("Edit", () => choose(edit, row)));
    } else addLink(td, "Edit", "POST", "slurm", path, { [key]: row.name });
  }
}
function nodeMaintenanceActions(row, td, path) {
  const op = findOp("POST", path, "slurm");
  if (!op || !row.name) return;
  const body = resolve(op.op.requestBody);
  const fields = resolve(body.content?.["application/json"]?.schema).properties;
  const field = resolve(fields?.state);
  const array = field.type === "array";
  const choices = (array ? resolve(field.items) : field).enum;
  const unavailable = state(row.state).split(/[^A-Z_]+/).some(
    (flag) => ["DOWN", "DRAIN", "DRAINED", "DRAINING", "FAIL", "FAILING"].includes(flag),
  );
  const command = unavailable ? "RESUME" : "DRAIN";
  const drain = command === "DRAIN";
  if (!choices?.includes(command) || (drain && !fields.reason)) return;
  const title = drain ? "Drain" : "Resume";
  td.append(actionButton(title, () => {
    const target = connection;
    const detail = [
      target.endpoint, row.name + " · " + t("Current state") + " " + state(row.state),
      row.reason,
      t(drain ? "Stop assigning new jobs and let running jobs finish." : "Request a return to scheduling. Availability depends on the controller and node health."),
    ].filter(Boolean).join("\n");
    confirmAction(t(title), detail, undefined, async () => {
      const update = { state: array ? [command] : command };
      if (drain) update.reason = $("#drainReason").value.trim();
      try {
        await call(op.path.replace("{node_name}", encodeURIComponent(row.name)), op.method, update, target);
        if (current === "nodes" && connection === target) {
          await navigate("nodes");
          if (!$("#message").textContent) message(t("State update request accepted."));
        }
      } catch (error) {
        message(error.message, "error");
      }
    }, drain);
  }));
}
let accountGroups = null;
const foldedAccounts = new Set();
function buildAccountGroups(accounts, links) {
  const records = new Map(accounts.map(row => [row.name, row]));
  const linked = new Set(), groups = new Map();
  function entry(cluster, name) {
    if (!groups.has(cluster)) groups.set(cluster, new Map());
    const group = groups.get(cluster);
    if (!group.has(name)) group.set(name, { name, record: records.get(name), members: [], children: [] });
    return group.get(name);
  }
  for (const link of links) {
    if (!link.account) continue;
    const item = entry(link.cluster || "", link.account);
    linked.add(link.account);
    if (link.user) item.members.push(link);
    else if (link.parent_account) item.parent = link.parent_account;
  }
  for (const row of accounts) if (!linked.has(row.name)) entry("", row.name);
  return [...groups].map(([cluster, group]) => {
    const roots = [];
    for (const item of group.values()) {
      let ancestor = group.get(item.parent);
      const seen = new Set([item.name]);
      while (ancestor && !seen.has(ancestor.name)) {
        seen.add(ancestor.name);
        ancestor = group.get(ancestor.parent);
      }
      if (!ancestor && group.has(item.parent)) group.get(item.parent).children.push(item);
      else roots.push(item);
    }
    return { cluster, roots };
  });
}
function renderAccountTree(body, query) {
  const matches = text => String(text || "").toLowerCase().includes(query);
  const view=mainView(), org=view.filters.get("organization");
  function append(name, depth, key, expandable, columns, actions) {
    const row = el("tr"), cell = el("td");
    cell.style.paddingInlineStart = (12 + depth * 16) + "px";
    if (expandable) {
      const open = Boolean(query) || !foldedAccounts.has(key);
      const toggle = actionButton(name, () => {
        if (open) foldedAccounts.add(key); else foldedAccounts.delete(key);
        render();
      });
      toggle.disabled = Boolean(query);
      toggle.className = "tree-toggle";
      toggle.setAttribute("aria-expanded", String(open));
      cell.append(toggle);
    } else cell.textContent = name;
    row.append(cell);
    columns.forEach(value => row.append(el("td",value || "—")));
    const actionsCell = el("td");
    if (actions) actions(actionsCell);
    row.append(actionsCell);
    body.append(row);
    return !expandable || query || !foldedAccounts.has(key);
  }
  function matchItem(item) {
    return [item.name, item.record?.organization, item.record?.description].some(matches)
      || item.members.some(m => matches(m.user) || matches(m.partition));
  }
  function visible(item, all) { return ((!org || item.record?.organization===org) && (all || matchItem(item))) || item.children.some(child=>visible(child,all)); }
  const siblings = items => sortList([...items],view,(item,k)=>k==="name"?item.name:item.record?.[k]);
  function branch(item, cluster, depth, all) {
    if (!visible(item,all)) return;
    const expanded = append(item.name, depth, JSON.stringify([cluster, item.name]),
      item.children.length || item.members.length,
      [item.record?.organization, item.record?.description],
      item.record && (td => rowActions(item.record, td)));
    if (!expanded) return;
    const subtree = all || matches(item.name);
    for (const child of siblings(item.children)) branch(child, cluster, depth + 1, subtree);
    for (const m of item.members) if ((!org || org===item.record?.organization) && (subtree || matches(m.user) || matches(m.partition)))
      append(m.user, depth + 1, "", false, [t("Member"), m.partition], null);
  }
  for (const {cluster, roots} of accountGroups) {
    const all = !query || matches(cluster);
    if (!roots.some(item=>visible(item,all))) continue;
    if (append(cluster || t("No cluster association"), 0, JSON.stringify([cluster]), true, ["", ""], null)) {
      for (const item of siblings(roots)) branch(item, cluster, 1, all);
    }
  }
}
function render() {
  pageControls();
  const query = $("#search").value.toLowerCase().trim();
  const view=mainView(), fields=mainFields();
  const rows = data.filter(r => (!associationFilter || r.account === associationFilter) &&
    matchesFilters(view,r,mainValue) && cells(r).join(" ").toLowerCase().includes(query));
  sortList(rows,view,mainValue);
  const header=el("tr");
  listHeader(header,fields,view,render);
  $("#summaryTable thead").replaceChildren(header);
  const stats = [
    [
      {
        accounts: t("Total accounts"),
        users: t("Total users"),
        jobs: t("Total jobs"),
        nodes: t("Total nodes"),
        partitions: t("Total partitions"),
        associations: t("Total associations"),
      }[current],
      data.length,
    ],
  ];
  if (current === "jobs")
    for (const [key, title] of [
      ["RUNNING", t("Running")],
      ["PENDING", t("Pending")],
    ])
      stats.push([
        title,
        data.filter((r) => state(r.job_state).includes(key)).length,
      ]);
  if (current === "associations")
    stats.push(
      [t("Account"), new Set(data.map((r) => r.account)).size],
      [t("User"), new Set(data.map((r) => r.user).filter(Boolean)).size],
    );
  $("#metrics").replaceChildren(
    ...stats.map(([label, n]) => {
      const box = el("div", null, "metric");
      box.append(el("span", label));
      box.append(el("strong", n));
      return box;
    }),
  );
  $("#count").textContent = rows.length + t(" records");
  const body = $("#summaryTable tbody");
  body.replaceChildren();
  if (current === "accounts" && accountGroups) {
    renderAccountTree(body, query);
    $("#count").textContent = body.rows.length + t(" records");
  } else for (const row of rows) {
    const tr = el("tr");
    const baseCells = cells(row);
    fields.forEach(([key], i) => {
      const value = i < baseCells.length ? baseCells[i] : jobText(row,key);
      const td = el("td");
      if (
        (current === "jobs" && i === 5) ||
        (["nodes", "partitions"].includes(current) && i === 1)
      ) {
        const badge = el("span", value, "state");
        badge.dataset.state = String(value).split(",")[0];
        td.append(badge);
      } else td.textContent = value ?? "—";
      tr.append(td);
    });
    const actions = el("td");
    rowActions(row, actions);
    tr.append(actions);
    body.append(tr);
  }
  if (!body.rows.length) {
    const tr = el("tr"),
      td = el("td", t("No matching records"));
    td.colSpan = header.cells.length;
    tr.append(td);
    body.append(tr);
  }
  fitColumns(body.closest("table"), fields, view, $("#queueColumns"));
}
let submitAction;
function confirmAction(title, detail, limit, execute, drain = false) {
  const reason = $("#drainReason");
  $("#drainLabel").hidden = reason.hidden = !drain;
  reason.required = drain;
  reason.value = "";
  reason.setCustomValidity("");
  $("#actionTitle").textContent = title;
  $("#detail").textContent = detail;
  $("#limitLabel").hidden = $("#limit").hidden = limit === undefined;
  $("#limit").required = limit !== undefined;
  $("#limit").value = Number.isInteger(limit) ? limit : "";
  submitAction = execute;
  $("#action").showModal();
}
$("#close").onclick = () => $("#action").close();
$("#drainReason").oninput = (event) => event.target.setCustomValidity("");
$("#actionForm").onsubmit = async (e) => {
  e.preventDefault();
  const reason = $("#drainReason");
  if (reason.required && !reason.value.trim()) {
    reason.setCustomValidity(t("Enter a drain reason."));
    reason.reportValidity();
    return;
  }
  const execute = submitAction;
  $("#action").close();
  await execute(Number($("#limit").value));
};
function quickAction(r) {
  const cancel = current === "jobs",
    page = current;
  const op = cancel
    ? findOp("DELETE", "job/{job_id}", "slurm")
    : findOp("POST", "associations/", "slurmdb");
  if (!op) {
    message(t("This operation is unavailable on the server."));
    return;
  }
  confirmAction(
    cancel ? t("Cancel job") : t("Edit MaxJobs"),
    cancel
      ? t("Job ") + r.job_id + " · " + r.name
      : [
          r.cluster,
          r.account,
          r.user || t("Account level"),
          r.partition || t("All partitions"),
        ].join(" / "),
    cancel ? undefined : maxJobs(r),
    async (n) => {
      try {
        if (cancel)
          await call(op.path.replace("{job_id}", String(r.job_id)), op.method);
        else
          await call(op.path, op.method, {
            associations: [
              {
                id: r.id,
                cluster: r.cluster,
                account: r.account,
                user: r.user,
                partition: r.partition,
                max: {
                  jobs: {
                    active:
                      limitSchema(op).type === "integer"
                        ? n
                        : { set: true, number: n },
                  },
                },
              },
            ],
          });
        if (current === page) {
          await navigate(page);
          if (!$("#message").textContent && !cancel) {
            const fresh = data.find((item) => item.id === r.id);
            message(
              fresh && maxJobs(fresh) === n
                ? t("Verified MaxJobs = ") + n
                : t("Request accepted. The new limit has not yet been verified."),
            );
          } else if (!$("#message").textContent)
            message(t("Cancellation accepted. List refreshed."));
        }
      } catch (e) {
        message(e.message, "error");
      }
    },
  );
}
const resolve = (schema) => resolveSchema(schema, spec);
let readBody;
function setBody(o, value) {
  const schema = resolve(o.op.requestBody).content?.["application/json"]
    ?.schema;
  readBody = bodyEditor($("#bodyFields"), schema, resolve, t, value);
}
function setRecordEditor(op, row, node) {
  const schema = resolve(
    resolve(op.op.requestBody).content?.["application/json"]?.schema,
  );
  if (!schema.properties) {
    setBody(op);
    return;
  }
  const root = $("#bodyFields"),
    grid = el("div", null, "job-edit-fields");
  root.replaceChildren(grid);
  const fields = node ? {
    features: "Available features", features_act: "Active features", weight: "Node weight", reason: "State reason", comment: "Comment",
  } : {
    name: "Job name",
    partition: "Partitions",
    time_limit: "Time limit (minutes)",
    priority: "Priority",
    account: "Account",
    qos: "QoS",
    comment: "Comment",
  };
  const remaining = { ...schema.properties },
    changes = [];
  for (const [key, title] of Object.entries(fields)) {
    const property = resolve(remaining[key]);
    if (!remaining[key] || property.readOnly) continue;
    const timed = ["time_limit", "priority", "weight"].includes(key);
    const strings = ["features", "features_act"].includes(key) && property.type === "array" &&
      resolve(property.items).type === "string" && !resolve(property.items).enum;
    if (timed && !(property.type === "integer" || property.properties?.number))
      continue;
    if (!timed && !strings && property.type !== "string") continue;
    delete remaining[key];
    const label = el("label", t(title)),
      input = el(key === "comment" ? "textarea" : "input");
    input.dataset.jobField = key;
    let value = key === "features_act" ? row.active_features ?? row.features_act : row[key];
    const unlimited = timed && property.properties?.infinite ? el("input") : null;
    if (timed) {
      input.type = "number";
      input.min = "0";
      input.step = "1";
      if (value && typeof value === "object") {
        if (value.infinite) input.placeholder = t("Unlimited");
        value = value.set && !value.infinite ? value.number : "";
      }
    }
    if (strings) {
      value = Array.isArray(value) ? value.join(", ") : value;
      input.placeholder = t("Separate with commas");
    }
    const original = String(value ?? "");
    input.value = original;
    label.append(input);
    grid.append(label);
    const wasUnlimited = Boolean(unlimited && row[key]?.infinite);
    if (unlimited) {
      unlimited.type = "checkbox";
      unlimited.checked = input.disabled = wasUnlimited;
      unlimited.onchange = () => { input.disabled = unlimited.checked; };
      const option = el("label", null, "job-time-unlimited");
      option.append(unlimited, document.createTextNode(t("Unlimited")));
      const group = el("div", null, "number-with-limit");
      label.replaceWith(group);
      group.append(label, option);
    }
    changes.push((patch) => {
      if (unlimited?.checked) {
        if (!wasUnlimited) patch[key] = { infinite: true };
        return;
      }
      if (input.value === original && !wasUnlimited) return;
      if (!timed) {
        patch[key] = strings ? input.value.split(",").map(v => v.trim()).filter(Boolean) : input.value;
        return;
      }
      if (!input.value || !input.validity.valid)
        throw Error(t(title) + " · " + t("Enter a valid number"));
      patch[key] = property.properties?.number
        ? { set: true, number: input.valueAsNumber }
        : input.valueAsNumber;
    });
  }
  const more = el("details"),
    extra = el("div");
  more.append(el("summary", t("Advanced")), extra);
  if (Object.keys(remaining).length) root.append(more);
  let readExtra;
  more.ontoggle = () => {
    if (more.open && !readExtra)
      readExtra = bodyEditor(
        extra,
        { type: "object", properties: remaining },
        resolve,
        t,
        undefined,
        true,
      );
  };
  readBody = () => {
    const patch = readExtra ? readExtra() : {};
    changes.forEach((add) => add(patch));
    if (!Object.keys(patch).length) throw Error(t("No changes to save"));
    return patch;
  };
}
$("#dismissTask").onclick = () => $("#taskDialog").close();
$("#taskDialog").onclose = () => {
  if (!$("#taskDialog").open) {
    selected = null;
    $("#resultView").replaceChildren();
    if ($("#taskDialog").dataset.changed === "yes") {
      delete $("#taskDialog").dataset.changed;
      if (current) navigate(current);
    }
  }
};
function choose(o, record) {
  $("#taskScroll").scrollTop = 0;
  selected = o;
  $("#resultView").replaceChildren();
  $("#opName").textContent = $("#runOperation").textContent = t(
    describe(o).title,
  );
  taskFeedback("");
  if (!$("#taskDialog").open) $("#taskDialog").showModal();
  const params = $("#params");
  params.replaceChildren();
  const list = o.params.map((p) => resolve(p));
  for (const key of o.path.matchAll(/\{([^}]+)\}/g))
    if (!list.some((p) => p.in === "path" && p.name === key[1]))
      list.push({ name: key[1], in: "path", required: true });
  const advanced = el("details", null, "advanced");
  const extraParams = el("div", null, "schema-fields");
  advanced.append(el("summary", t("Advanced")), extraParams);
  for (const param of list) {
    const p = { ...param, schema: resolve(param.schema) };
    const label = el("label", fieldLabel(p.name) + (p.required ? " *" : ""));
    const input = el(
      p.schema?.enum || p.schema?.type === "boolean" ? "select" : "input",
    );
    if (input.tagName === "SELECT")
      for (const v of ["", ...(p.schema.enum || ["true", "false"])])
        input.add(new Option(v, v));
    else if (["number", "integer"].includes(p.schema?.type)) {
      input.type = "number";
      input.step = p.schema.type === "integer" ? "1" : "any";
    }
    input.dataset.key = p.name;
    input.dataset.location = p.in;
    input.required = Boolean(p.required);
    input.placeholder = p.description || p.schema?.type || "";
    label.append(input);
    const common =
      p.required ||
      p.in === "path" ||
      [
        "account",
        "user",
        "partition",
        "cluster",
        "name",
        "job_id",
        "start_time",
        "end_time",
        "users",
        "accounts",
      ].includes(p.name);
    (common || list.length <= 2 ? params : extraParams).append(label);
  }
  if (extraParams.childElementCount) params.append(advanced);
  $("#bodyBlock").hidden = !o.op.requestBody;
  if (o.op.requestBody) {
    const editPath = o.path.match(/^\/slurm\/v[\d.]+\/(job|node)\/\{(job_id|node_name)\}\/?$/);
    if (o.method === "POST" && editPath) {
      const node = editPath[1] === "node";
      const key = node ? "name" : "job_id";
      const target = params.querySelector('[data-key="' + editPath[2] + '"]');
      const load = (row) => setRecordEditor(o, row || {}, node);
      if (record) {
        target.value = String(record[key]);
        target.readOnly = true;
      } else {
        const list = el("datalist");
        list.id = "editRecordChoices";
        for (const row of data) list.append(new Option(row.name, String(row[key])));
        target.setAttribute("list", list.id);
        params.append(list);
        target.oninput = () => load(data.find(row => String(row[key]) === target.value));
      }
      load(record);
      $("#runOperation").textContent = t("Save changes");
    } else setBody(o);
  }
}
$("#request").onsubmit = (e) => {
  e.preventDefault();
  const o = selected;
  let path = o.path,
    body;
  const query = new URLSearchParams();
  try {
    for (const input of $$("#params [data-key]"))
      if (input.value) {
        if (input.dataset.location === "path") {
          if ([".", ".."].includes(input.value) || input.value.includes("/"))
            throw Error(t("Invalid path parameter"));
          path = path.replace(
            "{" + input.dataset.key + "}",
            encodeURIComponent(input.value),
          );
        } else query.append(input.dataset.key, input.value);
      }
    if (!$("#bodyBlock").hidden) {
      body = readBody();
      if (
        !o.op.requestBody?.required &&
        body &&
        typeof body === "object" &&
        !Object.keys(body).length
      )
        body = undefined;
    }
    if (o.op.requestBody?.required && body === undefined)
      throw Error(t("Enter a request body"));
  } catch (err) {
    taskFeedback(err.message, "error");
    return;
  }
  if (query.size) path += "?" + query;
  const execute = async () => {
    $("#request button.primary").disabled = true;
    message("");
    try {
      const result = await call(path, o.method, body);
      if (selected === o) {
        taskFeedback(t("Operation completed"), "success");
        showResult($("#resultView"), result);
        if (describe(o).confirm) $("#taskDialog").dataset.changed = "yes";
      }
    } catch (err) {
      if (selected === o) {
        taskFeedback(err.message, "error");
      }
    } finally {
      $("#request button.primary").disabled = false;
    }
  };
  if (!describe(o).confirm) execute();
  else
    confirmAction(
      t(describe(o).title),
      [
        $("#address").textContent,
        ...Array.from($("#params").querySelectorAll("[data-key]"))
          .filter((i) => i.value)
          .map((i) => i.dataset.key + " = " + i.value),
        ...summarize(body),
      ].join("\n"),
      undefined,
      execute,
    );
};
function summarize(value, prefix = "") {
  if (value === undefined) return [];
  if (value !== null && typeof value === "object")
    return Object.entries(value).flatMap(([k, v]) =>
      summarize(v, prefix ? prefix + "." + k : k),
    );
  return [prefix + " = " + String(value)];
}
const recordColumns = {
  reservations: ["name", "partition", "node_list", "start_time", "end_time"],
  licenses: ["LicenseName", "Total", "Used", "Free"],
  qos: ["name", "description", "priority"],
  clusters: ["name", "nodes", "rpc_version"],
  wckeys: ["name", "user", "cluster"],
  instances: ["node_name", "cluster", "instance_id", "instance_type"],
  TRES: ["name", "type", "count"],
  jobs: ["job_id", "name", "account", "partition"],
};
function showRecords(parent, key, rows, display) {
  const table=el("table"),head=el("tr"),body=el("tbody");
  const wrap=el("div",null,"overflow");
  const defaults=recordColumns[key];
  const extras = ["qos","state","user","cluster","description","flags","priority","start_time","end_time"]
    .filter(k => !defaults.includes(k) && rows.some(row => jobValue(row,k) != null));
  const fields=[...defaults,...extras].map(k=>[k,fieldLabel(k)]);
  const view=parent.closest("#resourceResult") ? listView(current+"/"+key,defaults) :
    {filters:new Map(),visible:new Set(defaults),search:"",sort:"",direction:1};
  const tools=el("div",null,"record-tools");
  const search=el("input"), filters=el("div",null,"record-filters");
  search.type="search"; search.placeholder=t("Search this list"); search.value=view.search;
  search.setAttribute("aria-label",t("Filter list"));
  const options = el("div", null, "column-options");
  options.setAttribute("role", "group");
  tools.append(search, filters, options);
  const filterKeys = ({
    jobs:["account","partition"], reservations:["partition"], licenses:["LicenseName"],
    qos:["name"], clusters:["name"], wckeys:["cluster","user"], instances:["cluster","instance_type"], TRES:["type"],
  })[key];
  const valueOf=(r,k)=>jobValue(r,k);
  listTools(filters,options,fields,filterKeys,rows,view,valueOf,paint,()=>{
    search.value=view.search="";
  });
  search.oninput=()=>{view.search=search.value;paint();};
  table.createTHead().append(head);
  table.append(body); wrap.append(table); parent.append(tools,wrap);
  function paint() {
    body.replaceChildren();
    listHeader(head,fields,view,paint);
    const keys=fields.map(([k])=>k);
    const query=view.search.toLowerCase().trim();
    const visible=rows.filter(r=>matchesFilters(view,r,valueOf) &&
      fields.some(([k])=>String(valueOf(r,k)??"").toLowerCase().includes(query)));
    if(!visible.length) {
      const empty=body.insertRow().insertCell(); empty.colSpan=keys.length+1;
      empty.textContent=t("No matching records");
    }
    for(const record of sortList(visible,view,valueOf)) {
      const tr = el("tr");
      for (const k of keys) {
        const v = record[k];
        const text = Array.isArray(v)
          ? v.join(", ")
          : typeof v === "object" && v !== null
            ? number(v)
            : v;
        tr.append(el("td", text ?? "—"));
      }
      const td = el("td"),
        detail = el("tr"),
        cell = el("td");
      cell.colSpan = keys.length + 1;
      detail.append(cell);
      detail.hidden = true;
      const toggle = actionButton("View", () => {
        detail.hidden = !detail.hidden;
        if (!detail.hidden && !cell.childElementCount)
          display(cell, t("Record details"), record, 0);
      });
      const detailId = key === "jobs" && ["jobs", "history"].includes(current) ? record.job_id
        : key === "clusters" && current === "clusters" ? record.name : null;
      const detailOp = detailId != null ? pageOperations(current).find(isPageDetail) : null;
      td.append(detailOp ? recordDetailButton(detailOp, detailId) : toggle);
      if (parent.closest("#resourceResult")) {
        for (const op of pageOperations(current)) {
          const param = op.path.match(/\{([^}]+)\}/)?.[1];
          if (!param || (detailOp && isPageDetail(op))) continue;
          const value =
            param === "job_id"
              ? record.job_id
              : param === "id"
                ? record.id
                : record.name;
          if (value == null) continue;
          td.append(
            actionButton(describe(op).title, () => {
              choose(op);
              const input = [...$("#params").querySelectorAll("[data-key]")].find(
                (i) => i.dataset.key === param,
              );
              if (input) input.value = value;
            }),
          );
        }
      }
      tr.append(td);
      body.append(tr, detail);
    }
    fitColumns(table, fields, view, options);
  }
  paint();
}
function fieldLabel(key) {
  const names = {
    name: "Name",
    description: "Description",
    user: "User",
    account: "Account",
    cluster: "Cluster",
    job_id: "Job ID",
    partition: "Partitions",
    node_list: "Node",
    priority: "Priority",
    count: "Count",
    type: "Type",
    LicenseName: "Licenses",
    Used: "Used",
    Free: "Free",
    Total: "Total",
    script: "Job script",
    organization: "Organization",
    time_limit: "Time limit",
    node_name: "Node",
    start_time: "Start time",
    end_time: "End time",
  };
  return names[key] ? t(names[key]) : key;
}
function showResult(target, result, recordDetails = false) {
  target.replaceChildren();
  function display(parent, key, value, depth) {
    if (recordDetails && depth === 0 && ["jobs", "nodes", "clusters"].includes(key) && Array.isArray(value)) {
      if (!value.length) parent.append(el("p", t("No records returned")));
      for (const item of value) {
        const label = key === "jobs" ? t("Job ID") + " " + item.job_id : t(key === "clusters" ? "Cluster" : "Node") + " " + item.name;
        display(parent, label, item, 0);
      }
      return;
    }
    if (
      depth === 0 &&
      recordColumns[key] &&
      Array.isArray(value) &&
      value.every((r) => r && typeof r === "object")
    ) {
      showRecords(parent, key, value, display);
      return;
    }
    if (value === null || typeof value !== "object") {
      const row = el("div", null, "detail-field");
      row.append(el("strong", key), el("span", value ?? "—"));
      parent.append(row);
      return;
    }
    const box = el("details"),
      entries = Object.entries(value);
    box.append(
      el("summary", key + (Array.isArray(value) ? " · " + entries.length : "")),
    );
    parent.append(box);
    let loaded = false;
    function expand() {
      if (loaded) return;
      loaded = true;
      if (!entries.length) {
        box.append(el("p", t("No records returned")));
        return;
      }
      for (const [k, v] of entries) {
        const title = Array.isArray(value)
          ? String(v?.name || v?.job_id || v?.account || Number(k) + 1)
          : k;
        display(box, title, v, depth + 1);
      }
    }
    box.ontoggle = () => {
      if (box.open) expand();
    };
    if (depth === 0) {
      expand();
      box.open = true;
    }
  }
  for (const [k, v] of Object.entries(result || {}))
    if (
      !["meta", "errors", "warnings"].includes(k) ||
      (k !== "meta" && v?.length)
    )
      display(target, k, v, 0);
  if (!target.childElementCount) target.append(el("p", t("Operation completed")));
}
const suggestionSources = {
  partition: ["partitions", "slurm"],
  account: ["accounts", "slurmdb"],
  user: ["users", "slurmdb"],
  node: ["nodes", "slurm"],
  cluster: ["clusters", "slurmdb"],
  qos: ["qos", "slurmdb"],
  job_id: ["jobs", "slurm"],
};
const suggestionCache = new WeakMap();
let nextList = 0;

async function suggest(input, list, key) {
  const target = connection;
  const values = new Set();
  const add = (v) => {
    if (Array.isArray(v)) v.forEach(add);
    else if (typeof v === "number" || (typeof v === "string" && v && v !== "—"))
      values.add(String(v));
  };
  const show = () => list.replaceChildren(...Array.from(values).sort().map(v => new Option(v, v)));
  if (input.id === "search") {
    for (const row of data) cells(row).forEach(add);
    show();
    return;
  }
  if (!target) return;
  const [resource, group] = suggestionSources[key];
  const name = key === "job_id" ? key : "name";
  for (const row of data) {
    add(row[key]);
    if (current === resource) add(row[name]);
    if (key === "user") add(row.user_name);
  }
  show();
  if (current === resource) return;
  const op = findOp("GET", resource + "/", group);
  if (!op) return;
  if (!suggestionCache.has(target)) suggestionCache.set(target, new Map());
  const cache = suggestionCache.get(target);
  let entry = cache.get(op.path);
  if (!entry || Date.now() >= entry.expires) {
    entry = {
      expires: Date.now() + 60000,
      values: call(op.path, "GET", undefined, target).then(result =>
        (result[resource] || []).map(row => row[name])),
    };
    cache.set(op.path, entry);
  }
  try {
    const names = await entry.values;
    if (connection === target && input.isConnected) {
      names.forEach(add);
      show();
    }
  } catch {
    if (cache.get(op.path) === entry) cache.delete(op.path);
  }
}

function enhanceInput(input) {
  if (input.closest(".clear-field") || input.readOnly ||
      !(input.tagName === "TEXTAREA" || ["text", "password", "url", "search", "number"].includes(input.type))) return;
  const wrap = el("span", null, "clear-field");
  input.before(wrap);
  wrap.append(input);
  if (!input.placeholder) input.placeholder = " ";
  const button = el("button", "×", "clear-input");
  button.type = "button";
  button.dataset.ariaLabel = "Clear input";
  button.setAttribute("aria-label", t("Clear input"));
  button.onclick = (event) => {
    event.preventDefault();
    input.value = "";
    input.focus();
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  wrap.append(button);
  const field = input.dataset.jobField || input.dataset.key || input.closest("fieldset")?.dataset.field || "";
  const key = field.replace(/_name$/, "");
  if (!input.hasAttribute("list") && input.tagName === "INPUT" &&
      (input.id === "search" || Object.hasOwn(suggestionSources, key))) {
    const list = el("datalist");
    list.id = "choices-" + ++nextList;
    wrap.append(list);
    input.setAttribute("list", list.id);
    input.addEventListener("focus", () => suggest(input, list, key));
  }
}

document.querySelectorAll("input, textarea").forEach(enhanceInput);
const editorObserver = new MutationObserver(records => {
  for (const record of records)
    for (const node of record.addedNodes) {
      if (!(node instanceof Element) || !node.isConnected) continue;
      if (node.matches("input, textarea")) enhanceInput(node);
      else node.querySelectorAll("input, textarea").forEach(enhanceInput);
    }
});
editorObserver.observe($("#request"), { childList: true, subtree: true });

applyPreferences();
disconnect();
const settings = await client.settings();
if (settings) {
  forwarding = settings.forwarding === true;
  const preset = settings.endpoint || "";
  addEndpointChoice(preset);
  if (!$("#endpoint").value) $("#endpoint").value = preset;
}

try {
  const address = localStorage.getItem(addressKey);
  if (address) {
    addEndpointChoice(address);
    $("#endpoint").value = address;
    $("#rememberAddress").checked = true;
  }
  $("#rememberToken").checked = Boolean(savedCredential());
  fillMatchingToken();
} catch {
  /* A connection can still be made with storage disabled. */
}

if (link.has("endpoint")) {
  try {
    $("#endpoint").value = normalize(link.get("endpoint"));
    fillMatchingToken();
  } catch {
    $("#endpoint").value = "";
    $("#token").value = "";
    message(t("Invalid endpoint in link"));
  }
}

try {
  await restoreSession();
} finally {
  delete document.body.dataset.starting;
}
