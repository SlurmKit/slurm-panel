import { apiField, language, t } from "../i18n/index.js";
import { reasonHint } from "../slurm/diagnostics.js";
import { partitionAllowList } from "../slurm/partitions.js";
import { el } from "./elements.js";
import { fieldText, fieldValue, formatValue, isSlurmNumber, scalar, timestamps } from "./table-fields.js";

export function stateBadge(value) {
  const badge = el("span", value, "state");
  const flags = String(value).split(/[,\s+]+/);
  badge.dataset.state = flags.find(flag => [
    "DOWN", "DRAIN", "DRAINING", "DRAINED", "FAIL", "FAILING", "NOT_RESPONDING",
    "FAILED", "NODE_FAIL", "OUT_OF_MEMORY", "TIMEOUT", "LAUNCH_FAILED", "BOOT_FAIL",
  ].includes(flag)) || flags[0];
  return badge;
}

function memory(value) {
  if (!Number.isFinite(value)) return value;
  if (value < 1024) return value + " MiB";
  return (value / 1024).toLocaleString(language, {maximumFractionDigits: 2}) + " GiB";
}

function timeLimit(minutes) {
  if (minutes === Infinity) return t("Unlimited");
  if (Number.isFinite(minutes)) return formatValue("time.elapsed", minutes * 60, language);
  return minutes;
}

function facts(parent, items) {
  const list = el("dl", null, "record-facts");
  for (const [label, value] of items) {
    if (value == null || value === "" || value === "—") continue;
    const pair = el("div");
    pair.append(el("dt", t(label)), el("dd", value === Infinity ? t("Unlimited") : value));
    list.append(pair);
  }
  if (list.childElementCount) parent.append(list);
}

function infoTable(title, labels, entries) {
  const section = el("div", null, "record-section");
  const wrap = el("div", null, "record-scroll");
  const table = el("table");
  const header = table.createTHead().insertRow();
  for (const label of labels) header.append(el("th", t(label)));
  const body = table.createTBody();
  for (const values of entries) {
    const row = body.insertRow();
    for (const value of values) {
      const cell = row.insertCell();
      if (value instanceof Element) cell.append(value);
      else cell.textContent = value ?? "—";
    }
  }
  wrap.append(table);
  section.append(el("h3", t(title)), wrap);
  return section;
}

const resourceNames = new Map([["cpu", "CPUs"], ["mem", "Memory"], ["node", "Nodes"], ["billing", "Billing"]]);

// slurmctld returns a TRES string, slurmdbd returns an array with counts in base units.
export function jobResources(job) {
  const resources = new Map();
  function save(key, value, column) {
    if (!key || value == null || value === "" || value === -2) return;
    const pair = resources.get(key) || [null, null];
    pair[column] = value;
    resources.set(key, pair);
  }
  function add(data, column) {
    if (Array.isArray(data)) {
      for (const entry of data) {
        if (!entry?.type) continue;
        const key = entry.name ? entry.type + "/" + entry.name : entry.type;
        const count = scalar(entry.count);
        if (key === "mem" && count >= 0) save(key, memory(count), column);
        else save(key, count, column);
      }
    } else if (typeof data === "string") {
      for (const item of data.split(",")) {
        const [name, value] = item.split("=");
        save(name.trim(), value, column);
      }
    }
  }
  add(job.tres?.requested ?? job.tres_req_str, 0);
  add(job.tres?.allocated ?? job.tres_alloc_str, 1);
  return [...resources].map(([name, [requested, allocated]]) => {
    const label = resourceNames.get(name);
    return [label ? t(label) : name, requested, allocated];
  });
}

function jobSummary(parent, job) {
  const read = key => fieldValue(job, key);
  const text = key => fieldText(job, key, language);
  const historical = job.time != null;
  const states = String(read(historical ? "state.current" : "job_state") ?? "");
  const pending = states.includes("PENDING");
  const running = states.includes("RUNNING");
  const heading = el("div", null, "record-heading");
  if (states) heading.append(stateBadge(states));
  if (job.name) heading.append(el("h2", job.name));
  parent.append(heading);
  const code = read(historical ? "state.reason" : "state_reason");
  const explanation = pending ? reasonHint(code) : "";
  const reason = [...new Set([code, job.state_description, explanation].filter(Boolean))];
  if (reason.length) {
    const note = el("p", null, "record-note");
    note.append(el("strong", t(pending ? "Reason" : "State reason") + " · "), reason.join(" · "));
    parent.append(note);
  }
  facts(parent, [
    ["User", job.user_name || job.user], ["Account", job.account], ["Partition", job.partition], ["QoS", job.qos],
    ["Priority", read("priority")], ["Reservation", job.resv_name || job.reservation?.name],
    ["Dependency", job.dependency], ["Allocated nodes", read("nodes")],
    ["Scheduled nodes", pending && job.scheduled_nodes || null],
    ["Exit code", !pending && !running ? text("exit_code") : null],
    ["Signal", job.exit_code?.signal?.name], ["Failed node", job.failed_node],
  ]);
  facts(parent, [
    ["Submitted", text(historical ? "time.submission" : "submit_time")],
    [pending ? "Estimated start" : "Start time", text(historical ? "time.start" : "start_time")],
    [running || pending ? "Expected end" : "End time", text(historical ? "time.end" : "end_time")],
    ["Time limit", timeLimit(read(historical ? "time.limit" : "time_limit"))],
    ["Time used", pending ? null : text(historical ? "time.elapsed" : "time_used")],
    ["Time left", running && !historical ? text("time_left") : null],
    ["Eligible since", text(historical ? "time.eligible" : "eligible_time")],
    ["Last evaluated", text("last_sched_evaluation")],
  ]);
  const resources = jobResources(job);
  if (resources.length) parent.append(infoTable("Resources", ["Resource", "Requested", "Allocated"], resources));
  else facts(parent, [
    ["CPUs", read("cpus") ?? read("required.CPUs")], ["Nodes", read("node_count") ?? job.allocation_nodes],
    ["Tasks", read("tasks")], ["Memory per node", memory(read("memory_per_node"))],
    ["Memory per CPU", memory(read("memory_per_cpu"))],
  ]);
  if (job.steps?.length && Array.isArray(job.steps)) {
    const steps = job.steps.filter(Boolean).map(step => [
      step.step?.id, step.step?.name, scalar(step.state), fieldText(step, "time.elapsed", language),
      fieldText(step, "exit_code", language), step.nodes?.range,
    ]);
    parent.append(infoTable("Job steps", ["Step", "Name", "State", "Time used", "Exit code", "Node list"], steps));
  }
  facts(parent, [
    ["Working directory", job.current_working_directory || job.working_directory],
    ["Standard output", job.standard_output || job.stdout], ["Standard error", job.standard_error || job.stderr],
  ]);
}

export function nodeAllocation(rows) {
  if (!rows.length) return [];
  function sum(key) {
    let total = 0;
    for (const row of rows) {
      const value = fieldValue(row, key);
      if (!Number.isFinite(value) || value < 0) return null;
      total += value;
    }
    return total;
  }
  const metrics = [];
  function add(label, allocated, total, format = String) {
    if (allocated == null || !total) return;
    metrics.push({label: t(label), allocated, total, value: format(allocated) + " / " + format(total)});
  }
  const effective = sum("effective_cpus");
  add(effective == null ? "Allocated / total CPUs" : "Allocated / effective CPUs",
    sum("alloc_cpus"), effective ?? sum("cpus"));
  add("Allocated / total memory", sum("alloc_memory"), sum("real_memory"), value => value === 0 ? "0" : memory(value));
  return metrics;
}

function nodeSummary(parent, node) {
  const read = key => fieldValue(node, key);
  const state = read("state");
  if (state) parent.append(stateBadge(state));
  if (node.reason) parent.append(el("p", node.reason, "record-note"));
  const meters = el("div", null, "resource-meters");
  for (const {label, allocated, total, value} of nodeAllocation([node])) {
    const item = el("label");
    const progress = el("progress");
    progress.max = total;
    progress.value = allocated;
    item.append(el("span", label), el("strong", value), progress);
    meters.append(item);
  }
  if (meters.childElementCount) parent.append(meters);
  facts(parent, [
    ["Total CPUs", read("cpus")], ["Effective CPUs", read("effective_cpus")], ["CPU load", fieldText(node, "cpu_load", language)],
    ["OS free memory", memory(read("free_mem"))], ["Partitions", read("partitions")],
    ["Active features", read("active_features")], ["Generic resources", read("gres")], ["GRES in use", read("gres_used")],
    ["Architecture", node.architecture], ["Slurm version", node.version],
    ["Boot time", fieldText(node, "boot_time", language)], ["Last busy", fieldText(node, "last_busy", language)],
  ]);
}

function summary(parent, key, row, edit) {
  const read = key => fieldValue(row, key);
  if (key === "jobs") return jobSummary(parent, row);
  if (key === "nodes") return nodeSummary(parent, row);
  if (key === "partitions") {
    const state = read("partition.state") ?? read("state");
    if (state || edit) {
      const heading = el("div", null, "record-heading partition-heading");
      if (state) heading.append(stateBadge(state));
      if (edit) heading.append(edit);
      parent.append(heading);
    }
    facts(parent, [
      ["Nodes", read("nodes.total") ?? row.total_nodes], ["Total CPUs", read("cpus.total") ?? row.total_cpus],
      ["Default time", timeLimit(read("defaults.time"))], ["Maximum time", timeLimit(read("maximums.time"))],
      ["Node list", read("nodes.configured") ?? (typeof row.nodes === "string" ? row.nodes : null)],
      ["Allowed accounts", partitionAllowList(row.accounts)], ["Allowed QoS", partitionAllowList(row.qos)],
      ["Denied QoS", read("qos.deny")], ["Partition QoS", read("qos.assigned")], ["Flags", read("flags")],
    ]);
  } else if (key === "reservations") {
    facts(parent, [
      ["Start time", fieldText(row, "start_time", language)], ["End time", fieldText(row, "end_time", language)],
      ["Partition", row.partition], ["Nodes", read("node_count")], ["Node list", read("node_list")],
      ["Allowed users", read("users")], ["Allowed accounts", read("accounts")], ["Allowed groups", read("groups")],
      ["Flags", read("flags")], ["Trackable resources", read("tres")],
    ]);
  } else if (key === "accounts" || key === "users") {
    facts(parent, [
      ["Organization", row.organization], ["Description", row.description], ["Default account", row.default?.account],
      ["Privileges", read("administrator_level")], ["Flags", read("flags")],
    ]);
    if (Array.isArray(row.associations) && row.associations.length) {
      parent.append(infoTable("Associations", ["Cluster", "Account", "User", "Partition", "ID"],
        row.associations.filter(Boolean).map(item => [
          item.cluster, item.account, item.user || t("Account level"), item.partition || t("All partitions"), item.id,
        ])));
    }
  } else if (key === "qos") {
    facts(parent, [
      ["ID", row.id], ["Description", row.description], ["Priority", read("priority")], ["Flags", read("flags")],
      ["Max running jobs", read("limits.max.active_jobs.count")],
      ["Max submitted jobs", read("limits.max.jobs.count")],
      ["Max running jobs per user", read("limits.max.jobs.active_jobs.per.user")],
      ["Time limit", timeLimit(read("limits.max.wall_clock.per.job"))],
    ]);
  } else if (key === "clusters") {
    facts(parent, [["Node list", read("nodes")], ["RPC version", row.rpc_version], ["Flags", read("flags")]]);
  }
}

export function recordFields(record) {
  const fields = [];
  function visit(value, key, path, label) {
    if (value && typeof value === "object" && !isSlurmNumber(value)) {
      const entries = Object.entries(value);
      if (entries.length && !(Array.isArray(value) && value.every(item => item == null || typeof item !== "object"))) {
        for (const [name, child] of entries) {
          const array = Array.isArray(value);
          visit(child, key ? key + "." + name : name, array ? path + "[" + name + "]" : [path, name].filter(Boolean).join("."),
            array ? label + " [" + name + "]" : [label, apiField(name)].filter(Boolean).join(" · "));
        }
        return;
      }
      if (!entries.length) value = null;
    }
    const raw = scalar(value);
    const empty = raw == null || (timestamps.has(key) && raw === 0);
    const content = empty ? "—" : raw === Infinity ? t("Unlimited") : String(formatValue(key, raw, language));
    fields.push({path, label, content, empty});
  }
  visit(record, "", "", "");
  return fields;
}

export function renderRecord(parent, key, row, edit) {
  const overview = el("div", null, "record-summary");
  summary(overview, key, row, edit);
  if (overview.childElementCount) parent.append(overview);
  const details = el("details", null, "record-fields");
  details.append(el("summary", t("All fields")));
  parent.append(details);
  details.ontoggle = () => {
    if (!details.open || details.childElementCount > 1) return;
    const fields = recordFields(row);
    const toolbar = el("div", null, "field-tools");
    const search = el("input");
    search.type = "search";
    search.placeholder = t("Search fields or values");
    search.setAttribute("aria-label", search.placeholder);
    const label = el("label");
    const checkbox = el("input");
    checkbox.type = "checkbox";
    label.append(checkbox, t("Show empty fields"));
    const raw = el("button", t("JSON"));
    raw.type = "button";
    raw.setAttribute("aria-pressed", "false");
    toolbar.append(search, label, raw);
    const list = el("div");
    const json = el("pre");
    json.hidden = true;
    details.append(toolbar, list, json);
    function show() {
      const query = search.value.trim().toLowerCase();
      const matches = fields.filter(item => (checkbox.checked || !item.empty) &&
        (!query || [item.path, item.label, item.content].some(value => value.toLowerCase().includes(query))));
      list.replaceChildren();
      let offset = 0;
      const more = el("button", t("Load more"));
      more.type = "button";
      function appendBatch() {
        const end = Math.min(matches.length, offset + 100);
        for (; offset < end; offset++) {
          const {path, label, content} = matches[offset];
          const field = el("div", null, "detail-field");
          const name = el("strong", label);
          name.title = path;
          field.append(name, el("span", content));
          list.append(field);
        }
        if (end < matches.length) list.append(more);
        else more.remove();
      }
      more.onclick = appendBatch;
      appendBatch();
      if (!matches.length) list.append(el("p", t("No matching fields"), "hint"));
    }
    search.oninput = checkbox.onchange = show;
    raw.onclick = () => {
      const open = json.hidden;
      raw.setAttribute("aria-pressed", String(open));
      list.hidden = label.hidden = search.hidden = open;
      if (open && !json.textContent) json.textContent = JSON.stringify(row, null, 2);
      json.hidden = !open;
    };
    show();
  };
  details.open = !overview.childElementCount;
}
