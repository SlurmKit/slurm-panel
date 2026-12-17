import { resolveSchema } from "../slurm/openapi.js";

// Queue format codes are case-sensitive. Only map fields with equivalent semantics.
export const queueFormats = {
  queue_id: "%i JobID", reason_list: "%R ReasonList", min_memory: "%m MinMemory",
  account: "%a Account", job_id: "%A", batch_host: "%B BatchHost",
  minimum_cpus_per_node: "%c MinCPUs", cpus: "%C NumCPUs", node_count: "%D NumNodes",
  minimum_tmp_disk_per_node: "%d MinTmpDisk", end_time: "%e EndTime", dependency: "%E Dependency",
  features: "%f Feature", array_job_id: "%F ArrayJobId", group_name: "%g GroupName", group_id: "%G GroupId",
  sockets_per_node: "%H Sockets", cores_per_socket: "%I Cores", name: "%j Name",
  threads_per_core: "%J Threads", comment: "%k Comment", array_task_id: "%K ArrayTaskId",
  time_limit: "%l TimeLimit", time_left: "%L TimeLeft", time_used: "%M TimeUsed",
  required_nodes: "%n ReqNodes", nodes: "%N NodeList", command: "%o Command", contiguous: "%O Contiguous",
  partition: "%P Partition", qos: "%q QOS", priority: "%Q PriorityLong", state_reason: "%r Reason",
  start_time: "%S StartTime", job_state: "%T State", user_name: "%u UserName", user_id: "%U UserId",
  resv_name: "%v Reservation", submit_time: "%V SubmitTime", wckey: "%w WCKey", licenses: "%W Licenses",
  excluded_nodes: "%x ExcNodes", nice: "%y Nice", scheduled_nodes: "%Y SchedNodes",
  current_working_directory: "%Z WorkDir", tasks: "NumTasks", tres_alloc_str: "tres-alloc",
  standard_input: "StdIn", standard_output: "StdOut", standard_error: "StdErr",
  association_id: "AssocId", last_sched_evaluation: "LastSchedEval", cpus_per_task: "CPUsPerTask",
};

export function discoverFields(document, operation, key, rows) {
  const resolve = schema => resolveSchema(schema, document);
  const response = resolve(operation?.op.responses?.[200]);
  const root = resolve(response.content?.["application/json"]?.schema);
  const collection = resolve(root.properties?.[key]);
  const array = key === "shares" && collection.properties?.shares ? resolve(collection.properties.shares) : collection;
  const item = resolve(array.items);
  const keys = new Set();
  function visit(schema, path, ancestors) {
    const properties = schema.properties;
    if (!properties || (properties.number && properties.set)) {
      keys.add(path);
      return;
    }
    if (ancestors.includes(schema)) return;
    for (const [name, child] of Object.entries(properties)) {
      visit(resolve(child), `${path}.${name}`, [...ancestors, schema]);
    }
  }
  for (const [name, child] of Object.entries(item.properties || {})) visit(resolve(child), name, []);
  // Plugins can return fields missing from their schema, including older API versions.
  const known = new Set(Object.keys(item.properties || {}));
  for (const row of rows) {
    for (const name of Object.keys(row)) if (!known.has(name)) keys.add(name);
  }
  return [...keys].sort();
}

export function scalar(value) {
  if (value == null || value === "") return null;
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.map(entry => {
      if (entry?.type && entry.count != null) {
        const name = entry.name ? `${entry.type}/${entry.name}` : entry.type;
        const count = scalar(entry.count);
        return count == null || count === -2 ? null : `${name}=${count === Infinity ? "∞" : count}`;
      }
      if (entry?.name && entry.value != null) {
        const count = scalar(entry.value);
        return count == null ? null : `${entry.name}=${count === Infinity ? "∞" : count}`;
      }
      return scalar(entry);
    }).filter(v => v != null).join(", ") || null;
  }
  if (isSlurmNumber(value)) {
    if (value.infinite) return Infinity;
    return value.set === false ? null : value.number ?? null;
  }
  return JSON.stringify(value);
}

export function isSlurmNumber(value) {
  return value != null && typeof value === "object" &&
    (value.set === false || value.infinite === true ||
      (Object.hasOwn(value, "number") && (typeof value.set === "boolean" || typeof value.infinite === "boolean"))) &&
    Object.keys(value).every(key => ["set", "number", "infinite"].includes(key));
}

function elapsed(row) {
  const start = scalar(row.start_time);
  const states = row.job_state || [];
  if (states.includes("PENDING")) return 0;
  if (!start) return null;
  const before = scalar(row.pre_sus_time) || 0;
  if (states.includes("SUSPENDED")) return before;
  const end = states.includes("RUNNING") ? Math.floor(Date.now() / 1000) : scalar(row.end_time);
  if (!end) return null;
  const resumed = scalar(row.suspend_time);
  return Math.max(0, resumed ? before + end - resumed : end - start);
}

export const timestamps = new Set(["start_time", "submit_time", "end_time", "eligible_time", "accrue_time",
  "deadline", "last_sched_evaluation", "preempt_time", "preemptable_time", "boot_time", "slurmd_start_time",
  "begin_time", "last_update", "last_busy", "reason_changed_at", "tls_cert_last_renewal",
  "time.eligible", "time.start", "time.end", "time.submission"]);

export function fieldValue(row, key) {
  if (key === "queue_id") {
    const array = scalar(row.array_job_id);
    const task = scalar(row.array_task_id);
    if (array && row.array_task_string) return `${array}_[${row.array_task_string}]`;
    if (array && task != null) return `${array}_${task}`;
    const leader = scalar(row.het_job_id);
    const offset = scalar(row.het_job_offset);
    return leader && offset != null ? `${leader}+${offset}` : row.job_id;
  }
  if (key === "reason_list") {
    const reason = row.state_description || fieldValue(row, "state_reason");
    const states = row.job_state || [];
    if (reason && !states.includes("RUNNING") && !states.includes("COMPLETED")) return `(${reason})`;
    return scalar(row.nodes);
  }
  if (key === "min_memory") return scalar(row.memory_per_cpu) ?? scalar(row.memory_per_node);
  if (key === "fairshare" && row.fairshare?.factor != null) return scalar(row.fairshare.factor);
  if (key === "exit_code" && row.exit_code && typeof row.exit_code === "object") {
    const code = scalar(row.exit_code.return_code);
    const signal = scalar(row.exit_code.signal?.id);
    if (code != null || signal != null) return `${code ?? "—"}:${signal ?? 0}`;
    return scalar(row.exit_code.status);
  }
  if (key === "time_used") return elapsed(row);
  if (key === "time_left") {
    const limit = scalar(row.time_limit);
    const used = elapsed(row);
    return limit == null || used == null ? null : Math.max(0, limit * 60 - used);
  }
  const value = scalar(key.includes(".") ? key.split(".").reduce((obj, name) => obj?.[name], row) : row[key]);
  if (["state_reason", "state.reason"].includes(key) && value === "None") return null;
  if (timestamps.has(key) && !value) return null;
  return value;
}

export function fieldText(row, key, language) {
  return formatValue(key, fieldValue(row, key), language);
}

export function formatValue(key, value, language) {
  if (value == null) return "—";
  if (value === Infinity) return "∞";
  if (timestamps.has(key) && typeof value === "number") {
    const date = new Date(value * 1000);
    return Number.isFinite(date.getTime()) ? date.toLocaleString(language) : String(value);
  }
  // Slurm transmits the OS load average in hundredths.
  if (key === "cpu_load" && Number.isInteger(value)) return (value / 100).toFixed(2);
  if (["time_used", "time_left", "time.elapsed"].includes(key) && typeof value === "number") {
    const days = Math.floor(value / 86400);
    const clock = [Math.floor(value / 3600) % 24, Math.floor(value / 60) % 60, value % 60];
    return (days ? `${days}-` : "") + clock.map(n => String(n).padStart(2, "0")).join(":");
  }
  return value;
}

export const unspecified = "\0unspecified";
const hostFields = new Set(["nodes", "node_list", "nodes.configured", "required_nodes", "excluded_nodes", "scheduled_nodes", "reason_list"]);
const listFields = new Set(["partition", "partitions", "job_state", "state", "state.current", "features", "flags",
  "qos", "qos.allowed", "qos.deny", "users", "accounts", "administrator_level", "licenses", "tres_alloc_str", "tres_req_str"]);

// Split only outside brackets. Bound the Cartesian product before allocating names.
function hostNames(text) {
  const names = [];
  const limit = Math.min(16384, Math.floor(4000000 / text.length));
  const groups = text.match(/(?:[^,\[\]]+|\[[^\[\]]*\])+/g) || [];
  if (groups.join(",") !== text) return [text];
  for (const group of groups) {
    let prefixes = [""];
    const parts = group.trim().split(/\[([^\]]*)\]/);
    for (let i = 1; i < parts.length; i += 2) {
      const next = [];
      for (const range of parts[i].split(",")) {
        const match = /^(\d+)(?:-(\d+))?$/.exec(range);
        if (!match) return [text];
        const first = Number(match[1]), last = Number(match[2] ?? match[1]);
        if (!Number.isSafeInteger(last) || first > last ||
            names.length + next.length + prefixes.length * (last - first + 1) > limit) return [text];
        for (const prefix of prefixes) {
          for (let n = first; n <= last; n++) next.push(prefix + parts[i - 1] + String(n).padStart(match[1].length, "0"));
        }
      }
      prefixes = next;
    }
    for (const prefix of prefixes) names.push(prefix + parts.at(-1));
  }
  return names;
}

export function filterValues(key, value, row) {
  const text = String(value ?? "").trim();
  if (!text || text === "—") return [unspecified];
  if (hostFields.has(key) && !text.startsWith("(")) return hostNames(text);
  if (listFields.has(key)) return text.split(",").map(item => item.trim()).filter(Boolean);
  const raw = key.split(".").reduce((obj, name) => obj?.[name], row);
  if (Array.isArray(raw)) return raw.map(scalar).filter(item => item != null).map(String);
  // Live counters change between opening the menu and applying a selection.
  if (["time_used", "time_left"].includes(key) && Number.isFinite(value)) {
    if (value === 0) return ["00:00:00"];
    if (value < 60) return ["< 00:01:00"];
    if (value < 3600) return ["00:01:00 – < 01:00:00"];
    if (value < 86400) return ["01:00:00 – < 1-00:00:00"];
    return ["≥ 1-00:00:00"];
  }
  return [text];
}

export function matchesFilters(view, row, valueOf, except) {
  for (const [key, selected] of view.filters) {
    if (key === except) continue;
    if (!filterValues(key, valueOf(row, key), row).some(value => selected.includes(value))) return false;
  }
  return true;
}

export function filterText(key, value, language) {
  if (value === "Infinity") return "∞";
  if ((timestamps.has(key) || key === "time.elapsed" || key === "cpu_load") && Number.isFinite(Number(value))) {
    return formatValue(key, Number(value), language);
  }
  return value;
}
