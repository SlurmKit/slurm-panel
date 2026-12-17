import { t } from "../i18n/index.js";

// The partition GET and POST schemas share partition_info. It includes
// controller counters and deprecated aliases that are not update parameters.
const sections = [
  ["", [
    ["qos.allowed", "Allowed QoS", "csv", "qos"],
    ["qos.deny", "Denied QoS", "csv", "qos"],
    ["qos.assigned", "Partition QoS", "text", "qos"],
    ["partition.state", "Partition state", "state"],
    ["nodes.configured", "Node list", "hosts", "node"],
    ["defaults.time", "Default time", "duration"],
    ["maximums.time", "Maximum time", "duration"],
  ]],
  ["Access and placement", [
    ["accounts.allowed", "Allowed accounts", "csv", "account"],
    ["accounts.deny", "Denied accounts", "csv", "account"],
    ["groups.allowed", "Allowed groups", "csv"],
    ["nodes.allowed_allocation", "Submission nodes", "hosts", "node"],
    ["node_sets", "Node sets", "csv"],
    ["alternate", "Alternate partition", "text", "partition"],
    ["topology", "Topology", "text"],
  ]],
  ["Scheduling", [
    ["partition.exclusive", "Exclusive mode", "exclusive"],
    ["partition.oversubscribe", "Oversubscribe", "text"],
    ["priority.tier", "Priority tier", "number"],
    ["priority.job_factor", "Job priority factor", "number"],
    ["grace_time", "Grace time (seconds)", "number"],
    ["maximums.over_time_limit", "Overtime limit", "duration"],
    ["preempt_mode", "Preemption mode", "choices"],
    ["cpus.task_binding", "CPU binding", "choices"],
    ["defaults.job", "Job defaults", "text"],
    ["tres.billing_weights", "TRES billing weights", "text"],
    ["flags", "Flags", "flags"],
  ]],
  ["Resource limits", [
    ["minimums.nodes", "Minimum nodes", "number"],
    ["maximums.nodes", "Maximum nodes", "number"],
    ["maximums.cpus_per_node", "Max CPUs per node", "number"],
    ["maximums.cpus_per_socket", "Max CPUs per socket", "number"],
    ["defaults.partition_memory_per_cpu", "Default memory per CPU", "memory"],
    ["defaults.partition_memory_per_node", "Default memory per node", "memory"],
    ["maximums.partition_memory_per_cpu", "Max memory per CPU", "memory"],
    ["maximums.partition_memory_per_node", "Max memory per node", "memory"],
  ]],
];

function propertyAt(schema, path, resolve) {
  for (const key of path.split(".")) {
    const definition = schema.properties?.[key];
    if (!definition || definition.readOnly) return;
    schema = resolve(definition);
    if (schema.readOnly || /read[ -]only/i.test(definition.description || schema.description)) return;
  }
  return schema;
}

export function partitionFields(schema, resolve) {
  const fields = [];
  for (const [section, entries] of sections) {
    for (const [path, label, kind, suggest] of entries) {
      const property = propertyAt(schema, path, resolve);
      if (!property) continue;
      const options = property.items ? resolve(property.items).enum : property.enum;
      const numeric = ["number", "duration", "memory"].includes(kind);
      if (numeric && !property.properties?.number && !["integer", "number"].includes(property.type)) continue;
      if (["state", "choices", "flags"].includes(kind) && !options?.length) continue;
      fields.push({section, path, label, kind, suggest, property, options});
    }
  }
  return fields;
}

export function partitionValue(record, path) {
  return path.split(".").reduce((row, key) => row?.[key], record);
}

// slurmctld represents an unrestricted allow list as an empty string.
// A deny list still restricts access, so don't label that case as ALL.
export function partitionAllowList(group) {
  return group?.allowed === "" && group.deny === "" ? "ALL" : group?.allowed;
}

function comparable(value) {
  if (value?.infinite) return Infinity;
  if (value?.set === false) return undefined;
  if (value?.set === true) return value.number;
  return Array.isArray(value) ? JSON.stringify([...value].sort()) : value;
}

// The flag API takes an operation for each bit, e.g. HIDDEN_CLEAR.
// Sending all currently set flags would change unrelated settings.
function partitionFlags(options, original, checked) {
  const operations = [];
  for (const flag of options) {
    if (flag.endsWith("_CLEAR")) continue;
    const before = original.includes(flag);
    if (checked.includes(flag) === before) continue;
    if (!before) operations.push(flag);
    else if (options.includes(flag + "_CLEAR")) operations.push(flag + "_CLEAR");
  }
  return operations.length ? operations : undefined;
}

export function partitionChange(field, current, next, clear = false) {
  if (clear) {
    if (field.kind === "choices" && current?.length) return [];
    if (["text", "csv", "hosts"].includes(field.kind) && current) return "";
    return;
  }
  if (next == null) return;
  if (field.kind === "flags") return partitionFlags(field.options, current || [], next);
  if (typeof next === "string") next = next.trim();
  if (next === "" || (Array.isArray(next) && !next.length)) return;
  return comparable(current) === comparable(next) ? undefined : next;
}

// Build the payload from a fixed identity and the selected leaves only.
// In particular, never merge an entire GET record or a partially edited parent.
export function partitionItem(record, name, changes, includeCluster) {
  const item = { name: record?.name ?? name.trim() };
  if (!item.name) throw Error(t("Enter a partition name."));
  if (!record && item.name.toLowerCase() === "default")
    throw Error(t("DEFAULT changes the partition defaults. Choose another name."));
  if (includeCluster && record?.cluster?.trim()) item.cluster = record.cluster;
  let changed = false;
  for (const [path, value] of changes) {
    if (value === undefined) continue;
    const keys = path.split(".");
    let parent = item;
    for (const key of keys.slice(0, -1)) parent = parent[key] ??= {};
    parent[keys.at(-1)] = value;
    changed = true;
  }
  if (record && !changed) throw Error(t("No changes to save"));
  return item;
}

// Slurm uses one create-or-update endpoint. Check the intended mode again
// just before sending so a deleted partition is not silently recreated.
export function checkPartitionTarget(record, item, rows, fields) {
  if (!Array.isArray(rows)) throw Error(t("The response does not match the API schema."));
  const found = rows.find(row => row.name === item.name);
  if (!record) {
    if (found) throw Error(item.name + " · " + t("Partition already exists. Use Edit partition instead."));
    return;
  }
  if (!found || found.name !== record.name || (record.cluster && found.cluster && found.cluster !== record.cluster))
    throw Error(item.name + " · " + t("Partition no longer available. Refresh the list and try again."));
  for (const {path} of fields) {
    if (partitionValue(item, path) === undefined) continue;
    if (comparable(partitionValue(found, path)) !== comparable(partitionValue(record, path)))
      throw Error(path + " · " + t("The current value has changed. Reopen the partition to review it."));
  }
}
