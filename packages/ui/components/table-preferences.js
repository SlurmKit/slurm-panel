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

export function createTableView(defaults, storageKey) {
  const view = {storageKey, filters: new Map(), visible: new Set(defaults), sort: "", direction: 1, search: ""};
  if (!storageKey) return view;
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
    if (typeof saved.sort === "string") view.sort = saved.sort;
    if (saved.direction === -1) view.direction = -1;
    if ([25, 50, 100].includes(saved.pageSize)) view.pageSize = saved.pageSize;
    if (typeof saved.search === "string") view.search = saved.search;
    if (storageKey.endsWith(".history/jobs")) view.historyRange = saved.historyRange;
    if (migrate) saveTableView(view);
  } catch {
    // Keep the in-memory view usable when storage is disabled or malformed.
  }
  return view;
}

export function saveTableView(view) {
  if (!view.storageKey) return;
  try {
    localStorage.setItem(view.storageKey, JSON.stringify({
      columns: view.selectedColumns && [...view.selectedColumns],
      stableFilters: true,
      filters: Object.fromEntries(view.filters),
      sort: view.sort,
      direction: view.direction,
      pageSize: view.pageSize,
      historyRange: view.historyRange,
      search: view.search,
    }));
  } catch {
    // The active tab still retains its choices.
  }
}
