import { reviewChanges, reviewRequest } from "./components/confirmation.js";
import { el } from "./components/elements.js";
import { listPrefix } from "./components/field-controls.js";
import { bindTokenInput } from "./components/token-input.js";
import { removeEndpoint, takeConnectionLink } from "./components/connection-link.js";
import { nodeAllocation, renderRecord, stateBadge } from "./components/record-details.js";
import { associationQos } from "./components/association-qos.js";
import {
  accountLevel, allPartitions, clearTableFilters, createGresVisibility, createTableView, filterLabel, onlyMyJobs, saveTableView,
  setOnlyMyJobs, setTableFilter, tableScope,
} from "./components/table-preferences.js";
import {
  discoverFields, fieldText, fieldValue, filterText, filterValues, isSlurmNumber, matchesFilters,
  scalar, unspecified, queueFormats,
} from "./components/table-fields.js";
import { qosEditor } from "./components/qos.js";
import { partitionEditor } from "./components/partition.js";
import { resourcePath, validateRequest } from "./slurm/validation.js";
import { reasonHint, requestHint, warningMessages } from "./slurm/diagnostics.js";
import { renderHome } from "./components/home.js";
import { autoRefreshDelay, bindRefresh, sameData } from "./components/refresh.js";
import { historyAttempts, historyControls, historyRefreshDelay, showHistoryProgress } from "./components/job-history.js";
import { attemptKey, filterHistory, historyQuery } from "./slurm/history.js";
import { renderProfileList } from "./components/profile-list.js";
import { bodyEditor, formLabel } from "./components/form.js";
import { setupSidebar, revealCurrentNav } from "./components/sidebar.js";
import { bindLayoutSize } from "./components/layout-size.js";
import { identify, migrateProfile, profiles, readRoute, routeHash, sameProfile, saveProfile } from "./components/connections.js";
import { apiField, deepTranslation, language, setDeepTranslation, setLanguage, t } from "./i18n/index.js";
import { inspectAccess, visibleOperation } from "./slurm/access.js";
import { createSlurmClient, isPermissionDenied, normalize } from "./slurm/client.js";
import { createListReader, jobCounts } from "./slurm/lists.js";
import { catalog, isAccountFlag, queryString, resolveSchema } from "./slurm/openapi.js";
import { describe, pages } from "./slurm/resources.js";

const client = createSlurmClient(location.href);
const lists = createListReader(client.read);
const operationsByPage = new Map();
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const tokenInput = bindTokenInput($("#token"));
let pendingLink = takeConnectionLink();
let settingsReady = false;
let linkedPage = null;
function pageOperations(page) {
  if (operationsByPage.has(page)) return operationsByPage.get(page);
  const unique = new Map();
  for (const op of operations) {
    if (describe(op).page !== page) continue;
    const key =
      op.method + op.path.replace(op.version, "").replace(/\{[^}]+\}/g, "{}");
    if (!unique.has(key)) unique.set(key, op);
  }
  const result = [...unique.values()];
  operationsByPage.set(page, result);
  return result;
}
let forwarding = false,
  connection,
  current,
  spec,
  operations = [],
  selected,
  reservationNames,
  qosNames,
  partitionCluster,
  loadedHistory,
  syncHistoryOwner,
  resourceContent,
  data = [];
function feedback(node, value, tone = "info") {
  if (node.textContent !== value) node.textContent = value;
  if (node.dataset.tone !== tone) node.dataset.tone = tone;
}
const message = (value, tone) => feedback($("#message"), value, tone);

function clearLoginError() {
  const note = $("#loginFeedback");
  feedback(note, "");
  for (const field of $$("#login [aria-invalid]")) {
    field.removeAttribute("aria-invalid");
    if (field.id === "token") field.setAttribute("aria-describedby", "rememberHint");
    else field.removeAttribute("aria-describedby");
  }
}
function showLoginError(field, value) {
  const note = $("#loginFeedback");
  (field.closest(".credential-input") || field.closest(".clear-field") || field).after(note);
  field.setAttribute("aria-invalid", "true");
  field.setAttribute("aria-describedby", note.id);
  feedback(note, value, "error");
  field.focus({ preventScroll: true });
  note.scrollIntoView({ block: "nearest" });
}
function taskFeedback(value, tone) {
  const note = $("#taskMessage");
  feedback(note, value, tone);
  note.scrollTop = 0;
  $("#taskFeedback").hidden = !value;
  $("#expandError").setAttribute("aria-expanded", "false");
  $("#expandError").hidden = tone !== "error" || note.scrollHeight <= note.clientHeight;
}
function revealInput(input) {
  const picker = input.closest(".field-picker");
  if (picker && input.closest("[hidden]")) {
    const search = picker.querySelector("input[type=search]");
    if (search) {
      search.value = "";
      search.dispatchEvent(new Event("input"));
    }
  }
  for (let node = input.closest("details"); node; node = node.parentElement.closest("details"))
    node.open = true;
}
function showTaskError(error) {
  let hint = requestHint(error);
  if (partitionForm && hint?.field === "qos")
    hint = {field: "qos", message: t("Check the QoS names in the partition settings.")};
  taskFeedback(hint ? hint.message + "\n" + error.message : error.message, "error");
  const key = error.field || hint?.field;
  if (!key && !error.control) return;
  const matches = $$("#bodyFields [data-field], #bodyFields [data-job-field], #params [data-key]")
    .filter(node => (node.dataset.field || node.dataset.jobField || node.dataset.key) === key && !node.closest("fieldset:disabled"));
  const nested = partitionForm && key && $$(".partition-setting[data-change]").find(node =>
    node.dataset.field.startsWith(key + "."));
  const field = matches[error.component ?? 0] || matches[0] || nested;
  const input = error.control || (field?.matches("input, select, textarea") ? field : field?.querySelector("input:enabled, textarea:enabled, select:enabled"));
  if (!input) return;
  revealInput(input);
  input.setAttribute("aria-invalid", "true");
  input.setAttribute("aria-errormessage", "taskMessage");
  input.focus({preventScroll:true});
  input.scrollIntoView({block:"center"});
}
function clearTaskError() {
  for (const input of $$('#request [aria-errormessage="taskMessage"]')) {
    input.removeAttribute("aria-invalid");
    input.removeAttribute("aria-errormessage");
  }
}
$("#request").addEventListener("input", clearTaskError);
$("#expandError").onclick = event => {
  const button = event.currentTarget;
  button.setAttribute("aria-expanded", String(button.getAttribute("aria-expanded") !== "true"));
};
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
function savePreference(key, value) {
  try {
    localStorage.setItem("slurm-panel." + key, value);
  } catch {
    // Keep the preference in this session.
  }
}
setLanguage(preference("language", "en"));
const showLayoutSize = bindLayoutSize(
  $(".layout-setting"), document.documentElement.dataset.layoutSize,
  size => {
    document.documentElement.dataset.layoutSize = size;
    savePreference("layoutSize", size);
    scheduleColumnLayout();
  },
);
function applyPreferences() {
  document.documentElement.lang = language;
  $("#language").value = language;
  document.title = "Slurm Panel · " + t("Cluster management");
  for (const node of $$("[data-text]")) node.textContent = t(node.dataset.text);
  showLayoutSize();
  for (const attr of ["aria-label", "placeholder", "title"])
    for (const node of $$("[data-" + attr + "]"))
      node.setAttribute(attr, t(node.getAttribute("data-" + attr)));
  $("#status").textContent = t(connection ? "Connected" : "Offline");
  renderIdentity();
  renderEndpoints();
  if (!$("#profilesPage").hidden) drawProfiles();
  if (current && $("#preferences").hidden) {
    $("#title").textContent = t(pages[current][0]);
    pageControls();
    if (current === "home") showHome();
    if (columns[current]) {
      drawMainTools();
      render();
    }
    if (selected)
      $("#opName").textContent = $("#runOperation").textContent = t(
        describe(selected).title,
      );
  }
  const route = readRoute(location.hash, pages);
  if (!$("#detailPage").hidden && route?.id) updateDetailTitle(route.id);
  $("#copy-command").textContent = t("Copy command");
  updateMode();
}
$("#theme").value = document.documentElement.dataset.theme || "system";
setDeepTranslation(preference("deepTranslation", "false") === "true");
$("#deepTranslation").checked = deepTranslation;
for (const key of ["theme", "language", "deepTranslation"]) {
  $("#" + key).onchange = (event) => {
    const value = event.target.type === "checkbox" ? event.target.checked : event.target.value;
    savePreference(key, value);
    if (key === "language") {
      setLanguage(value);
      applyPreferences();
    } else if (key === "deepTranslation") setDeepTranslation(value);
  };
}
const link = new URLSearchParams(location.search);
const requestedPage = Object.hasOwn(pages, link.get("page"))
  ? link.get("page")
  : null;
if (link.get("embed") === "1") document.body.classList.add("embedded");
$("#connectVersion").value = link.get("version") || "";
let autofilledFor = "";
let preset = "";

function addEndpointChoice(endpoint) {
  const choices = $("#endpointChoices");
  if (endpoint && !Array.from(choices.options).some(option => option.value === endpoint))
    choices.append(new Option(endpoint, endpoint));
}

function identityLabel(access) {
  return [access.username, t(access.role)].filter(Boolean).join(" · ");
}
function renderIdentity() {
  const label = connection && identityLabel(connection.access);
  const username = connection?.access.username || "";
  $("#connectionInitial").textContent = Array.from(username)[0]?.toUpperCase() || "";
  $("#connectionUser").textContent = username;
  $("#connectionTip").textContent = [
    t("Connections"),
    connection ? label || t("Connected") : t("Offline"),
    connection && profileLabel(connection),
  ].filter(Boolean).join("\n");
  $("#address").textContent = connection
    ? [label, connection.endpoint].filter(Boolean).join(" · ") : t("No cluster connected");
}
function profileLabel(profile) {
  return [profile.name, profile.token && profile.username, profile.endpoint, profile.key.slice(0, 8)].filter(Boolean).join(" · ");
}
let editingKey = "";
function renderEndpoints() {
  const saved = profiles();
  $("#endpointChoices").replaceChildren();
  addEndpointChoice(preset);
  for (const profile of saved) if (profile.rememberAddress) addEndpointChoice(profile.endpoint);
}
function loadProfile(profile) {
  linkedPage = null;
  editingKey = profile?.key || "";
  renderEndpoints();
  $("#profileName").value = profile?.name || "";
  $("#endpoint").value = profile?.endpoint ?? preset;
  tokenInput.set(profile?.token || "");
  autofilledFor = profile?.token ? profile.endpoint : "";
  $("#connectVersion").value = profile?.version || "";
  $("#rememberAddress").checked = Boolean(profile?.rememberAddress);
  $("#rememberToken").checked = Boolean(profile?.token);
  resetProbe();
}
$("#endpoint").oninput = () => {
  if (autofilledFor) tokenInput.set("");
  autofilledFor = "";
  editingKey = "";
};
$("#token").oninput = () => {
  autofilledFor = "";
  if (editingKey && profiles().some(item => item.key === editingKey && item.token)) editingKey = "";
};
window.addEventListener("storage", event => {
  if (!event.key || event.key.startsWith("slurm-panel.profile.")) {
    renderEndpoints();
    if (!$("#profilesPage").hidden) openProfiles(false);
  }
});
for (const selector of ["#rememberAddress", "#rememberToken"]) {
  $(selector).onchange = event => {
    if (event.target.checked) return;
    const saved = profiles().find(item => item.key === editingKey);
    if (!saved) return;
    if (selector === "#rememberAddress") saved.rememberAddress = false;
    else saved.token = saved.username = saved.role = "";
    try {
      saveProfile(saved);
      renderEndpoints();
    } catch {
      event.target.checked = true;
      message(t("The browser could not clear the saved data."), "error");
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
        name: connection.name,
        cluster: connection.cluster,
        key: connection.key,
        page: current,
        entry: location.pathname + location.search,
      }),
    );
    return true;
  } catch {
    return false;
  }
}
function markLastLogin(key) {
  try {
    localStorage.setItem("slurm-panel.lastLogin", key);
  } catch {
    /* Automatic login requires persistent profile storage. */
  }
}
async function restoreSession(route, autoLogin = false) {
  let saved;
  try {
    if (performance.getEntriesByType("navigation")[0]?.type === "reload")
      saved = JSON.parse(sessionStorage.getItem(sessionKey));
    if (saved && (saved.entry !== location.pathname + location.search ||
        !Object.hasOwn(pages, saved.page) || normalize(saved.endpoint) !== saved.endpoint ||
        typeof saved.token !== "string" || !saved.token)) saved = null;
  } catch {
    saved = null;
  }
  if (location.hash.startsWith("#/") && !["#/home", "#/profiles", "#/settings"].includes(location.hash) && !route) {
    clearSession();
    loadProfile(null);
    message(t("Invalid connection link."), "error");
    return;
  }
  const lastLogin = preference("lastLogin", "");
  if (route && !sameProfile(saved, route)) {
    saved = profiles().find(item => sameProfile(item, route));
    if (lastLogin === "signed-out") {
      clearSession();
      loadProfile(saved);
      return;
    }
  } else if (autoLogin && !saved && !route && lastLogin !== "signed-out") {
    const accounts = profiles();
    saved = accounts.find(item => item.key === lastLogin) || (accounts.length === 1 ? accounts[0] : null);
  }
  if (!saved?.token) {
    clearSession();
    if (route) {
      loadProfile(saved);
      if (!saved) message(t("This connection is not saved on this device."), "error");
    }
    return;
  }
  $("#startup").textContent = t("Restoring connection…");
  loadActiveProfile(saved);
  await checkConnection(true, route?.page || saved.page || "home", saved);
}
function rememberConnection(target) {
  const rememberAddress = $("#rememberAddress").checked;
  const token = $("#rememberToken").checked ? target.token : "";
  if (!rememberAddress && !token) return "";
  try {
    const {cluster, key, name, endpoint, version} = target;
    const address = profiles().find(item => !item.token && item.endpoint === endpoint &&
      (item.key === editingKey || (!token && item.name === name)));
    saveProfile({cluster, key, name, endpoint, version, rememberAddress, token,
      username: token ? target.access.username : "", role: token ? target.access.role : ""});
    if (address && address.key !== key) saveProfile({...address, rememberAddress: false});
    renderEndpoints();
    return "";
  } catch {
    return t("Connected, but the browser could not save these settings.");
  }
}

function read(path, target = connection) {
  return client.read(target, path);
}
async function call(path, method, body, target = connection) {
  const result = await client.request(target, path, method, body);
  // This also covers GET actions that change scheduler state.
  lists.clear(target);
  suggestionCache.delete(target);
  return result;
}

function disconnect() {
  refresh.reset();
  bindJobOwner();
  syncHistoryOwner = loadedHistory = undefined;
  resetProbe();
  $("#action").close();
  connection = null;
  spec = null;
  operations = [];
  operationsByPage.clear();
  data = [];
  clockCells.length = 0;
  resourceContent = undefined;
  current = null;
  selected = null;
  renderIdentity();
  $("#connection").classList.add("active");
  $("#connection").setAttribute("aria-current", "page");
  $("#login").hidden = false;
  $("#editorHeading").hidden = true;
  $("#status").textContent = t("Offline");
  $("#status").className = "";
  if (!$("#detailPage").hidden) leaveDetailPage();
  $("#connect").hidden = false;
  $("#panel").hidden = true;
  $("#home").replaceChildren();
  $("#home").hidden = true;
  delete $("#taskDialog").dataset.changed;
  $("#taskDialog").close();
  $("#resourceResult").replaceChildren();
  tokenInput.set("");

  $("#summaryTable tbody").replaceChildren();
  $$("nav button").forEach((b) => {
    b.disabled = b.dataset.page !== "home";
    b.hidden = false;
    b.removeAttribute("aria-current");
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
      (identityLabel(lastProbe.access) ? identityLabel(lastProbe.access) + " · " : "") +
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
function tokenClaims(token) {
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
    return { exp: claims.exp, nbf: claims.nbf, username: typeof claims.sun === "string" ? claims.sun : "" };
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
function showVersions(versions) {
  $("#versions").replaceChildren(...["auto", ...versions].map(v => new Option(v, v)));
}
async function probeConnection(endpoint, token, manual, username) {
  const target = await client.connect(endpoint, token, forwarding);
  const [doc, protectedSchema] = await Promise.all([
    read("/openapi/v3", target),
    requiresToken("/openapi/v3", target),
  ]);
  let ops = catalog(doc);
  const versions = [...new Set(ops.map((o) => o.version))];
  if (!versions.length) throw Error(t("No supported Slurm OpenAPI operations found."));
  if (manual && manual !== "auto") {
    const wanted = manual.startsWith("v") ? manual : "v" + manual;
    if (!versions.includes(wanted)) {
      const error = Error(
        wanted + " · " + t("Available versions") + ": " + versions.join(", "),
      );
      error.versions = versions;
      throw error;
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
  let verified = protectedSchema;
  if (!ordered.length && !verified)
    throw Error(t("No read-only operation available for validation"));
  let accepted = !ordered.length && verified;
  const tried = new Set();
  for (const probe of ordered) {
    if (tried.has(probe.path.replace(probe.version, ""))) continue;
    tried.add(probe.path.replace(probe.version, ""));
    try {
      await read(probe.path, target);
      accepted = true;
      if (verified || (await requiresToken(probe.path, target))) {
        verified = true;
        break;
      }
    } catch (e) {
      if (!isPermissionDenied(e)) throw e;
    }
  }
  if (!accepted) throw Error(t("Insufficient permission") + " (HTTP 403)");
  if (!verified) throw Error(t("The endpoints allow anonymous reads; token validity could not be verified."));
  target.access = await inspectAccess(ops, username, path => read(path, target));
  return { target, doc, ops, versions };
}
async function checkConnection(login, resumePage = null, restored = null) {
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
    const token = tokenInput.get().trim()
      .replace(/^SLURM_JWT=/, "")
      .trim();
    const { exp, nbf, username } = tokenClaims(token),
      now = Date.now() / 1000;
    if (exp !== undefined && exp <= now) throw Error(t("Token expired. Generate a new token and paste it here."));
    if (nbf !== undefined && nbf > now) throw Error(t("Token is not yet valid"));
    errorField = $("#endpoint");
    const manual = $("#connectVersion").value.trim();
    const { target, doc, ops, versions } = await probeConnection(endpoint, token, manual, username);
    if (id !== checkId) return;
    showVersions(versions);
    lastProbe = { versions, exp, access: target.access };
    updateMode();
    message("");
    if (!login) return;
    const identity = restored?.key ? restored : identify(endpoint, token, connection);
    target.cluster = identity.cluster;
    target.key = identity.key;
    target.tableScope = await tableScope(target);
    if (id !== checkId) return;
    target.gresVisibility = createGresVisibility(target.tableScope);
    target.name = $("#profileName").value.trim() || identity.name || "";
    const previousPage = sameProfile(connection, target) ? current : null;
    target.version = manual;
    if (!previousPage) {
      foldedAccounts.clear();
      foldedSearchResults.clear();
      listViews.clear();
      current = null;
      $("#search").value = "";
      closeListTool();
    }
    connection = target;
    addEndpointChoice(endpoint);
    applyAccess(doc, ops, target.access);
    removeEndpoint(window);
    const storageMessage = restored ? "" : rememberConnection(target);
    if (!restored || !preference("lastLogin", "")) markLastLogin(target.key);
    autofilledFor = "";
    tokenInput.set("");
    $("#status").textContent = t("Connected");
    $("#status").className = "online";
    let route = readRoute(location.hash, pages);
    const page = availablePage(resumePage) || availablePage(linkedPage) || availablePage(previousPage) ||
        availablePage(requestedPage) ||
        Object.keys(pages).map(availablePage).find(Boolean);
    const legacy = history.state?.recordDetail || history.state?.jobDetail;
    if (!route && restored && legacy?.endpoint === endpoint && legacy.page === page && legacy.id) {
      const resource = {nodes: "node", clusters: "cluster"}[page] || "job";
      const hash = routeHash(target, page, {resource, id: legacy.id});
      history.replaceState({detailQuery: legacy.query || ""}, "", hash);
      route = readRoute(hash, pages);
    }
    const restoreDetail = sameProfile(route, target) && route.page === page && route.id;
    const fromList = !restored && location.hash === "#/profiles";
    const loadingPage = navigate(page, restoreDetail ? "restore" : fromList ? "push" : "replace");
    if (restoreDetail) restoreDetailPage(route);
    await loadingPage;
    if (connection !== target) return;
    if (!saveSession())
      message(t("Tab storage is unavailable. Reconnect after refreshing."));
    else if (storageMessage) message(storageMessage);
  } catch (e) {
    if (resumePage && id === checkId) {
      clearSession();
      tokenInput.set("");
      autofilledFor = "";
    }

    if (id === checkId) {
      delete document.body.dataset.starting;
      message("");
      if (e.versions) {
        showVersions(e.versions);
        errorField = $("#connectVersion");
        $("#advancedConnection").open = true;
      }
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
function closeSettings() {
  $("#preferences").hidden = true;
  $("#settingsButton").removeAttribute("aria-current");
}
function closeConnections() {
  linkedPage = null;
  $("#connect").hidden = true;
  $("#profilesPage").hidden = true;
  $("#profileGroups").replaceChildren();
  $("#connection").classList.remove("active");
  $("#connection").removeAttribute("aria-current");
  tokenInput.set("");
  autofilledFor = "";
  editingKey = "";
  resetProbe();
}
function applyAccess(doc, ops, access) {
  spec = doc;
  operationsByPage.clear();
  lists.clear(connection);
  connection.access = access;
  operations = ops.filter(op => visibleOperation(op, access));
  renderIdentity();
  for (const button of $$("nav button")) {
    const enabled = Boolean(availablePage(button.dataset.page));
    button.disabled = !enabled;
    button.hidden = !enabled;
  }
}
function drawProfiles() {
  renderProfileList($("#profileGroups"), connection, {
    icon: uiIcon,
    edit: editProfile,
    switchUser(profile) {
      if (profile === connection) {
        const page = availablePage(current) || Object.keys(pages).map(availablePage).find(Boolean);
        navigate(page, "replace");
        return;
      }
      editProfile(profile);
      if (profile.token) checkConnection(true);
    },
    async check(profile) {
      const { username, exp, nbf } = tokenClaims(profile.token);
      const now = Date.now() / 1000;
      if (exp <= now) throw Error(t("Token expired. Generate a new token and paste it here."));
      if (nbf > now) throw Error(t("Token is not yet valid"));
      const { target, doc, ops } = await probeConnection(profile.endpoint, profile.token, profile.version, username);
      if (profile === connection && !$("#profilesPage").hidden) {
        applyAccess(doc, ops, target.access);
        pageControls();
        if (columns[current]) render();
      }
      const saved = profiles().find(item => sameProfile(item, profile));
      if (saved?.token === profile.token && saved.version === profile.version)
        saveProfile({ ...saved, username, role: target.access.role });
      return target.access;
    },
    async forget(profile) {
      if (!confirm(t("Forget this saved connection?") + "\n" + profileLabel(profile))) return;
      try {
        const scope = await tableScope(profile);
        saveProfile({ ...profile, rememberAddress: false, token: "" });
        for (const key of Object.keys(localStorage)) if (key.startsWith(scope)) localStorage.removeItem(key);
        renderEndpoints();
        openProfiles(false);
      } catch {
        alert(t("The browser could not clear the saved data."));
      }
    },
  });
}
function openSidebarPage(hash, push) {
  $("#taskDialog").close();
  $("#action").close();
  if (location.hash !== hash) {
    if (push) history.pushState(null, "", hash);
    else history.replaceState(null, "", hash);
  }
  for (const item of $$("nav button.active")) {
    item.classList.remove("active");
    item.removeAttribute("aria-current");
  }
  $("main").scrollTop = 0;
}
function openSettings(push = true) {
  closeConnections();
  openSidebarPage("#/settings", push);
  $("#preferences").hidden = false;
  $("#settingsButton").setAttribute("aria-current", "page");
  $("#preferencesTitle").focus();
}
$("#settingsButton").onclick = () => openSettings();
function openProfiles(push = true) {
  closeSettings();
  openSidebarPage("#/profiles", push);
  $("#connect").hidden = false;
  $("#connection").classList.add("active");
  $("#connection").setAttribute("aria-current", "page");
  const hasProfiles = Boolean(connection || profiles().length);
  $("#profilesPage").hidden = !hasProfiles;
  $("#login").hidden = hasProfiles;
  $("#editorHeading").hidden = true;
  $("#disconnectCluster").hidden = !connection;
  loadProfile(null);
  if (!hasProfiles && link.has("version")) {
    $("#connectVersion").value = link.get("version");
    updateMode();
  }
  drawProfiles();
  $("#profilesTitle").focus();
}
function editProfile(profile) {
  $("#profilesPage").hidden = true;
  $("#profileGroups").replaceChildren();
  $("#login").hidden = false;
  $("#editorHeading").hidden = false;
  const title = $("#editorTitle");
  title.dataset.text = profile ? "Edit connection" : "Add connection";
  title.textContent = t(title.dataset.text);
  if (profile && profile === connection) loadActiveProfile(profile);
  else loadProfile(profile);
  if (!profile) {
    $("#endpoint").value = connection?.endpoint || preset;
    $("#rememberAddress").checked = true;
  }
  $("main").scrollTop = 0;
  $(profile && !profile.token ? "#token" : "#profileName").focus();
}
function openConnectionLink(input) {
  if (!connection) clearSession();
  openProfiles(false);
  if ($("#login").hidden) editProfile(null);
  let endpoint = preset;
  let error = "";
  if (input.endpoint !== null) {
    try {
      endpoint = normalize(input.endpoint);
    } catch {
      endpoint = "";
      error = t("Invalid endpoint in link");
    }
  }
  const invalidEndpoint = Boolean(error);
  if (input.error === "query") error = t("Use #jwt= for a token link. Query-string tokens are ignored.");
  else if (input.error) error = t("Invalid connection link.");
  // A link always opens a fresh form. Never borrow a saved identity or remember its token.
  loadProfile({ endpoint, version: input.version });
  linkedPage = Object.hasOwn(pages, input.page) ? input.page : null;
  if (error) showLoginError(invalidEndpoint ? $("#endpoint") : $("#token"), error);
  else if (input.token) {
    tokenInput.set(input.token);
    autofilledFor = endpoint;
    feedback($("#loginFeedback"), t("Token filled from a link. Verify the cluster address before connecting."));
  }
}

function handleConnectionLink() {
  const input = takeConnectionLink();
  if (!input) return false;
  if (settingsReady) openConnectionLink(input);
  else pendingLink = input;
  return true;
}

$("#connection").onclick = () => openProfiles();
$("#connection").onkeydown = event => {
  if (event.key === "Escape") $("#connectionTip").hidden = true;
};
$("#connection").onfocus = $("#connection").onpointerenter = () => {
  $("#connectionTip").hidden = false;
};
$("#backToProfiles").onclick = () => openProfiles(false);
$("#addProfile").onclick = () => editProfile(null);
function loadActiveProfile(active) {
  const saved = profiles().find(profile => sameProfile(profile, active));
  loadProfile(active);
  $("#rememberAddress").checked = Boolean(saved?.rememberAddress);
  $("#rememberToken").checked = Boolean(saved?.token);
}
$("#disconnectCluster").onclick = () => {
  markLastLogin("signed-out");
  clearSession();
  disconnect();
  openProfiles(false);
};
const findOp = (method, suffix, group) =>
  operations.find(
    (o) =>
      o.method === method &&
      o.path === "/" + group + "/" + o.version + "/" + suffix,
  );
function availablePage(page) {
  if (!page) return null;
  if (page === "home") return page;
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
let refreshHome;
function showHome(stale, signal) {
  const target = connection;
  const queue = findOp("GET", "jobs/", "slurm");
  const states = findOp("GET", "jobs/state/", "slurm");
  const queries = ["jobs", "nodes", "partitions"].map(page => ({
    page, op: findOp("GET", page + "/", "slurm"),
  })).filter(item => item.op);
  const submit = pageOperations("jobs").find(op => op.method === "POST" && /\/job\/submit\/?$/.test(op.path));
  $("#refresh").hidden = !queries.length;
  refreshHome = renderHome($("#home"), {
    connected: Boolean(connection), icon: uiIcon, available: availablePage, visit: navigate,
    gresOptions: { listTool, positionListTool, visibility: target?.gresVisibility },
    queries, read: (op, mode, signal) => {
      const load = item => lists.list(target, item, mode, signal);
      return op === queue ? jobCounts(load, states, queue, signal) : load(op);
    }, openConnections: () => openProfiles(),
    showCommand() {
      openProfiles();
      if (!$("#profilesPage").hidden) editProfile(null);
      $(".command-block").open = true;
      $("#copy-command").focus();
    },
    submit: submit && (() => openOperation(submit)),
  });
  return refreshHome(stale, "initial", signal);
}

const intervalInput = $("#refreshInterval");
const jobAuto = $("#jobAutoRefresh");
const savedInterval = Number(preference("refreshInterval", "5"));
let refreshSeconds = Number.isInteger(savedInterval) && savedInterval >= 0 && savedInterval <= 2147483 ? savedInterval : 5;
function refreshDelay() {
  if (!connection || $("#refresh").hidden) return 0;
  if (current === "jobs")
    return autoRefreshDelay(jobAuto, refreshSeconds, mainView().autoRefresh);
  if (current === "history")
    return historyRefreshDelay(jobAuto, refreshSeconds, listViews.get("history/jobs")?.historyRange);
  return refreshSeconds * 1000;
}
function showJobRefresh() {
  jobAuto.setAttribute("aria-controls", current === "jobs" ? "metrics summaryTable" : "resourceResult");
  $("#jobRefresh").hidden = false;
  refreshDelay();
}
const refresh = bindRefresh($("#refresh"), {
  interval: refreshDelay,
  canRefresh,
  async load(mode, stale, signal) {
    if (current === "home") return mode === "initial" ? showHome(stale, signal) : refreshHome(stale, mode, signal);
    await loadPage(current, mode, stale, signal);
  },
});
jobAuto.onchange = () => {
  if (current === "jobs") {
    const view = mainView();
    view.autoRefresh = jobAuto.checked;
    saveTableView(view);
  }
  refresh.schedule();
};
intervalInput.value = refreshSeconds;
intervalInput.max = 2147483;
intervalInput.onchange = () => {
  if (!intervalInput.validity.valid || !intervalInput.value) {
    intervalInput.value = refreshSeconds;
    return;
  }
  refreshSeconds = intervalInput.valueAsNumber;
  savePreference("refreshInterval", refreshSeconds);
  refresh.schedule();
};
function canRefresh() {
  if ((current === "jobs" || current === "history") && !refreshDelay()) return false;
  return connection && !document.hidden && !$("#panel").hidden && !$("#refresh").hidden &&
    $("#preferences").hidden && $("#connect").hidden && $("#detailLookup").hidden &&
    !$("dialog[open], .list-toggle[aria-expanded=true], #resourceResult tr:not([hidden]) > .record-detail") &&
    !$("#resourceResult input:focus, .history-query:not([hidden]), #panel .list-pager :is(select:open), #resourceResult details details[open]");
}
function refreshAfterChange() {
  // A read started before the write could still return the old records.
  refresh.reset();
  return refresh.run();
}
async function navigate(page, mode = "push") {
  refresh.reset();
  closeSettings();
  closeConnections();
  if (!$("#detailPage").hidden) {
    leaveDetailPage();
  }
  if (mode !== "restore") {
    const hash = connection ? routeHash(connection, page) : "#/home";
    if (mode === "replace") history.replaceState(null, "", hash);
    else if (location.hash !== hash) history.pushState(null, "", hash);
  }
  const pageChanged = current !== page;
  current = page;
  // Queue polling is saved per connection. History polling is opt-in for each visit.
  if (page === "history" && (pageChanged || mode !== "replace")) jobAuto.checked = false;
  $("#jobRefresh").hidden = true;
  $("#search").value=columns[page]?mainView().search:"";
  $("#queueTools").hidden = !columns[page];
  bindJobOwner();
  $("#detailLookup").replaceChildren();
  $("#detailLookup").hidden = true;
  if (connection) saveSession();
  message("");
  $("#historyStatus").textContent = "";
  $("#panel").hidden = false;
  $("#taskDialog").close();
  selected = null;
  $("#resourceResult").replaceChildren();
  $$("nav button").forEach((b) =>
    b.classList.toggle(
      "active",
      b.dataset.page === (isAccounting(page) ? "accounts" : page),
    ),
  );
  for (const b of $$("nav button")) {
    if (b.classList.contains("active")) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
  if (pageChanged || page === "home") {
    $("main").scrollTop = 0;
    revealCurrentNav();
  }
  $("#title").textContent = t(pages[page][0]);

  data = [];
  resourceContent = undefined;
  loadedHistory = undefined;
  reservationNames = undefined;
  qosNames = undefined;
  partitionCluster = undefined;
  accountGroups = null;
  $("#summaryTable").hidden = $("#metrics").hidden = !columns[page];
  pageControls();
  $("#home").hidden = page !== "home";
  $("#home").replaceChildren();
  return refresh.run("initial");
}
function keepScroll(initial, paint) {
  if (initial) return paint();
  const positions = $$("main, #panel .overflow").map(node => [node.scrollLeft, node.scrollTop]);
  paint();
  $$("main, #panel .overflow").forEach((node, index) => {
    if (positions[index]) node.scrollTo(...positions[index]);
  });
}
function updateResource(result, primary, initial) {
  const target = $("#resourceResult");
  const {meta, ...content} = result;
  const stamp = target.querySelector(".last-update");
  const updated = lastUpdateText(result);
  if (updated) delete content.last_update;
  if (!initial && Boolean(stamp) === Boolean(updated) && sameData(content, resourceContent)) {
    if (stamp && stamp.textContent !== updated) stamp.textContent = updated;
    return;
  }
  if (current === "reservations" && Array.isArray(result.reservations))
    reservationNames = new Set(result.reservations.map(row => row.name.toLowerCase()));
  if (current === "qos" && Array.isArray(result.qos)) {
    const first = !qosNames;
    qosNames = result.qos.map(row => row.name).filter(Boolean);
    if (first) pageControls();
  }
  keepScroll(initial, () => showResult(target, result, false, primary));
  resourceContent = content;
}
async function loadPage(page, mode, stale, signal) {
  const initial = mode === "initial";
  const target = connection;
  const load = (op, query) => lists.list(target, op, mode, signal, query);
  const [, , group, key] = pages[page];
  if (!columns[page]) {
    const primary = pageOperations(page).find(
      (op) =>
        op.method === "GET" &&
        !describe(op).confirm &&
        !op.path.includes("{") &&
        !op.params.some((p) => p.required),
    );
    $("#refresh").hidden = !primary;
    if (primary) {
      const view = historyView(primary);
      if (initial && page === "history") showJobRefresh();
      let finishSearch;
      if (view && mode !== "auto") {
        message("");
        finishSearch = showHistoryProgress({
          refresh: $("#refresh"), cancel: $("#cancelSearch"), status: $("#historyStatus"), signal,
          stop() {
            jobAuto.checked = false;
            refresh.reset();
            refreshDelay();
          },
        });
      } else if (initial) message(t("Loading…"));
      try {
        if (initial && view) bindJobOwner(view);
        let query;
        if (view) {
          const policies = view.historyFilters?.qos?.length && findOp("GET", "qos/", "slurmdb");
          let qos;
          if (policies) {
            try {
              qos = (await lists.list(target, policies, "initial", signal)).qos;
            } catch (error) {
              if (error.status === 401 || stale()) throw error;
              // A user may have accounting access without permission to list QoS policies.
            }
          }
          if (stale()) return;
          query = historyQuery(primary, view, {username: target.access.username, details: pageDetailOperation(), qos});
        }
        const result = await load(primary, query);
        if (!stale()) {
          loadedHistory = query;
          updateResource(query ? filterHistory(result, query.filters) : result, primary, initial);
          message("");
        }
      } catch (e) {
        if (!stale()) {
          if (page === "history" && !resourceContent) jobAuto.checked = false;
          const slow = view && (e.name === "TimeoutError" || [200, 502, 504].includes(e.status));
          message(slow ? e.message + "\n" + t("Try a shorter time range or enter a job ID.") : e.message, "error");
        }
      } finally {
        finishSearch?.();
      }
    }
    return;
  }
  $("#refresh").hidden = false;
  if (initial) {
    if (page === "jobs") showJobRefresh();
    drawMainTools();
    render();
    message(t("Loading…"));
  }
  try {
    const op = findOp("GET", key + "/", group);
    if (!op) throw Error(t("This endpoint does not expose this operation."));
    const associations = page === "accounts" && findOp("GET", "associations/", "slurmdb");
    const [result, links] = await Promise.all([
      load(op),
      associations && load(associations).catch(error => ({error})),
    ]);
    if (stale()) return;
    if (!Array.isArray(result[key]))
      throw Error(t("The response does not match the API schema."));
    const groups = Array.isArray(links?.associations) ? buildAccountGroups(result[key], links.associations) : null;
    const associationError = links?.error;
    if (associationError) {
      message(t("Associations unavailable") + " · " + associationError.message, "error");
      if (accountGroups) return;
    }
    const cluster = page === "partitions" ? result.meta?.slurm?.cluster : undefined;
    const changed = initial || cluster !== partitionCluster || !sameData(data, result[key]) ||
      !sameData(groups, accountGroups);
    if (changed) {
      data = result[key];
      partitionCluster = cluster;
      accountGroups = groups;
      keepScroll(initial, () => {
        const fields = mainFields();
        if (!sameData(fields, mainFilterControls.fields)) drawMainTools(fields);
        render();
      });
    } else if (page === "jobs" && data.some(job => job.job_state?.includes("RUNNING"))) {
      const view = mainView();
      // Only a time-dependent search, sort or filter can change which rows are shown.
      if (view.search || clockFields.has(view.sort) || [...view.filters.keys()].some(key => clockFields.has(key))) {
        filteredLists.delete(view);
        keepScroll(false, render);
      } else {
        for (const { cell, row, key } of clockCells) {
          const text = jobText(row, key);
          if (cell.textContent !== text) cell.textContent = text;
        }
      }
    }
    if (!associationError) message(warningMessages(result.warnings, !data.length).join("\n"));
  } catch (e) {
    if (!stale()) message(e.message, "error");
  }
}
$$("nav button").forEach(
  (b) =>
    (b.onclick = () => {
      navigate(availablePage(b.dataset.page));
    }),
);
$("#search").oninput = () => {
  const view = mainView();
  view.search = $("#search").value;
  saveTableView(view);
  render();
};
function bindJobOwner(view, commit) {
  const label = $("#jobOwner"), toggle = $("#myJobsOnly");
  const username = connection?.access.username;
  toggle.onchange = null;
  label.hidden = !view?.jobOwnerKey || !username;
  if (label.hidden) return;
  label.title = t("User") + " · " + username;
  toggle.setAttribute("aria-controls", current === "jobs" ? "metrics summaryTable" : "resourceResult");
  toggle.checked = onlyMyJobs(view, username);
  if (current === "history") syncHistoryOwner?.();
  toggle.onchange = () => changeJobOwner(view, toggle.checked, commit);
}
function changeJobOwner(view, enabled, commit) {
  setOnlyMyJobs(view, connection.access.username, enabled);
  // Widening a server-side history query must reload the other users' records.
  if (current === "history" && (!commit || loadedHistory?.mine || view.historyFilters?.users ||
      $("#refresh").hasAttribute("aria-busy"))) {
    saveTableView(view);
    navigate("history", "replace");
    return;
  }
  if (commit) commit();
  else saveTableView(view);
}
const jobColumns = [
  ["job_id", "Job ID"], ["name", "Name"], ["user_name", "User"], ["account", "Account"],
  ["partition", "Partitions"], ["job_state", "State"], ["qos", "QoS"], ["priority", "Priority"], ["state_reason", "Reason"],
  ["time_used", "Time used"], ["time_left", "Time left"], ["end_time", "End time"],
  ["submit_time", "Submitted"], ["start_time", "Start time"], ["time_limit", "Time limit (minutes)"],
  ["cpus", "CPUs"], ["node_count", "Nodes"], ["nodes", "Allocated nodes"],
  ["queue_id", "Queue job ID"], ["reason_list", "Nodes or reason"], ["min_memory", "Minimum memory (MiB)"],
];
const listViews = new Map();
function listView(id, defaults) {
  if (!listViews.has(id)) listViews.set(id, createTableView(defaults, connection.tableScope + id, connection.access.username));
  return listViews.get(id);
}
function tableFields(base, operation, key, rows) {
  const fields = new Map(base);
  for (const path of discoverFields(spec, operation, key, rows)) {
    if (fields.has(path)) continue;
    const title = path.split(".").map(part => {
      const label = fieldLabel(part);
      if (label !== part || deepTranslation) return label;
      return part.replaceAll("_", " ").replace(/^./, c => c.toUpperCase());
    }).join(" · ");
    fields.set(path, title);
  }
  return [...fields];
}
function renderedFields(fields, view) {
  const selected = view.selectedColumns || view.visible;
  return fields.filter(([key], index) => !index || selected.has(key));
}
function jobText(row, key) {
  return fieldText(row, key, language);
}
function optionLabel(key, value) {
  return value === unspecified ? t("Unspecified") : filterLabel(filterText(key, value, language));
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
    // Measure the original cells when the window or sidebar is resized.
    for (const badge of table.querySelectorAll("td:first-child > .compact-state")) badge.remove();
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
    const stateIndex = keys.findIndex(key => ["state", "job_state", "state.current"].includes(key));
    if (!view.selectedColumns && stateIndex > 0 && !chosen.has(keys[stateIndex])) {
      for (const row of regular) {
        const badge = row.cells[stateIndex].querySelector(".state");
        if (!badge?.dataset.state || badge.dataset.state === "—") continue;
        const mini = badge.cloneNode(false);
        mini.classList.add("compact-state");
        mini.textContent = badge.dataset.state;
        mini.title = badge.textContent;
        mini.setAttribute("aria-label", t("State") + " · " + badge.textContent);
        row.cells[0].append(mini);
      }
    }
    for (const row of spanning) row.cells[0].colSpan = chosen.size + 1;
    const boxes = choices.querySelectorAll("[data-column]");
    for (const box of boxes) box.checked = chosen.has(box.dataset.column);
    choices.querySelector(".column-count").textContent = `${chosen.size} / ${boxes.length}`;
  };
  columnLayouts.set(table, layout);
  layout();
}
let columnLayoutFrame;
function scheduleColumnLayout() {
  cancelAnimationFrame(columnLayoutFrame);
  columnLayoutFrame = requestAnimationFrame(() => {
    for (const table of document.querySelectorAll("table")) columnLayouts.get(table)?.();
    positionListTool();
  });
}
setupSidebar(scheduleColumnLayout);
document.addEventListener("toggle", scheduleColumnLayout, true);
function drawDistribution(content, rows, key, valueOf, active, apply) {
  const counts = new Map();
  let multiple = false;
  for (const row of rows) {
    const values = new Set(filterValues(key, valueOf(row, key), row));
    if (values.size > 1) multiple = true;
    for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
  }

  const selected = new Set(active);
  for (const value of selected) if (!counts.has(value)) counts.set(value, 0);
  const search = el("input");
  search.type = "search";
  search.placeholder = t("Search this list");
  search.setAttribute("aria-label", search.placeholder);
  const list = el("div", null, "distribution-options");
  const footer = el("div", null, "distribution-footer");
  const countLabel = el("span");
  countLabel.setAttribute("role", "status");
  const confirm = actionButton("Apply", () => apply([...selected]));
  confirm.className = "primary";
  footer.append(countLabel, confirm);
  function updateCount() {
    countLabel.textContent = `${t("Selected")} · ${selected.size}`;
  }
  updateCount();
  const percent = new Intl.NumberFormat(language, {style: "percent", maximumFractionDigits: 1});
  function appendOption(value, count) {
    const item = el("label");
    item.title = optionLabel(key, value);
    const box = el("input");
    box.type = "checkbox";
    box.checked = selected.has(value);
    box.setAttribute("aria-label", item.title);
    box.onchange = () => {
      if (box.checked) selected.add(value);
      else selected.delete(value);
      updateCount();
    };
    const track = el("span", null, "distribution-track");
    const share = rows.length ? count / rows.length : 0;
    if (share) {
      const fill = el("span");
      fill.style.width = `${100 * share}%`;
      track.append(fill);
    }
    item.append(box, el("span", item.title), el("strong", count.toLocaleString(language)),
      el("span", percent.format(share)), track);
    list.append(item);
  }
  const empty = el("div", t("No matching records"), "empty-list");
  const entries = [...counts].sort((a, b) => b[1] - a[1]);
  let matches = entries;
  let offset = 0;
  const more = actionButton("Load more", appendBatch);
  function appendBatch() {
    more.remove();
    const end = Math.min(offset + 200, matches.length);
    while (offset < end) appendOption(...matches[offset++]);
    if (offset < matches.length) list.append(more);
  }
  search.oninput = () => {
    const query = search.value.trim().toLowerCase();
    matches = query ? entries.filter(([value]) => optionLabel(key, value).toLowerCase().includes(query)) : entries;
    list.replaceChildren();
    list.scrollTop = 0;
    offset = 0;
    appendBatch();
    empty.hidden = matches.length > 0;
  };
  search.oninput();
  content.replaceChildren(search, list, empty);
  if (multiple) content.append(el("small", t("Records with multiple values count once per value.")));
  content.append(footer);
  positionListTool();
  if (matchMedia("(pointer: fine)").matches) search.focus({preventScroll: true});
}

function columnFilter(title, key, filters) {
  const host = el("div", null, "column-filter");
  const content = el("div", null, "filter-distribution");
  const clear = actionButton("All", () => apply([]));
  const button = listTool(host, title, "filter", content, clear);
  const active = filters.view.filters.get(key) || [];
  const values = active.map(value => optionLabel(key, value));
  button.dataset.filter = key;
  button.title = `${t("Filters")} · ${t(title)}` + (values.length ? ` · ${values.join(", ")}` : "");
  button.setAttribute("aria-label", button.title);
  button.replaceChildren(uiIcon("filter"));
  if (values.length) {
    button.classList.add("customized");
    button.append(el("span", values.length > 1 ? `${values[0]} +${values.length - 1}` : values[0]));
  }
  function apply(next) {
    const table = host.closest("table");
    filters.apply(key, next);
    table.querySelector(`thead [data-filter="${key}"]`)?.focus({preventScroll: true});
  }
  button.addEventListener("click", () => {
    if (button.getAttribute("aria-expanded") !== "true") return;
    const rows = filters.getRows(key);
    clear.textContent = `${t("All")} (${rows.length.toLocaleString(language)})`;
    drawDistribution(content, rows, key, filters.valueOf, active, apply);
  });
  return host;
}

function listHeader(head, fields, view, refresh, filters, getRows) {
  filters.getRows = getRows;
  head.replaceChildren();
  for (const [key,title] of fields) {
    const th = el("th"), button = actionButton(title, () => {
      view.direction = view.sort === key ? -view.direction :
        ["priority","job_id","submit_time","start_time"].includes(key) ? -1 : 1;
      view.sort = key;
      saveTableView(view);
      const table=head.closest("table");
      refresh();
      table?.querySelector('[data-sort="'+key+'"]')?.focus({preventScroll:true});
    });
    button.dataset.sort = key;
    if (deepTranslation) button.title = key;
    if (view.sort === key) th.setAttribute("aria-sort",view.direction === 1 ? "ascending":"descending");
    th.append(button);
    th.append(columnFilter(title, key, filters));
    head.append(th);
  }
  head.append(el("th",t("Actions")));
}
let nextToolId = 0;
let toolAnchor;
function closeListTool(restoreFocus = false) {
  const button = $('.list-toggle[aria-expanded="true"]');
  if (!button) return;
  button.setAttribute("aria-expanded", "false");
  button.nextElementSibling.hidden = true;
  if (restoreFocus) button.focus({preventScroll: true});
}
function positionListTool() {
  const button = $('.list-toggle[aria-expanded="true"]');
  if (!button) return;
  const panel = button.nextElementSibling;
  const rect = button.getBoundingClientRect();
  toolAnchor = rect;
  const below = window.innerHeight - rect.bottom - 16;
  const above = rect.top - 16;
  panel.style.removeProperty("max-height");
  const flip = below < panel.offsetHeight && above > below;
  panel.style.maxHeight = Math.min(480, Math.max(140, flip ? above : below)) + "px";
  const top = flip ? rect.top - panel.offsetHeight - 8 : rect.bottom + 8;
  panel.style.top = Math.max(8, Math.min(top, window.innerHeight - panel.offsetHeight - 8)) + "px";
  panel.style.left = Math.max(8, Math.min(rect.right - panel.offsetWidth, window.innerWidth - panel.offsetWidth - 8)) + "px";
}
for (const event of ["pointerdown", "focusin"]) {
  document.addEventListener(event, e => {
    const button = $('.list-toggle[aria-expanded="true"]');
    if (button && !button.parentElement.contains(e.target)) closeListTool();
  });
}
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && $('.list-toggle[aria-expanded="true"]')) {
    e.preventDefault();
    closeListTool(true);
  }
});
for (const container of [$("main"), $("#taskScroll")]) {
  container.addEventListener("scroll", () => {
    // Hiding rows can shorten the page. Keep a menu already repositioned for that change.
    const rect = $('.list-toggle[aria-expanded="true"]')?.getBoundingClientRect();
    if (rect && (rect.top !== toolAnchor?.top || rect.left !== toolAnchor?.left)) closeListTool();
  });
}
document.addEventListener("scroll", event => {
  if (event.target.matches?.(".overflow")) closeListTool();
}, true);
window.addEventListener("resize", positionListTool);

function listTool(host, title, icon, content, reset) {
  const panel = el("div", null, "list-popup");
  panel.setAttribute("role", "group");
  panel.setAttribute("aria-label", t(title));
  panel.id = "list-tool-" + ++nextToolId;
  panel.hidden = true;
  const button = actionButton(title, () => {
    const opening = panel.hidden;
    closeListTool();
    if (!opening) return;
    button.setAttribute("aria-expanded", "true");
    panel.hidden = false;
    positionListTool();
  });
  button.className = "list-toggle";
  button.prepend(uiIcon(icon));
  button.setAttribute("aria-controls", panel.id);
  button.setAttribute("aria-expanded", "false");
  const header = el("div", null, "list-popup-heading");
  header.append(el("strong", t(title)), reset);
  panel.append(header, content);
  host.replaceChildren(button, panel);
  return button;
}
function listTools(filters, choices, fields, view, valueOf, refresh, resetSearch) {
  const filterList = el("div", null, "filter-list");
  const controls = {view, valueOf, apply, fields};
  const chips = filters.closest(".toolbar, .record-tools").querySelector(".filter-chips");
  const reset = actionButton("Reset filters", () => {
    clearTableFilters(view);
    closeListTool(true);
    resetSearch();
    view.search = "";
    commit();
  });
  const filterButton = listTool(filters, "Filters", "sliders", filterList, reset);
  const count = el("span", null, "filter-count");
  filterButton.append(count);
  const titles = new Map(fields);
  const queue = titles.has("queue_id");
  function updateFilters() {
    if (view.jobOwnerKey) bindJobOwner(view, commit);
    count.textContent = view.filters.size || "";
    filterButton.classList.toggle("customized", view.filters.size > 0);
    chips.replaceChildren();
    for (const [key, values] of view.filters) {
      for (const value of values) {
        const label = t(titles.get(key) ?? key) + " · " + optionLabel(key, value);
        const chip = actionButton("Remove", () => {
          if (key === view.jobOwnerKey && view.priorJobUsers) {
            changeJobOwner(view, false, commit);
            $("#myJobsOnly").focus({preventScroll: true});
            return;
          }
          apply(key, values.filter(item => item !== value));
          filterButton.focus({preventScroll: true});
        });
        chip.title = t("Remove") + " · " + label;
        chip.setAttribute("aria-label", chip.title);
        chip.replaceChildren(el("span", label), uiIcon("clear"));
        chips.append(chip);
      }
    }
  }
  function apply(key, values) {
    closeListTool();
    setTableFilter(view, key, values);
    commit();
  }
  function commit() {
    saveTableView(view);
    updateFilters();
    refresh();
  }
  function showFields() {
    filterList.className = "column-picker";
    const find = el("input");
    find.type = "search";
    find.placeholder = t("Search columns");
    find.setAttribute("aria-label", find.placeholder);
    const options = el("div", null, "filter-list");
    const missing = el("div", t("No matching columns"), "empty-list");
    missing.hidden = true;
    filterList.replaceChildren(find, options, missing);
    const visible = new Set(renderedFields(fields, view).map(([key]) => key));
    const keys = new Set([...view.filters.keys(), ...visible, ...titles.keys()]);
    for (const key of keys) {
      if (!titles.has(key)) continue;
      const field = actionButton(titles.get(key), () => {
        const rows = controls.getRows(key);
        const choose = value => {
          apply(key, value);
          filterButton.focus({preventScroll: true});
        };
        const back = actionButton(titles.get(key), showFields);
        back.prepend(uiIcon("arrow"));
        const all = actionButton("All", () => choose([]));
        all.append(` (${rows.length.toLocaleString(language)})`);
        const heading = el("div", null, "filter-back");
        heading.append(back, all);
        const content = el("div", null, "filter-distribution");
        filterList.className = "filter-detail";
        filterList.replaceChildren(heading, content);
        drawDistribution(content, rows, key, valueOf, view.filters.get(key), choose);
      });
      field.append(el("span", view.filters.get(key)?.map(value => optionLabel(key, value)).join(", ") || t("All")), uiIcon("arrow"));
      field.dataset.column = key;
      options.append(field);
    }
    find.oninput = () => {
      for (const button of options.children) {
        button.hidden = !matchesColumn(button.dataset.column, find.value.trim());
      }
      missing.hidden = !!options.querySelector("button:not([hidden])");
    };
    positionListTool();
    if (matchMedia("(pointer: fine)").matches) find.focus({preventScroll: true});
  }
  filterButton.addEventListener("click", () => {
    if (filterButton.getAttribute("aria-expanded") === "true") showFields();
  });
  updateFilters();
  const picker = el("div", null, "column-picker");
  const columns = el("div", null, "column-list");
  const search = el("input");
  search.type = "search";
  search.placeholder = t("Search columns");
  search.setAttribute("aria-label", search.placeholder);
  const empty = el("div", t("No matching columns"), "empty-list");
  empty.hidden = true;
  picker.append(search, columns, empty);
  function matchesColumn(key, query) {
    const text = `${t(titles.get(key))} ${key} ${queue ? queueFormats[key] || "" : ""}`;
    const normalize = value => value.toLowerCase().replace(/[ _-]/g, "");
    return query.startsWith("%") ? text.includes(query) : normalize(text).includes(normalize(query));
  }
  search.oninput = () => {
    const query = search.value.trim();
    for (const label of columns.querySelectorAll("label")) {
      label.hidden = !matchesColumn(label.querySelector("input").dataset.column, query);
    }
    for (const group of columns.children) group.hidden = !group.querySelector("label:not([hidden])");
    empty.hidden = !!columns.querySelector("label:not([hidden])");
  };
  const auto = actionButton("Auto fit", () => {
    delete view.selectedColumns;
    if (!view.visible.has(view.sort)) view.sort = "";
    saveTableView(view);
    columnButton.classList.remove("customized");
    auto.disabled = true;
    refresh();
  });
  const columnButton = listTool(choices, "Columns", "columns", picker, auto);
  columnButton.nextElementSibling.querySelector("strong").append(el("span", null, "column-count"));
  columnButton.addEventListener("click", () => {
    if (columnButton.getAttribute("aria-expanded") !== "true") return;
    search.value = "";
    search.oninput();
    columns.scrollTop = 0;
    positionListTool();
    if (matchMedia("(pointer: fine)").matches) search.focus({preventScroll:true});
  });
  const groups = new Map();
  columnButton.classList.toggle("customized", Boolean(view.selectedColumns));
  auto.disabled = !view.selectedColumns;
  fields.forEach(([key, title], index) => {
    const label = el("label"), box = el("input");
    box.type = "checkbox";
    box.checked = view.visible.has(key);
    box.disabled = index === 0;
    box.dataset.column = key;
    box.onchange = () => {
      view.selectedColumns = new Set(
        Array.from(columns.querySelectorAll(":checked"), input => input.dataset.column),
      );
      if (!box.checked && view.sort === key) view.sort = "";
      saveTableView(view);
      auto.disabled = false;
      columnButton.classList.add("customized");
      refresh();
    };
    const group = view.visible.has(key) ? "Common columns" : "More columns";
    if (!groups.has(group)) {
      const section = el("section");
      section.append(el("strong", t(group)));
      columns.append(section);
      groups.set(group, section);
    }
    label.append(box, el("span", t(title)));
    const format = queue && queueFormats[key];
    label.title = format ? `${key} · ${format}` : key;
    if (format) label.append(el("code", format.split(" ")[0]));
    groups.get(group).append(label);
  });
  return controls;
}
const mainKeys = {
  accounts:["name","organization","description"], users:["name","account","administrator_level"],
  nodes:["name","state","cpus","effective_cpus","alloc_cpus","real_memory","partitions"],
  partitions:["name","state","nodes","node_count","cpus"],
  associations:["cluster","account","user","partition","qos","default.qos"],
};
const extraFields = {
  nodes: [["features","Available features"],["weight","Node weight"],["reason","State reason"]],
  associations: [["id","ID"],["priority","Priority"]],
};
function mainFields() {
  const [, , group, key] = pages[current];
  const base = current === "jobs" ? jobColumns :
    [...mainKeys[current].map((k,i)=>[k,columns[current][i]]), ...(extraFields[current] || [])];
  return tableFields(base, findOp("GET", key + "/", group), key, data);
}
function mainView() {
  return listView(current,current==="jobs"?jobColumns.map(f=>f[0]):mainKeys[current]);
}
function mainValue(row,key) {
  if (current === "associations") {
    if (key === "user") return row.user || accountLevel;
    if (key === "partition") return row.partition || allPartitions;
  }
  const i = mainKeys[current]?.indexOf(key) ?? -1;
  return i < 0 ? fieldValue(row,key) : cells(row)[i];
}
let mainFilterControls;
function drawMainTools(fields = mainFields()) {
  mainFilterControls = listTools($("#queueFilters"),$("#queueColumns"),fields,
    mainView(), mainValue, render, () => { $("#search").value = ""; });
}
const columns = {
  accounts: ["Account", "Organization", "Description", "Actions"],
  users: ["User", "Default account", "Privileges", "Actions"],
  jobs: ["Job ID", "Name", "User", "Account", "Partitions", "State", "Priority", "Reason", "Actions"],
  nodes: [
    "Node",
    "State",
    "Total CPUs",
    "Effective CPUs",
    "Allocated CPUs",
    "Memory (MiB)",
    "Partitions",
    "Actions",
  ],
  partitions: ["Partitions", "State", "Node", "Nodes", "Total CPUs", "Actions"],
  associations: ["Cluster", "Account", "User", "Partitions", "Effective QoS", "Default QoS", "Actions"],
};

function cells(r) {
  if (current === "accounts") return [r.name, r.organization, r.description];
  if (current === "users")
    return [r.name, r.default?.account, state(r.administrator_level)];

  if (current === "jobs") return jobColumns.map(([key]) => jobText(r, key));
  if (current === "nodes")
    return [
      r.name,
      state(r.state),
      r.cpus,
      r.effective_cpus,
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
    state(r.qos) || "—",
    r.default?.qos || "—",
  ];
}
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
const partitionDetail = { resource: "partition", parameter: "partition_name", title: "Partition details", field: "Partition" };
const reservationDetail = { resource: "reservation", parameter: "reservation_name", title: "Reservation details", field: "Reservation" };
const clusterDetail = { resource: "cluster", parameter: "cluster_name", title: "Cluster details", field: "Cluster" };
const qosDetail = { resource: "qos", parameter: "qos", title: "QoS details", field: "QoS" };
const accountDetail = { resource: "account", parameter: "account_name", title: "Account details", field: "Account" };
const userDetail = { resource: "user", parameter: "user_name", title: "User details", field: "User" };
function detailConfig() {
  if (current === "partitions") return partitionDetail;
  if (current === "reservations") return reservationDetail;
  if (current === "accounts") return accountDetail;
  if (current === "users") return userDetail;
  if (current === "qos") return qosDetail;
  if (current === "clusters") return clusterDetail;
  return current === "nodes" ? nodeDetail : jobDetail;
}
function isPageDetail(op) {
  if (current === "qos") return op.method === "GET" && /^slurmdb\/qos\/\{[^}]+\}$/.test(resourcePath(op));
  if (current === "users" && resourcePath(op) === "slurmdb/user/{name}") return op.method === "GET";
  if (!["jobs", "history", "nodes", "partitions", "reservations", "clusters", "accounts", "users"].includes(current) || op.method !== "GET") return false;
  const { resource, parameter } = detailConfig();
  return op.path.replace(/\/$/, "").endsWith("/" + resource + "/{" + parameter + "}");
}
function pageDetailOperation() {
  const ops = pageOperations(current);
  return ops.find(isPageDetail) || (current === "qos" && ops.find(op =>
    op.method === "GET" && resourcePath(op) === "slurmdb/qos" && !op.params.some(p => p.required)));
}
function updateDetailTitle(id) {
  const title = t(detailConfig().title);
  $("#detailPageTitle").textContent = title + (detailConfig() === jobDetail ? " #" : " · ") + id;
}
async function loadPageDetail(container, op, id, query = "") {
  const view = el("div", t("Loading…"), "record-view page-detail");
  view.setAttribute("aria-live", "polite");
  container.replaceChildren(view);
  try {
    if (!id?.trim() || [".", ".."].includes(id) || id.includes("/")) throw Error(t("Invalid path parameter"));
    const listOnly = current === "qos" && !op.path.includes("{");
    if (current === "accounts" || current === "users") {
      query = queryString(op, query, true);
    }
    const result = await read(op.path.replace(/\{[^}]+\}/, encodeURIComponent(id)) + query);
    if (listOnly) result.qos = (result.qos || []).filter(item => item.name === id);
    if (!view.isConnected) return;
    showResult(view, result, true);
  } catch (error) {
    feedback(view, error.message, "error");
  }
}

let returnFocus;
let listScroll = [];
function openDetailPage(op, id, query = "", push = true, jobAttempt) {
  if ($("#taskDialog").open) $("#taskDialog").close();
  if ($("#detailPage").hidden) {
    returnFocus = document.activeElement;
    listScroll = [document.querySelector("main"), ...$$("#panel .overflow")].map(node =>
      [node, node.scrollTop, node.scrollLeft]);
  }
  if (push) {
    const hash = routeHash(connection, current, {resource: detailConfig().resource, id});
    history.pushState({detailQuery: query, fromList: true, jobAttempt}, "", hash);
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
  for (const [node, top, left] of listScroll) node.scrollTo(left, top);
  listScroll = [];
  if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  returnFocus = null;
}
function restoreDetailPage(route) {
  if (route.resource === detailConfig().resource) {
    const op = pageDetailOperation();
    if (op) return openDetailPage(op, route.id, history.state?.detailQuery || "", false);
  }
  history.replaceState(null, "", routeHash(connection, current));
  if (!$("#detailPage").hidden) leaveDetailPage();
}
window.addEventListener("hashchange", handleConnectionLink);
window.addEventListener("popstate", async () => {
  if (handleConnectionLink()) return;
  if (connection) removeEndpoint(window);
  if (location.hash === "#/settings") return openSettings(false);
  if (location.hash === "#/profiles") return openProfiles(false);
  if (location.hash === "#/home" || !location.hash) return navigate("home", "replace");
  const fromSidebar = !$("#connect").hidden || !$("#preferences").hidden;
  closeSettings();
  closeConnections();
  const route = readRoute(location.hash, pages);
  if (!sameProfile(connection, route)) {
    clearSession();
    disconnect();
    loadProfile(null);
    if (location.hash) await restoreSession(route);
    return;
  }
  resetProbe();
  $("#action").close();
  $("#taskDialog").close();
  if (availablePage(route.page) !== route.page) {
    if (!availablePage(current)) return navigate(Object.keys(pages).map(availablePage).find(Boolean), "replace");
    history.replaceState(null, "", routeHash(connection, current));
    leaveDetailPage();
    return;
  }
  if (route.page !== current || fromSidebar) navigate(route.page, "restore");
  if (route.id) restoreDetailPage(route);
  else if (!$("#detailPage").hidden) leaveDetailPage();
});
$("#backToList").onclick = () => {
  if (history.state?.fromList) history.back();
  else {
    history.replaceState(null, "", routeHash(connection, current));
    leaveDetailPage();
  }
};
function recordDetailButton(op, id, jobAttempt) {
  return actionButton(current === "qos" ? "View" : detailConfig().title, () => openDetailPage(op, String(id), "", true, jobAttempt));
}

function openDetailLookup(op) {
  const area = $("#detailLookup");
  area.hidden = false;
  const form = el("form");
  area.replaceChildren(form);
  const label = el("label", t(detailConfig().field) + " *"), input = el("input");
  input.required = true;
  input.pattern = ".*\\S.*";
  input.dataset.key = detailConfig().parameter;
  label.append(input);
  form.append(label);
  enhanceInput(input);
  const more = el("details");
  more.append(el("summary", t("More filters")));
  for (const p of op.params.map(p => resolve(p)).filter(p => p.in === "query")) {
    const field = el("label", fieldLabel(p.name) + (p.required ? " *" : ""));
    const flag = isAccountFlag(op, p.name);
    const control = el(flag || p.schema?.enum ? "select" : "input");
    if (flag) {
      for (const [key, value] of [["Automatic", ""], ["Yes", "true"], ["No", "false"]])
        control.add(new Option(t(key), value));
    } else if (p.schema?.enum) {
      for (const value of ["", ...p.schema.enum]) control.add(new Option(value, value));
    }
    control.name = p.name;
    control.required = Boolean(p.required);
    if (control.required && control.type === "text") control.pattern = ".*\\S.*";
    if (deepTranslation) field.title = p.name;
    field.append(control);
    (p.required ? form : more).append(field);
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
function uiIcon(name) {
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS(icon.namespaceURI, "use");
  use.setAttribute("href", "#i-" + name);
  icon.setAttribute("class", "icon");
  icon.setAttribute("aria-hidden", "true");
  icon.append(use);
  return icon;
}
function openOperation(op) {
  choose(op);
  const suffix = op.path.split("/").slice(3).join("/");
  if (op.method === "POST") {
    const accounts = listViews.get("associations")?.filters.get("account");
    const seeds = {
      "accounts/": {
        accounts: [{ name: "", description: "", organization: "" }],
      },
      "users/": { users: [{ name: "" }] },
      "associations/": {
        associations: [
          { account: accounts?.length === 1 ? accounts[0] : "", user: "", cluster: "" },
        ],
      },
    };
    if (seeds[suffix] && op.op.requestBody) setBody(op, seeds[suffix]);
  }
}
function itemSchema(op, key) {
  const schema = resolve(resolve(op.op.requestBody).content?.["application/json"]?.schema);
  return resolve(resolve(schema.properties?.[key]).items);
}
function partitionWrite(op) {
  return op.method === "POST" && resourcePath(op) === "slurm/partitions" &&
    itemSchema(op, "partitions").properties?.name;
}
function partitionEditButton(row, cluster) {
  if (!row.name) return;
  const write = operations.find(partitionWrite);
  if (write) return actionButton("Edit partition", () => choose(write, row, cluster));
}
function historyView(op) {
  if (!op || current !== "history" || resourcePath(op) !== "slurmdb/jobs" ||
      !["start_time", "end_time"].every(name => op.params.some(p => p.in === "query" && p.name === name))) return;
  return listView("history/jobs", recordColumns.jobs);
}
function pageControls() {
  const tabs = $("#accountTabs"),
    actions = $("#resourceActions");
  tabs.hidden = !isAccounting(current);
  tabs.replaceChildren();
  const expanded = actions.dataset.page === current && $("#extraActions")?.hidden === false;
  actions.dataset.page = current;
  actions.replaceChildren();
  if (isAccounting(current)) {
    for (const page of ["accounts", "users", "associations"]) {
      if (!pageOperations(page).length) continue;
      const b = actionButton(pages[page][0], () => {
        $("#search").value = "";
        navigate(page);
      });
      b.classList.toggle("active", page === current);
      b.setAttribute("aria-pressed", String(page === current));
      tabs.append(b);
    }
  }
  const available = pageOperations(current);
  const search = available.find(op => op.method === "GET" && !op.path.includes("{") && !describe(op).confirm);
  const historyList = historyView(search);
  syncHistoryOwner = undefined;
  const extra = el("div", null, "extra-actions");
  extra.id = "extraActions";
  for (const op of available) {
    if (historyList && op === search) continue;
    if (partitionWrite(op)) {
      const create = actionButton("New partition", () => choose(op));
      create.className = "primary";
      create.prepend(uiIcon("add"));
      actions.prepend(create);
      continue;
    }
    if (current === "qos" && search) {
      if (op.method === "POST" && itemSchema(op, "qos").properties?.name) {
        const create = actionButton("New QoS", () => choose(op));
        create.classList.add("primary");
        create.disabled = !qosNames;
        actions.append(create);
        continue;
      }
      if (op.path.includes("{") || (op === search && !op.params.length)) continue;
    }
    if (isPageDetail(op)) {
      const lookup = actionButton(describe(op).title, () => openDetailLookup(op));
      lookup.dataset.detailLookup = "";
      lookup.prepend(uiIcon("search"));
      actions.append(lookup);
      continue;
    }
    const b = actionButton(describe(op).title, () => openOperation(op));
    const submit = op.method === "POST" && /\/job\/submit\/?$/.test(op.path);
    const saveReservation = op.method === "POST" && resourcePath(op) === "slurm/reservation";
    const query = op.method === "GET" && !describe(op).confirm;
    let icon = query ? "search" : "edit";
    if (submit) icon = "play";
    if (op.method === "DELETE") icon = "remove";
    b.prepend(uiIcon(icon));
    if (submit || saveReservation) {
      b.classList.add("primary");
      actions.prepend(b);
    } else if (current === "reservations" || available.length <= 4 || op === search) {
      actions.append(b);
    } else {
      extra.append(b);
    }
  }
  if (extra.childElementCount) {
    const more = actionButton("More operations", () => {
      extra.hidden = !extra.hidden;
      more.setAttribute("aria-expanded", String(!extra.hidden));
    });
    extra.hidden = !expanded;
    more.setAttribute("aria-expanded", String(!extra.hidden));
    more.setAttribute("aria-controls", extra.id);
    more.prepend(uiIcon("sliders"));
    actions.append(more, extra);
  }
  if (historyList) syncHistoryOwner = historyControls(actions, search, historyList, {
    icon: uiIcon, enhance: enhanceInput, username: connection.access.username,
    advanced: () => openOperation(search),
    apply(range, filters) {
      if (!historyList.priorJobUsers && !sameData(historyList.historyFilters?.users, filters.users))
        setTableFilter(historyList, "user", []);
      historyList.historyRange = range;
      historyList.historyFilters = filters;
      saveTableView(historyList);
      navigate("history", "replace");
    },
  });
}
function canManageJob(row) {
  const { role, username } = connection.access;
  return role !== "Standard user" || row.user_name === username;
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
    const detail = operations.find(isPageDetail);
    if (detail) td.append(recordDetailButton(detail, row.name));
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
          const view = listView("associations", mainKeys.associations);
          view.filters.set("account", [row.name]);
          view.search = "";
          saveTableView(view);
          navigate("associations");
        }),
      );
    addLink(td, "Delete", "DELETE", "slurmdb", path, params);
  } else if (current === "associations") {
    const edit = findOp("POST", "associations/", "slurmdb");
    if (edit) td.append(actionButton("Edit", () => choose(edit, row)));
    else td.append(actionButton("QoS details", () => showAssociationQos(row)));
    const limit = limitSchema(edit);
    if (limit.properties?.number || limit.type === "integer")
      td.append(actionButton("Edit limit", () => quickAction(row)));
  } else if (current === "jobs") {
    const detail = findOp("GET", "job/{job_id}", "slurm");
    if (detail) td.append(recordDetailButton(detail, row.job_id));
    if (!canManageJob(row)) return;
    const edit = findOp("POST", "job/{job_id}", "slurm");
    if (edit) td.append(actionButton("Edit", () => choose(edit, row)));
    if (findOp("DELETE", "job/{job_id}", "slurm"))
      td.append(actionButton("Cancel job", () => quickAction(row)));
  } else {
    const node = current === "nodes";
    const key = node ? "node_name" : "partition_name";
    const path = (node ? "node" : "partition") + "/{" + key + "}";
    const detail = findOp("GET", path, "slurm");
    if (detail) td.append(recordDetailButton(detail, row.name));
    if (node) {
      nodeMaintenanceActions(row, td, path);
      const edit = findOp("POST", path, "slurm");
      if (edit) td.append(actionButton("Edit", () => choose(edit, row)));
    } else {
      const edit = partitionEditButton(row, partitionCluster);
      if (edit) td.append(edit);
      else addLink(td, "Edit", "POST", "slurm", path, { [key]: row.name });
    }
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
          await refreshAfterChange();
          if (current === "nodes" && connection === target && !$("#message").textContent)
            message(t("State update request accepted."));
        }
      } catch (error) {
        message(error.message, "error");
      }
    }, drain);
  }));
}
let accountGroups = null;
const foldedAccounts = new Set();
const foldedSearchResults = new Set();
let accountQuery = "";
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
function accountMatches(query, view) {
  const matches = text => String(text || "").toLowerCase().includes(query);
  const names = new Set();
  const hits = new Set();
  const visible = new Set();
  function visit(item, all) {
    const subtree = all || matches(item.name);
    const members = item.members.filter(m => subtree || matches(m.user) || matches(m.partition));
    const match = subtree || members.length || matches(item.record?.organization) || matches(item.record?.description);
    if (match) names.add(item.name);
    if (match && matchesFilters(view, item.record || {}, mainValue)) {
      hits.add(item.name);
      visible.add(item);
      for (const member of members) visible.add(member);
    }
    for (const child of item.children) {
      visit(child, subtree);
      if (visible.has(child)) visible.add(item);
    }
  }
  for (const {cluster, roots} of accountGroups) {
    for (const root of roots) visit(root, matches(cluster));
  }
  return { names, visible, count: hits.size };
}
function renderAccountTree(body, query, fields, visible) {
  if (accountQuery !== query) foldedSearchResults.clear();
  accountQuery = query;
  const folded = query ? foldedSearchResults : foldedAccounts;
  const view = mainView();
  const entries = [];
  function append(name, depth, key, expandable, columns, actions, record) {
    entries.push({ name, depth, key, expandable, columns, actions, record });
    return !expandable || !folded.has(key);
  }
  function paint({name, depth, key, expandable, columns, actions, record}) {
    const row = el("tr"), cell = el("td");
    cell.style.paddingInlineStart = (12 + depth * 16) + "px";
    if (expandable) {
      const open = !folded.has(key);
      const toggle = actionButton(name, () => {
        if (open) folded.add(key); else folded.delete(key);
        render();
      });
      toggle.className = "tree-toggle";
      toggle.setAttribute("aria-expanded", String(open));
      cell.append(toggle);
    } else cell.textContent = name;
    row.append(cell);
    for (const [field] of fields.slice(1)) {
      const index = mainKeys.accounts.indexOf(field);
      const value = index > 0 ? columns[index - 1] : jobText(record || {}, field);
      row.append(el("td", value ?? "—"));
    }
    const actionsCell = el("td");
    if (actions) actions(actionsCell);
    row.append(actionsCell);
    body.append(row);
  }
  const siblings = items => sortList([...items],view,(item,k)=>k==="name"?item.name:item.record?.[k]);
  function branch(item, cluster, depth) {
    if (!visible.has(item)) return;
    const expanded = append(item.name, depth, JSON.stringify([cluster, item.name]),
      item.children.length || item.members.length,
      [item.record?.organization, item.record?.description],
      item.record && (td => rowActions(item.record, td)), item.record);
    if (!expanded) return;
    for (const child of siblings(item.children)) branch(child, cluster, depth + 1);
    for (const m of item.members) if (visible.has(m))
      append(m.user, depth + 1, "", false, [t("Member"), m.partition], null);
  }
  for (const {cluster, roots} of accountGroups) {
    if (!roots.some(item => visible.has(item))) continue;
    if (append(cluster || t("No cluster association"), 0, JSON.stringify([cluster]), true, ["", ""], null)) {
      for (const item of siblings(roots)) branch(item, cluster, 1);
    }
  }
  const items = mainPage(entries, view, query);
  // Repeat ancestor headings when a page starts inside an expanded branch.
  if (items.length && items[0].depth) {
    const parents = [];
    let depth = items[0].depth;
    for (let i = entries.indexOf(items[0]) - 1; i >= 0 && depth; i--) {
      if (entries[i].depth < depth) {
        parents.unshift(entries[i]);
        depth = entries[i].depth;
      }
    }
    parents.forEach(paint);
  }
  items.forEach(paint);
}
function createPager(wrap, refresh) {
  const pager = $("#listPagerTemplate").content.firstElementChild.cloneNode(true);
  wrap.after(pager);
  const size = pager.querySelector("select");
  const [previous, next] = pager.querySelectorAll(".pager-step");
  const number = pager.querySelector(".page-number");
  return (rows, view, query) => {
    const criteria = JSON.stringify([query, [...view.filters], view.sort, view.direction, language, view.historyRange]);
    if (view.pageCriteria !== criteria) {
      view.pageCriteria = criteria;
      view.page = 1;
      wrap.scrollTop = 0;
    }
    const pageSize = view.pageSize || 50;
    const pages = Math.max(1, Math.ceil(rows.length / pageSize));
    const page = Math.min(view.page || 1, pages);
    if (rows.length) view.page = page;
    // After selecting a larger page, keep the size control available.
    pager.hidden = pages === 1 && (!view.pageSize || rows.length <= Number(size.options[0].value));
    size.value = String(pageSize);
    number.textContent = page + " / " + pages;
    previous.disabled = page === 1;
    next.disabled = page === pages;
    pager.querySelector("[data-text]").textContent = t("Rows per page");
    for (const button of [previous, next]) {
      button.title = t(button.dataset.title);
      button.setAttribute("aria-label", button.title);
    }
    function go(pageNumber) {
      view.page = pageNumber;
      wrap.scrollTop = 0;
      refresh();
    }
    previous.onclick = () => go(page - 1);
    next.onclick = () => go(page + 1);
    size.onchange = () => {
      view.pageSize = Number(size.value);
      saveTableView(view);
      go(1);
    };
    return rows.slice((page - 1) * pageSize, page * pageSize);
  };
}
const mainPage = createPager($("#summaryTable .overflow"), render);
const clockFields = new Set(["time_used", "time_left"]);
const clockCells = [];
const filteredLists = new WeakMap();
function matchingRows(source, view, query, valueOf, matchesQuery) {
  // Keep alternatives available when a column already has a selection.
  function filterRows(except) {
    if (!view.filters.has(except)) return rows;
    return source.filter(row => matchesFilters(view, row, valueOf, except) && (!query || matchesQuery(row)));
  }
  const criteria = JSON.stringify([query, [...view.filters], view.sort, view.direction, language,
    query && view.selectedColumns ? [...view.selectedColumns] : null]);
  const cached = filteredLists.get(view);
  let rows = cached?.rows;
  if (cached?.source !== source || cached.criteria !== criteria) {
    rows = source.filter(row => matchesFilters(view, row, valueOf) && (!query || matchesQuery(row)));
    sortList(rows, view, valueOf);
    filteredLists.set(view, { source, criteria, rows });
  }
  return {rows, filterRows};
}

function render() {
  clockCells.length = 0;
  const query = $("#search").value.toLowerCase().trim();
  const view = mainView(), fields = renderedFields(mainFilterControls.fields, view);
  const tree = current === "accounts" && accountGroups ? accountMatches(query, view) : null;
  const {rows, filterRows} = matchingRows(data, view, query, mainValue, row => tree ? tree.names.has(row.name) :
    cells(row).join(" ").toLowerCase().includes(query) ||
    fields.some(([key]) => String(jobText(row, key)).toLowerCase().includes(query)));
  const header=el("tr");
  listHeader(header, fields, view, render, mainFilterControls, filterRows);
  $("#summaryTable thead").replaceChildren(header);
  const isQueue = current === "jobs";
  const mine = isQueue && onlyMyJobs(view, connection.access.username);
  const totals = {
    accounts: "Total accounts", users: "Total users", jobs: "Total jobs",
    nodes: "Total nodes", partitions: "Total partitions", associations: "Total associations",
  };
  const total = tree ? tree.count : rows.length;
  const stats = [[t(totals[current]), total]];
  if (isQueue) {
    // Each shortcut shows how many rows would match after switching states.
    const jobs = filterRows("job_state");
    stats[0] = [t(mine ? "My jobs" : "Total jobs"), jobs.length, ""];
    for (const [key, title] of [["RUNNING", "Running"], ["PENDING", "Pending"]]) {
      const count = jobs.filter(job => filterValues("job_state", job.job_state).includes(key)).length;
      stats.push([t(title), count, key]);
    }
  }
  if (current === "associations")
    stats.push(
      [t("Account"), new Set(rows.map((r) => r.account)).size],
      [t("User"), new Set(rows.map((r) => r.user).filter(Boolean)).size],
    );
  const icons = isQueue ? ["jobs", "play", "clock"] : ["layers", "associations", "shares"];
  if (current === "nodes") {
    for (const {label, value} of nodeAllocation(rows)) stats.push([label, value]);
    icons[1] = "resources";
    icons[2] = "database";
  }
  $("#metrics").replaceChildren(
    ...stats.map(([label, n, status], index) => {
      const box = el(isQueue ? "button" : "div", null, "metric");
      if (current === "nodes" && index) box.classList.add("allocation");
      if (isQueue) {
        const selected = view.filters.get("job_state") || [];
        const active = status ? selected.length === 1 && selected[0] === status : !selected.length;
        box.type = "button";
        box.setAttribute("aria-pressed", String(active));
        box.setAttribute("aria-controls", "summaryTable");
        box.onclick = () => {
          mainFilterControls.apply("job_state", status && !active ? [status] : []);
          $("#metrics").children[index].focus({preventScroll: true});
        };
      }
      box.append(uiIcon(icons[index]));
      box.append(el("span", label));
      box.append(el("strong", n));
      return box;
    }),
  );
  $("#count").textContent = total + t(" records");
  const body = $("#summaryTable tbody");
  body.replaceChildren();
  if (tree) {
    renderAccountTree(body, query, fields, tree.visible);
  } else for (const row of mainPage(rows, view, query)) {
    const tr = el("tr");
    fields.forEach(([key]) => {
      const value = mainKeys[current]?.includes(key) ? mainValue(row, key) : jobText(row, key);
      const td = el("td");
      if (
        (current === "jobs" && key === "job_state") ||
        (["nodes", "partitions"].includes(current) && key === "state")
      ) {
        td.append(stateBadge(value));
      } else if (current === "jobs" && key === "state_reason" && row.job_state?.includes("PENDING")) {
        td.textContent = value;
        td.title = [reasonHint(value), row.state_description].filter(Boolean).join(" · ");
      } else td.textContent = filterLabel(value) ?? "—";
      if (isQueue && clockFields.has(key) && row.job_state?.includes("RUNNING"))
        clockCells.push({cell: td, row, key});
      tr.append(td);
    });
    const actions = el("td");
    rowActions(row, actions);
    tr.append(actions);
    body.append(tr);
  }
  if (!body.rows.length) {
    const tr = el("tr");
    let empty = "No matching records";
    if (isQueue && !query && view.filters.size === (mine ? 1 : 0))
      empty = mine ? "You have no jobs in the queue." : "No jobs in the queue.";
    const td = el("td", t(empty), "empty-list");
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
  const target = [identityLabel(connection.access), profileLabel(connection)].filter(Boolean).join("\n");
  const content = $("#detail");
  if (detail instanceof Element) content.replaceChildren(el("div", target, "review-target"), detail);
  else content.textContent = [target, detail].filter(Boolean).join("\n");
  content.scrollTop = 0;
  $("#limitLabel").hidden = $("#limit").hidden = limit === undefined;
  $("#limit").required = limit !== undefined;
  $("#limit").value = Number.isInteger(limit) ? limit : "";
  submitAction = execute;
  $("#action").showModal();
}
$("#close").onclick = () => $("#action").close();
$("#action").onclose = () => {
  if ($("#action").open) return;
  $("#detail").replaceChildren();
  submitAction = null;
};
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
    page = current,
    target = connection;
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
        if (current === page && connection === target) {
          await refreshAfterChange();
          if (current !== page || connection !== target) return;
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
let readBody, readQos, partitionForm;
function showAssociationQos(row, edit, item) {
  const target = connection;
  const op = findOp("GET", "associations/", "slurmdb");
  const dialog = $("#taskDialog");
  if (!edit) {
    selected = null;
    taskFeedback("");
    $("#opName").textContent = t("QoS details") + " · " + [row.account, row.user, row.partition, row.cluster].filter(Boolean).join(" · ");
    $("#params").replaceChildren();
    $("#bodyFields").replaceChildren();
    $("#bodyBlock").hidden = false;
    $("#runOperation").hidden = true;
    dialog.showModal();
  }
  const inherit = resolve(item?.properties?.inherit_qos);
  const direct = edit && edit.version === op.version && inherit.type === "boolean" && !inherit.readOnly;
  function markChanged() {
    if (!dialog.open || !panel.isConnected) return;
    dialog.dataset.changed = "yes";
    $("#runOperation").hidden = true;
    for (const field of $$("#bodyFields > :not(.association-qos, strong)")) field.hidden = true;
  }
  const panel = associationQos({
    row, rows: data, op, writable: Boolean(edit), read: path => read(path, target),
    restore: direct && (async () => {
      if (target !== connection || !dialog.open || !panel.isConnected) throw Error(t("Association changed. Reopen and review it."));
      const { cluster, account, user, partition, id } = row;
      markChanged();
      const result = await call(edit.path, "POST", { associations: [{ cluster, account, user, partition, id, inherit_qos: true }] }, target);
      if (result.warnings?.length) throw Error(t("Inheritance unverified. Check the local rules and effective QoS."));
    }),
    changed: markChanged,
  });
  panel.addEventListener("toggle", () => {
    if (panel.isConnected && dialog.dataset.changed !== "yes" && edit)
      $("#runOperation").hidden = panel.querySelector(".restore-qos").open;
  }, true);
  $("#bodyFields").prepend(panel);
}
function setBody(o, value, row) {
  const schema = resolve(o.op.requestBody).content?.["application/json"]
    ?.schema;
  const resource = resourcePath(o);
  const list = resource === "slurmdb/associations" && pageOperations("qos").find(op =>
    op.method === "GET" && resourcePath(op) === "slurmdb/qos" && !op.params.some(p => p.required));
  let pending;
  const loadQos = list ? () => pending ??= read(list.path).then(result =>
    result.qos.map(row => row.name).filter(Boolean)) : undefined;
  const association = value?.associations?.[0];
  const item = resolve(resolve(resolve(schema).properties?.associations).items);
  if (resource === "slurmdb/associations" && association?.id != null && item.properties?.qos?.readOnly !== true &&
      resolve(item.properties?.qos).items && loadQos && Array.isArray(association.qos) &&
      association.qos.every(name => typeof name === "string")) {
    const { qos, ...identity } = association;
    const properties = Object.fromEntries(Object.entries(item.properties).filter(([key]) => key !== "inherit_qos" && !Object.hasOwn(identity, key)));
    const readFields = bodyEditor($("#bodyFields"), { properties }, resolve, t, { qos }, resource, loadQos);
    const scope = [identity.account, identity.user || t("Account level"),
      identity.partition || t("All partitions"), identity.cluster, "ID " + identity.id];
    if (row) showAssociationQos(row, o, item);
    $("#bodyFields").prepend(el("strong", scope.join(" · ")));
    $("#opName").textContent = t("Edit association");
    $("#runOperation").textContent = t("Save changes");
    readBody = () => {
      const changes = readFields();
      if (!Object.keys(changes).length) throw Error(t("No changes to save"));
      return { associations: [{ ...identity, ...changes }] };
    };
    return;
  }
  if (resource === "slurmdb/associations" && association?.id != null) {
    const { qos, ...identity } = association;
    value = { associations: [identity] };
  }
  readBody = bodyEditor($("#bodyFields"), schema, resolve, t, value, resource, loadQos);
  if (row) showAssociationQos(row, o, item);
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
    const required = schema.required?.includes(key);
    const label = el("label", t(title) + (required ? " *" : "")),
      input = el(key === "comment" ? "textarea" : "input");
    input.dataset.jobField = key;
    input.required = Boolean(required);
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
        if (required || !wasUnlimited) patch[key] = { infinite: true };
        return;
      }
      if (!required && input.value === original && !wasUnlimited) return;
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
  const required = (schema.required || []).filter(key => remaining[key]);
  const extra = el("div");
  root.append(extra);
  const readExtra = bodyEditor(extra, { type: "object", properties: remaining, required }, resolve, t,
    Object.fromEntries(required.filter(key => row[key] != null).map(key => [key, row[key]])));
  readBody = () => {
    const patch = readExtra();
    changes.forEach((add) => add(patch));
    if (!Object.keys(patch).length) throw Error(t("No changes to save"));
    return patch;
  };
}
$("#dismissTask").onclick = () => $("#taskDialog").close();
$("#taskDialog").onclose = () => {
  if (!$("#taskDialog").open) {
    selected = null;
    partitionForm = null;
    $("#resultView").replaceChildren();
    if ($("#taskDialog").dataset.changed === "yes") {
      delete $("#taskDialog").dataset.changed;
      if (current) refreshAfterChange();
      if (current === "partitions" && !$("#detailPage").hidden)
        restoreDetailPage(readRoute(location.hash, pages));
    }
  }
};
let dialogGeneration = 0;
function choose(o, record, cluster) {
  dialogGeneration++;
  $("#bodyFields").classList.remove("guided-fields");
  delete $("#taskDialog").dataset.changed;
  $("#runOperation").disabled = false;
  $("#partitionChanges").hidden = true;
  $("#taskScroll").inert = false;
  $("#taskScroll").scrollTop = 0;
  selected = o;
  $("#runOperation").hidden = false;
  readQos = null;
  partitionForm = null;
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
  const resource = resourcePath(o);
  if (resource === "slurmdb/association")
    params.append(el("p", t("Use account, cluster and user together to narrow the match. Add a partition if needed."), "hint"));
  for (const param of list) {
    const p = { ...param, required: param.in === "path" || param.required, schema: resolve(param.schema) };
    if (isAccountFlag(o, p.name)) p.schema = { type: "boolean" };
    if (resource === "slurm/job/{job_id}/requeue" && ["Incomplete", "Hold", "SpecialExit"].includes(p.name))
      p.schema = { type: "boolean" };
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
    if (deepTranslation) label.title = p.name;
    input.dataset.key = p.name;
    input.dataset.location = p.in;
    input.required = Boolean(p.required);
    if (input.required && input.type === "text") input.pattern = ".*\\S.*";
    input.placeholder = p.description || p.schema?.type || "";
    label.append(input);
    if (p.in === "path" && p.name === "job_id" && current === "jobs" && describe(o).confirm &&
        connection.access.role === "Standard user") {
      label.append(el("span", t("Enter the ID of your own job."), "hint"));
      input.addEventListener("input", () => {
        const job = data.find(row => String(row.job_id) === input.value);
        input.setCustomValidity(job && !canManageJob(job) ? t("Enter the ID of your own job.") : "");
      });
    }
    const common =
      p.required ||
      (["slurmdb/association", "slurmdb/associations"].includes(resource) && p.name === "id") ||
      (resource === "slurmdb/instance" && ["instance_id", "node_list"].includes(p.name)) ||
      resource.endsWith("/requeue") ||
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
  $("#bodyFields").replaceChildren();
  $("#bodyBlock").hidden = !o.op.requestBody;
  if (o.op.requestBody) {
    if (resource === "slurm/job/submit" || resource === "slurm/job/allocate") {
      setBody(o, resource === "slurm/job/submit" ? {script: "#!/bin/bash\n", job: {}} : {job: {}});
      return;
    }
    if (resource === "slurm/reservation" && record) {
      setBody(o, {name: record.name});
      const name = $("#bodyFields [data-field=name] input");
      if (name) name.readOnly = true;
      $("#opName").textContent = t("Edit reservation") + " · " + record.name;
      $("#runOperation").textContent = t("Save changes");
      return;
    }
    if (partitionWrite(o)) {
      const count = $("#partitionChanges"), run = $("#runOperation");
      run.textContent = t(record ? "Save changes" : "Create partition");
      count.hidden = !record;
      const update = (changed, size) => {
        $("#opName").textContent = size > 1 ? t(record ? "Edit partitions" : "New partitions")
          : record ? t("Edit partition") + " · " + record.name : t("New partition");
        run.disabled = Boolean(record && !changed);
        count.textContent = changed ? t("Changed fields") + " · " + changed : t("No changes to save");
      };
      partitionForm = partitionEditor($("#bodyFields"), itemSchema(o, "partitions"), resolve, record,
        record?.cluster || cluster || partitionCluster, data, update);
      readBody = partitionForm.read;
      return;
    }
    if (resource === "slurmdb/qos" && o.method === "POST" && qosNames && itemSchema(o, "qos").properties?.name) {
      $("#opName").textContent = record ? t("Edit QoS") + " · " + record.name : t("New QoS");
      $("#runOperation").textContent = t(record ? "Save changes" : "Create QoS");
      readQos = qosEditor($("#bodyFields"), itemSchema(o, "qos"), resolve, record, qosNames);
      return;
    }
    if (resource === "slurmdb/associations" && record) {
      const { account, cluster, user, partition, id, qos } = record;
      setBody(o, { associations: [{ account, cluster, user, partition, id, qos }] }, record);
      return;
    }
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
        const editable = node ? data : data.filter(canManageJob);
        for (const row of editable) list.append(new Option(row.name, String(row[key])));
        target.setAttribute("list", list.id);
        params.append(list);
        target.oninput = () => load(editable.find(row => String(row[key]) === target.value));
      }
      load(record);
      $("#runOperation").textContent = t("Save changes");
    } else setBody(o);
  }
}
function submittedJob(result) {
  const {job_id, step_id, job_submit_user_msg, warnings, meta, errors, ...more} = result;
  const id = String(job_id);
  const detail = findOp("GET", "job/{job_id}", "slurm");
  $("#bodyBlock").hidden = true;
  $("#params").replaceChildren();
  $("#runOperation").hidden = true;
  $("#opName").textContent = t("Job submitted");
  taskFeedback(t("Job ID") + " · " + id, "success");
  const view = $("#resultView");
  if (Object.keys(more).length) showResult(view, more);
  if (step_id != null && step_id !== "") view.prepend(el("p", t("Step ID") + " · " + step_id));
  if (job_submit_user_msg) view.prepend(el("p", job_submit_user_msg));
  for (const warning of warningMessages(warnings)) view.append(el("p", warning, "feedback"));
  if (detail) {
    const viewJob = actionButton("View job", () => {
      delete $("#taskDialog").dataset.changed;
      navigate("jobs");
      openDetailPage(detail, id);
    });
    viewJob.className = "primary";
    view.prepend(viewJob);
    viewJob.focus();
  }
  $("#taskScroll").scrollTop = 0;
}
$("#request").addEventListener("invalid", event => revealInput(event.target), true);
$("#request").onsubmit = (e) => {
  e.preventDefault();
  const o = selected;
  if (!o || $("#runOperation").disabled || $("#runOperation").hidden || $(".restore-qos[open], .association-qos[aria-busy=true]")) return;
  clearTaskError();
  taskFeedback("");
  let path = o.path,
    body, changes, note;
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
    if (readQos) ({ body, changes } = readQos());
    else if (!$("#bodyBlock").hidden) body = readBody();
    if (current === "associations" && body?.associations?.[0]?.qos && $(".association-qos"))
      note = t("Saving this list replaces inheritance and local rules with a fixed list.");
    if (partitionForm?.editing) note = t("Only the fields below will be sent. Omitted fields keep their current values.");
    validateRequest(o, query, body, reservationNames);
    if (!resolve(o.op.requestBody).required && body && typeof body === "object" && !Object.keys(body).length)
      body = undefined;
    if (resolve(o.op.requestBody).required && body === undefined)
      throw Error(t("Enter a request body"));
  } catch (err) {
    showTaskError(err);
    return;
  }
  if (query.size) path += queryString(o, query);
  const generation = dialogGeneration;
  const target = connection;
  const isActive = () => generation === dialogGeneration && connection === target && selected === o && $("#taskDialog").open;
  const execute = async () => {
    if (!isActive()) return;
    $("#runOperation").disabled = true;
    message("");
    try {
      if (partitionForm) {
        $("#taskScroll").inert = true;
        const list = findOp("GET", "partitions/", "slurm");
        if (list) {
          const all = list.params.some(p => p.name === "flags" && resolve(p.schema).enum?.includes("ALL"));
          const latest = await read(list.path + (all ? "?flags=ALL" : ""), target);
          if (!isActive()) return;
          partitionForm.verify(body, latest.partitions);
        }
      }
      const result = describe(o).confirm ? await call(path, o.method, body, target) : await read(path, target);
      if (isActive()) {
        if ($(".association-qos") && body?.associations && !result?.warnings?.length) {
          $("#taskDialog").dataset.changed = "yes";
          $("#taskDialog").close();
          return;
        }
        if (readQos && !result?.warnings?.length) {
          $("#taskDialog").close();
          await refreshAfterChange();
          return;
        }
        if (describe(o).confirm) $("#taskDialog").dataset.changed = "yes";
        if (partitionForm) {
          if (!result?.warnings?.length) {
            $("#taskDialog").close();
            return;
          }
          $("#bodyBlock").hidden = true;
          $("#runOperation").hidden = true;
        }
        if (resourcePath(o) === "slurm/job/submit" && result.job_id != null) {
          submittedJob(result);
          return;
        }
        taskFeedback(t("Operation completed"), "success");
        showResult($("#resultView"), result, false, o);
        $("#resultView").scrollIntoView({block: "nearest"});
      }
    } catch (err) {
      if (isActive()) {
        $("#taskScroll").inert = false;
        showTaskError(err);
      }
    } finally {
      if (isActive()) {
        $("#taskScroll").inert = false;
        $("#runOperation").disabled = false;
      }
    }
  };
  if (!describe(o).confirm) return execute();
  const parameters = $$("#params [data-key]").filter(i => i.value).map(i => [i.dataset.key, i.value]);
  const detail = body && $("#bodyFields").classList.contains("guided-fields")
    ? reviewRequest(body, parameters, (key, nested) => formLabel(resourcePath(o), key, t, nested))
    : reviewChanges(body, parameters, note, changes);
  confirmAction($("#opName").textContent, detail, undefined, execute);
};
const recordColumns = {
  reservations: ["name", "partition", "node_list", "start_time", "end_time"],
  licenses: ["LicenseName", "Total", "Used", "Free"],
  qos: ["name", "id", "description", "priority"],
  clusters: ["name", "nodes", "rpc_version"],
  wckeys: ["name", "user", "cluster"],
  instances: ["node_name", "cluster", "instance_id", "instance_type"],
  TRES: ["name", "type", "count"],
  jobs: ["job_id", "name", "user", "account", "partition", "qos", "state.current", "time.elapsed", "exit_code", "time.start"],
  shares: ["name", "type", "parent", "partition", "shares", "fairshare", "usage"],
};
function showRecords(parent, key, rows, operation) {
  const table=el("table"),head=el("tr"),body=el("tbody");
  const wrap=el("div",null,"overflow");
  const queueResult = key === "jobs" && operation?.path.startsWith("/slurm/");
  const base = queueResult ? jobColumns : recordColumns[key].map(k => [k, fieldLabel(k)]);
  const defaults = base.map(([name]) => name);
  const fields = tableFields(base, operation, key, rows);
  const listId = !operation || parent.closest("#resourceResult") ? `${current}/${key}` :
    `${current}/${operation.method}/${resourcePath(operation)}/${key}`;
  const view = listView(listId, defaults);
  const tools=el("div",null,"record-tools");
  const search=el("input"), filters=el("div",null,"record-filters");
  search.type="search"; search.placeholder=t("Search this list"); search.value=view.search;
  search.setAttribute("aria-label",t("Filter list"));
  const options = el("div");
  const searchBox = el("label", null, "searchbox");
  searchBox.append(uiIcon("search"), search);
  enhanceInput(search);
  const controls = el("div", null, "list-tools");
  controls.append(filters, options);
  const count = el("span", null, "record-count");
  count.setAttribute("role", "status");
  tools.append(searchBox, count, controls, el("div", null, "filter-chips"));
  const valueOf=(r,k)=>fieldValue(r,k);
  const filterControls = listTools(filters,options,fields,view,valueOf,paint,()=>{
    search.value=view.search="";
  });
  search.oninput = () => {
    view.search = search.value;
    saveTableView(view);
    paint();
  };
  table.createTHead().append(head);
  table.append(body); wrap.append(table); parent.append(tools,wrap);
  const qosList = current === "qos" && key === "qos" && parent.closest("#resourceResult");
  const saveReservation = current === "reservations" && key === "reservations" &&
    pageOperations(current).find(op => op.method === "POST" && resourcePath(op) === "slurm/reservation");
  const available = qosList ? pageOperations("qos") : [];
  const edit = available.find(op => op.method === "POST" && itemSchema(op, "qos").properties?.name);
  const remove = available.find(op => op.method === "DELETE" && op.path.includes("{"));
  const recordPage = createPager(wrap, paint);
  const pageDetail = pageDetailOperation();
  function paint() {
    if (listId === "history/jobs" && loadedHistory &&
        ((loadedHistory.mine && !view.priorJobUsers) ||
         (loadedHistory.skip && (view.selectedColumns?.has("steps") || view.filters.has("steps"))))) {
      navigate("history", "replace");
      return;
    }
    body.replaceChildren();
    const shown = renderedFields(fields, view);
    const keys = shown.map(([k]) => k);
    const query=view.search.toLowerCase().trim();
    const {rows: visible, filterRows} = matchingRows(rows, view, query, valueOf, row =>
      fields.some(([k]) => String(valueOf(row, k) ?? "").toLowerCase().includes(query)));
    listHeader(head, shown, view, paint, filterControls, filterRows);
    count.textContent = visible.length.toLocaleString(language) + t(" records");
    if(!visible.length) {
      const empty=body.insertRow().insertCell(); empty.colSpan=keys.length+1;
      empty.className = "empty-list";
      let message = current === "history" && key === "jobs" ? "No jobs in this time range." : "No records returned";
      if (rows.length || query || view.filters.size) message = "No matching records";
      if (!query && view.filters.size === 1 && onlyMyJobs(view, connection.access.username))
        message = "You have no jobs in this time range.";
      empty.textContent = t(message);
    }
    for(const record of recordPage(visible, view, query)) {
      const tr = el("tr");
      for (const k of keys) {
        const value = jobText(record, k);
        const cell = el("td");
        if (key === "jobs" && ["state.current", "job_state"].includes(k)) cell.append(stateBadge(value));
        else cell.textContent = value;
        tr.append(cell);
      }
      const td = el("td"),
        detail = el("tr"),
        cell = el("td");
      cell.colSpan = keys.length + 1;
      cell.className = "record-detail";
      detail.append(cell);
      detail.hidden = true;
      const toggle = actionButton("View", () => {
        detail.hidden = !detail.hidden;
        if (!detail.hidden && !cell.childElementCount)
          renderRecord(cell, key, record);
      });
      const detailId = key === "jobs" && ["jobs", "history"].includes(current) ? record.job_id
        : qosList || (key === current && ["clusters", "reservations"].includes(key)) ? record.name : null;
      const detailOp = detailId != null ? pageDetail : null;
      const attempt = key === "jobs" && current === "history" ? attemptKey(record) : undefined;
      td.append(detailOp ? recordDetailButton(detailOp, detailId, attempt) : toggle);
      if (qosList && record.name) {
        td.className = "qos-actions";
        if (edit) td.append(actionButton("Edit", () => choose(edit, record)));
        if (remove) {
          const deleteButton = actionButton("Delete", () => {
            choose(remove);
            const input = $("#params [data-location=path]");
            input.value = input.dataset.key === "id" ? record.id : record.name;
            input.readOnly = true;
          });
          deleteButton.className = "delete-qos";
          td.append(deleteButton);
        }
      } else if (parent.closest("#resourceResult")) {
        if (saveReservation && record.name) td.append(actionButton("Edit", () => choose(saveReservation, record)));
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
    fitColumns(table, shown, view, options);
  }
  paint();
}
function fieldLabel(key) {
  if (deepTranslation) return key.split(".").map(apiField).join(" · ");
  const names = {
    name: "Name",
    description: "Description",
    user: "User",
    account: "Account",
    cluster: "Cluster",
    job_id: "Job ID",
    with_assocs: "Include associations",
    with_coords: "Include coordinators",
    with_wckeys: "Include workload keys",
    with_deleted: "Include deleted records",
    "state.current": "State",
    "time.elapsed": "Time used",
    "time.start": "Start time",
    "time.end": "End time",
    "time.submission": "Submitted",
    "exit_code": "Exit code",
    "state.reason": "Reason",
    "parent": "Parent account",
    "shares": "Shares",
    "usage": "Usage",
    "effective_cpus": "Effective CPUs",
    "alloc_memory": "Allocated memory (MiB)",
    "cpu_load": "CPU load",
    fairshare: "Fair share",
    qos: "QoS",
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
function lastUpdateText(result) {
  if (!(isSlurmNumber(result.last_update) || typeof result.last_update === "number")) return "";
  const updated = fieldText(result, "last_update", language);
  return updated === "—" ? "" : t("Last update") + " · " + updated;
}
function showResult(target, result, recordDetails = false, operation) {
  target.replaceChildren();
  function display(parent, key, value, depth, isField = true) {
    const fieldName = isField ? apiField(key) : key;
    if (depth === 0 && key === "shares" && Array.isArray(value?.shares)) {
      showRecords(parent, key, value.shares, operation);
      for (const [name, detail] of Object.entries(value)) {
        if (name !== "shares") display(parent, name, detail, 0);
      }
      return;
    }
    if (recordDetails && depth === 0 && ["jobs", "nodes", "partitions", "reservations", "clusters", "qos", "accounts", "users"].includes(key) && Array.isArray(value)) {
      if (current === "history" && key === "jobs" && value.length > 1 && value.every(item => item?.job_id != null))
        return historyAttempts(parent, value);
      if (!value.length) parent.append(el("p", t("No records returned")));
      for (const item of value) {
        if (!item || typeof item !== "object") continue;
        if (value.length > 1) parent.append(el("h2", t(detailConfig().field) + " " + (key === "jobs" ? item.job_id : item.name)));
        const edit = key === "partitions" && current === "partitions"
          ? partitionEditButton(item, result.meta?.slurm?.cluster) : undefined;
        if (edit) edit.prepend(uiIcon("edit"));
        renderRecord(parent, key, item, edit);
      }
      return;
    }
    if (
      depth === 0 &&
      recordColumns[key] &&
      Array.isArray(value) &&
      value.every((r) => r && typeof r === "object")
    ) {
      showRecords(parent, key, value, operation);
      return;
    }
    if (isSlurmNumber(value)) {
      const number = scalar(value);
      value = number === Infinity ? t("Unlimited") : number;
    }
    if (value === null || typeof value !== "object") {
      const row = el("div", null, "detail-field");
      const heading = el("strong", fieldName);
      if (fieldName !== key) heading.title = key;
      row.append(heading, el("span", value ?? "—"));
      parent.append(row);
      return;
    }
    const box = el("details"),
      entries = Object.entries(value);
    const heading = el("summary", fieldName + (Array.isArray(value) ? " · " + entries.length : ""));
    if (fieldName !== key) heading.title = key;
    box.append(heading);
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
        display(box, title, v, depth + 1, !Array.isArray(value));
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
  if (current === "instances" && target.id === "resourceResult" && !result?.instances &&
      result?.warnings?.length && !result.errors?.length) {
    showRecords(target, "instances", [], operation);
  }
  for (const [k, v] of Object.entries(result || {})) {
    if (k === "warnings" || k === "meta" || (k === "errors" && !v?.length)) continue;
    if (k === "last_update" && (isSlurmNumber(v) || typeof v === "number")) {
      const updated = lastUpdateText(result);
      if (updated) target.append(el("small", updated, "hint last-update"));
      continue;
    }
    display(target, k, v, 0);
  }
  const empty = Boolean(target.querySelector("td.empty-list"));
  for (const warning of warningMessages(result?.warnings, empty))
    target.append(el("p", warning, "feedback"));
  if (!target.childElementCount) target.append(el("p", t("Operation completed")));
}
const suggestionSources = {
  partition: ["partitions", "slurm"],
  account: ["accounts", "slurmdb"],
  user: ["users", "slurmdb"],
  node: ["nodes", "slurm"],
  cluster: ["clusters", "slurmdb"],
  qos: ["qos", "slurmdb"],
  reservation: ["reservations", "slurm"],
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
  const show = () => {
    const sorted = Array.from(values).sort();
    let last;
    const render = () => {
      const prefix = input.dataset.list ? listPrefix(input.value, input.dataset.list === "hosts") : "";
      if (prefix === last) return;
      last = prefix;
      if (prefix == null) list.replaceChildren();
      else list.replaceChildren(...sorted.map(v => new Option(v, prefix + v)));
    };
    if (input.dataset.list) input.oninput = render;
    render();
  };
  if (input.id === "search") {
    for (const row of data) cells(row).forEach(add);
    show();
    return;
  }
  if (!target) return;
  const [resource, group] = suggestionSources[key];
  const name = key === "job_id" ? key : "name";
  for (const row of data) {
    if (key === "job_id" && current === "jobs" && selected && describe(selected).confirm && !canManageJob(row)) continue;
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
      values: lists.list(target, op, "initial").then(result =>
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
  if (input === intervalInput || input.closest(".clear-field") || input.readOnly ||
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
  const field = input.dataset.suggest || input.dataset.jobField || input.dataset.key || input.closest("fieldset")?.dataset.field || "";
  const key = ({users: "user", accounts: "account", node_list: "node", allowed_partitions: "partition",
    required_nodes: "node", excluded_nodes: "node"})[field] || field.replace(/_name$/, "");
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

migrateProfile();
applyPreferences();
disconnect();
const settings = await client.settings();
if (settings?.desktop) {
  const runtime = import("/wails/runtime.js");
  document.addEventListener("click", event => {
    const anchor = event.target.closest('a[target="_blank"]');
    if (!anchor || !["http:", "https:"].includes(anchor.protocol)) return;
    event.preventDefault();
    runtime.then(({ Browser }) => Browser.OpenURL(anchor.href)).catch(error => message(error.message, "error"));
  });
}
if (settings?.version) $("#panelVersion").textContent = settings.version;
forwarding = settings?.forwarding === true;
preset = settings?.endpoint || "";
let invalidPreset = false;
if (link.has("endpoint")) {
  try {
    preset = normalize(link.get("endpoint"));
  } catch {
    preset = "";
    invalidPreset = true;
  }
}
async function startSession() {
  settingsReady = true;
  if (pendingLink) {
    openConnectionLink(pendingLink);
    pendingLink = null;
    return;
  }
  const savedProfiles = profiles();
  const initialEndpoint = link.has("endpoint") ? preset :
    savedProfiles.find(profile => profile.rememberAddress)?.endpoint || preset;
  const matching = savedProfiles.filter(profile => profile.endpoint === initialEndpoint);
  loadProfile(matching.length === 1 ? matching[0] : {endpoint: initialEndpoint});
  if (link.has("version")) $("#connectVersion").value = link.get("version");
  updateMode();
  if (invalidPreset) message(t("Invalid endpoint in link"));
  const showSettings = location.hash === "#/settings";
  const showProfiles = location.hash === "#/profiles";
  const startHome = location.hash === "#/home" || (!location.hash && !link.has("endpoint") && !link.has("version") && (!requestedPage || requestedPage === "home"));
  await restoreSession(readRoute(location.hash, pages),
    startHome && !link.has("endpoint") && !link.has("version"));
  if (showSettings) openSettings(false);
  else if (showProfiles) openProfiles(false);
  else if (startHome && !connection && !$("#loginFeedback").textContent) navigate("home", "replace");
}
try {
  await startSession();
} finally {
  delete document.body.dataset.starting;
}
