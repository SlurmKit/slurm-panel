import { t } from "../i18n/index.js";

// NUL cannot occur in a Slurm user or partition name.
export const accountLevel = "\0account";
export const allPartitions = "\0all-partitions";

export function filterLabel(value) {
  if (value === accountLevel) return t("Account level");
  if (value === allPartitions) return t("All partitions");
  return value;
}

function migrateAssociationFilter(key, value) {
  if (key === "user" && ["Account level", "账户级"].includes(value)) return accountLevel;
  if (key === "partition" && ["All partitions", "所有分区"].includes(value)) return allPartitions;
  return value;
}

// Use a separate namespace for every cluster and credential, including unsaved logins.
export async function tableScope(profile) {
  if (globalThis.crypto?.subtle && profile.token) {
    const input = new TextEncoder().encode(JSON.stringify([profile.endpoint, profile.token]));
    const hash = await crypto.subtle.digest("SHA-256", input);
    const id = Array.from(new Uint8Array(hash, 0, 16), byte => byte.toString(16).padStart(2, "0")).join("");
    return `slurm-panel.tables.${id}.`;
  }
  return `slurm-panel.tables.${profile.cluster}.${profile.key}.`;
}

// Keep only explicit exclusions. Newly reported GRES should appear automatically.
export function createGresVisibility(scope) {
  const key = scope + "home/gres";
  const hidden = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(saved)) {
      for (const name of saved) if (typeof name === "string") hidden.add(name);
    }
  } catch {
    // Use the default view when storage is unavailable or malformed.
  }
  function save() {
    try {
      if (hidden.size) localStorage.setItem(key, JSON.stringify([...hidden]));
      else localStorage.removeItem(key);
    } catch {
      // Keep the selection for the current connection.
    }
  }
  return {
    visible: name => !hidden.has(name),
    set(name, visible) {
      if (visible) hidden.delete(name);
      else hidden.add(name);
      save();
    },
    only(name, names) {
      for (const other of names) hidden.add(other);
      hidden.delete(name);
      save();
    },
    showAll() {
      hidden.clear();
      save();
    },
  };
}

export function clearTableFilters(view) {
  delete view.priorJobUsers;
  view.filters.clear();
}

export function setTableFilter(view, key, values) {
  if (key === view.jobOwnerKey) {
    // Applying an unchanged selection should keep the previous users available.
    if (values.length === 1 && onlyMyJobs(view, values[0])) return;
    delete view.priorJobUsers;
  }
  if (values.length) view.filters.set(key, values);
  else view.filters.delete(key);
}

export function onlyMyJobs(view, username) {
  const users = view.filters.get(view.jobOwnerKey);
  return Boolean(username && users?.length === 1 && users[0] === username);
}

export function setOnlyMyJobs(view, username, enabled) {
  const key = view.jobOwnerKey;
  if (!key || !username || onlyMyJobs(view, username) === enabled) return;
  if (enabled) {
    view.priorJobUsers = view.filters.get(key) || [];
    view.filters.set(key, [username]);
  } else {
    setTableFilter(view, key, view.priorJobUsers || []);
  }
}

export function createTableView(defaults, storageKey, username) {
  const view = {storageKey, filters: new Map(), visible: new Set(defaults), sort: "", direction: 1, search: ""};
  if (!storageKey) return view;
  // Controller jobs and accounting records name the same owner differently.
  const history = storageKey.endsWith(".history/jobs");
  const queue = storageKey.endsWith(".jobs");
  if (history) view.jobOwnerKey = "user";
  else if (queue) {
    view.jobOwnerKey = "user_name";
    view.autoRefresh = true;
  }
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (!saved) return view;
    if (Array.isArray(saved.columns)) {
      view.selectedColumns = new Set([defaults[0], ...saved.columns.filter(key => typeof key === "string")]);
    }
    const migrate = storageKey.endsWith(".associations") && !saved.stableFilters;
    for (const [key, values] of Object.entries(saved.filters || {})) {
      if (Array.isArray(values) && values.length && values.every(value => typeof value === "string")) {
        view.filters.set(key, migrate ? [...new Set(values.map(value => migrateAssociationFilter(key, value)))] : values);
      }
    }
    if (saved.myJobsOnly === true) setOnlyMyJobs(view, username, true);
    if (queue && saved.autoRefresh === false) view.autoRefresh = false;
    if (typeof saved.sort === "string") view.sort = saved.sort;
    if (saved.direction === -1) view.direction = -1;
    if ([25, 50, 100].includes(saved.pageSize)) view.pageSize = saved.pageSize;
    if (typeof saved.search === "string") view.search = saved.search;
    if (history) {
      view.historyRange = saved.historyRange;
      view.historyFilters = saved.historyFilters;
    }
    if (migrate) saveTableView(view);
  } catch {
    // Keep the in-memory view usable when storage is disabled or malformed.
  }
  return view;
}

export function saveTableView(view) {
  if (!view.storageKey) return;
  try {
    // Resolve the shortcut against the current login when the view is restored.
    const filters = Object.fromEntries(view.filters);
    if (view.priorJobUsers) filters[view.jobOwnerKey] = view.priorJobUsers.length ? view.priorJobUsers : undefined;
    localStorage.setItem(view.storageKey, JSON.stringify({
      columns: view.selectedColumns && [...view.selectedColumns],
      stableFilters: true,
      filters,
      myJobsOnly: view.priorJobUsers ? true : undefined,
      autoRefresh: view.autoRefresh,
      sort: view.sort,
      direction: view.direction,
      pageSize: view.pageSize,
      historyRange: view.historyRange,
      historyFilters: view.historyFilters,
      search: view.search,
    }));
  } catch {
    // The active tab still retains its choices.
  }
}
