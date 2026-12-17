import { scalar } from "../components/table-fields.js";

const defaultRange = "48h";
export const periods = new Map([
  ["quarter", ["Last 15 minutes", 900]],
  ["hour", ["Last hour", 3600]],
  ["six", ["Last 6 hours", 21600]],
  ["day", ["Last 24 hours", 86400]],
  ["48h", ["Last 48 hours", 172800]],
  ["week", ["Last 7 days", 604800]],
  ["default", ["Cluster default", 0]],
]);

export function validRange(range = defaultRange) {
  if (periods.has(range)) return range;
  if (Number.isSafeInteger(range?.start) && Number.isSafeInteger(range?.end) &&
      range.start >= 0 && range.start < range.end && range.end < 253402300800) {
    return {start: range.start, end: range.end};
  }
  return "default";
}

export function pastRange(range, now = Math.floor(Date.now() / 1000)) {
  return typeof validRange(range) === "object" && range.end <= now;
}

// A requeue can produce several accounting records for a single job ID.
export function attemptKey(row) {
  return JSON.stringify([row.cluster, row.job_id, row.time?.submission, scalar(row.array?.task_id)]);
}

export function rangeBounds(range, now) {
  if (typeof range === "object") return range;
  const seconds = periods.get(range)[1] || periods.get(defaultRange)[1];
  return {start: now - seconds, end: now};
}

function rangeParams(range, now) {
  if (range === "default") return new URLSearchParams();
  const {start, end} = rangeBounds(range, now);
  return new URLSearchParams({start_time: start, end_time: end});
}

export function historyPath(path, value, now = Math.floor(Date.now() / 1000)) {
  const params = rangeParams(validRange(value), now);
  return params.size ? path + "?" + params : path;
}

export const historyFields = {
  step: "Job ID", users: "User", account: "Account", partition: "Partition",
  job_name: "Job name", node: "Node", qos: "QoS", exit_code: "Exit code",
  state: "State", groups: "Group", cluster: "Cluster", reservation: "Reservation",
  wckey: "Workload key", reason: "Reason",
};

export const states = {
  COMPLETED: "Completed", FAILED: "Failed", CANCELLED: "Cancelled", TIMEOUT: "Timed out",
  OUT_OF_MEMORY: "Out of memory", RUNNING: "Running", PENDING: "Pending",
  NODE_FAIL: "Node failure", PREEMPTED: "Preempted", SUSPENDED: "Suspended",
  BOOT_FAIL: "Boot failure", DEADLINE: "Deadline missed",
};

export function supports(op, key) {
  return op.params.some(p => p.in === "query" && p.name === key);
}

export function parseHistoryValues(key, text) {
  // A hostlist can contain commas inside brackets, e.g. gpu[01,04-08].
  const parts = key === "node" ? [text] : text.split(/[,，]/);
  return [...new Set(parts.map(value => value.trim()).filter(Boolean))];
}

export function invalidHistoryValue(key, values) {
  if (key === "step" && values.some(v => !/^[1-9]\d*(?:_\d+)?$/.test(v)))
    return "Enter numeric job IDs or array tasks such as 123_4.";
  if (key === "exit_code" && values.some(v => !/^\d+$/.test(v)))
    return "Enter non-negative exit codes.";
  if (key === "state" && values.some(v => !Object.hasOwn(states, v))) return "Invalid job state.";
}

// Rebuild from the known fields for this API version. Never pass arbitrary
// saved parameters (e.g. show_job_environment) to slurmdbd.
export function historyFilters(op, saved) {
  const result = {};
  for (const key of Object.keys(historyFields)) {
    if (!supports(op, key)) continue;
    const values = saved?.[key];
    if (Array.isArray(values) && values.length && values.every(v => typeof v === "string" && v.trim()) &&
        !invalidHistoryValue(key, values)) result[key] = values;
  }
  return result;
}

export function historyQuery(op, view, {username, details, qos = [], now = Math.floor(Date.now() / 1000)}) {
  const range = validRange(view.historyRange);
  const filters = historyFilters(op, view.historyFilters);
  const mine = Boolean(username && view.priorJobUsers && supports(op, "users"));
  if (mine) filters.users = [username];
  const columns = view.selectedColumns || view.visible;
  const skip = Boolean(details && ["skip_steps", "show_duplicates", "disable_truncate_usage_time"].every(key => supports(op, key)) &&
    !columns?.has("steps") && !view.filters?.has("steps") && view.sort !== "steps");
  const params = rangeParams(range, now);
  if (skip) {
    params.set("skip_steps", "true");
    // Setting any job flag replaces Slurm's defaults. Keep previous attempts
    // of requeued jobs and the full runtime outside the requested window.
    params.set("show_duplicates", "true");
    params.set("disable_truncate_usage_time", "true");
  }
  for (const [key, values] of Object.entries(filters)) {
    // Slurm versions that advertise numeric exit_code as a string ignore it.
    if (key === "exit_code") continue;
    let query = values;
    if (key === "qos") {
      // slurmdbd expects numeric QoS IDs despite advertising names. Users who
      // cannot list QoS policies can still filter by name in the returned rows.
      query = values.map(name => qos.find(row => row.name === name)?.id);
      if (!query.every(Number.isSafeInteger)) continue;
    }
    // Repeated parameters work on versions that reject a comma-separated list.
    for (const value of query) params.append(key, value);
  }
  const key = JSON.stringify([range, filters, skip, params.getAll("qos")]);
  return {key, path: op.path + (params.size ? "?" + params : ""), filters, skip, mine};
}

export function filterHistory(result, filters) {
  // The accounting API may accept a parameter but still return unrelated rows.
  // In particular, state can match a state occupied earlier in the window.
  const entries = Object.entries(filters).filter(([key]) => !["node", "step"].includes(key));
  if (!entries.length || !Array.isArray(result.jobs)) return result;
  const jobs = result.jobs.filter(row => entries.every(([key, values]) => {
    if (key === "state") return values.some(value => row.state?.current?.includes(value));
    if (key === "exit_code") {
      const code = scalar(row.exit_code?.return_code ?? row.exit_code);
      return code != null && values.some(value => Number(value) === Number(code));
    }
    const value = key === "job_name" ? row.name : key === "users" ? row.user :
      key === "groups" ? row.group : key === "reason" ? row.state?.reason :
      key === "reservation" ? row.reservation?.name ?? row.reservation :
      key === "wckey" ? row.wckey?.wckey ?? row.wckey : row[key];
    return values.includes(value);
  }));
  return jobs.length === result.jobs.length ? result : {...result, jobs};
}
