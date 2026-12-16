import { apiField, t } from "../i18n/index.js";
import { bodyEditor } from "./form.js";

const groups = ["Basic settings", "Job limits", "Resource limits", "Preemption", "Advanced"];
function groupFor(path) {
  if (["name", "description", "priority"].includes(path)) return groups[0];
  if (path.includes("tres")) return groups[2];
  if (path.startsWith("preempt.") || path === "limits.grace_time") return groups[3];
  return path.startsWith("limits.") ? groups[1] : groups[4];
}

const labels = {
  name: "Name", description: "Description", priority: "Priority",
  "limits.max.jobs.count": "Max submitted jobs",
  "limits.max.active_jobs.count": "Max running jobs",
  "limits.max.wall_clock.per.job": "Time limit per job (minutes)",
  "limits.grace_time": "Grace time (seconds)",
  "preempt.list": "Preemptible QoS policies",
  "preempt.mode": "Preemption mode",
  "limits.max.tres.per.job": "Resources per job",
  "limits.max.tres.per.user": "Resources per user",
  "limits.max.tres.per.node": "Resources per node",
  "limits.max.tres.per.account": "Resources per account",
  "limits.max.jobs.per.user": "Max submitted jobs per user",
  "limits.max.jobs.active_jobs.per.user": "Max running jobs per user",
  "limits.max.tres.total": "Total resources",
  "usage_factor": "Usage factor",
  "usage_threshold": "Usage threshold",
};

function node(tag, text) {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  return element;
}

// Treat Slurm's set/number/infinite objects as one value, not three independent fields.
function numericControl(root, schema, value, label) {
  const input = node("input");
  input.type = "number";
  input.min = "0";
  input.step = schema.number.type === "integer" ? "1" : "any";
  input.setAttribute("aria-label", label);
  if (value?.set !== false && !value?.infinite) input.value = value?.number ?? "";
  const unlimited = node("input");
  unlimited.type = "checkbox";
  unlimited.checked = Boolean(value?.infinite);
  function update() {
    input.disabled = unlimited.checked;
    input.required = !input.disabled && (value?.set === true || value?.infinite === true);
  }
  unlimited.onchange = update;
  update();
  root.append(input);
  if (schema.infinite && (root.parentNode.dataset.field.startsWith("limits.") || unlimited.checked)) {
    const option = node("label");
    option.append(unlimited, document.createTextNode(t("Unlimited")));
    root.append(option);
  }
  return () => unlimited.checked ? { infinite: true }
    : input.value === "" ? undefined : { set: true, number: input.valueAsNumber };
}

function display(value) {
  if (value == null) return "—";
  if (value.infinite) return t("Unlimited");
  if (value.set === true) return String(value.number);
  if (typeof value === "string" && value) return value;
  return JSON.stringify(value);
}

function choices(root, options, value = []) {
  root.className = "qos-choices";
  const inputs = [];
  for (const item of new Set([...value, ...options])) {
    const label = node("label");
    const input = node("input");
    input.type = "checkbox";
    input.value = item;
    input.checked = value.includes(item);
    label.append(input, document.createTextNode(item));
    root.append(label);
    inputs.push(input);
  }
  return () => inputs.filter(input => input.checked).map(input => input.value);
}

export function qosEditor(root, schema, resolve, record, names) {
  const sections = new Map();
  const fields = [];
  root.replaceChildren();
  for (const title of groups) {
    const section = node("details");
    section.className = "qos-section";
    section.open = title === groups[0];
    const grid = node("div");
    grid.className = "schema-fields";
    section.append(node("summary", t(title)), grid);
    sections.set(title, grid);
  }
  function add(definition, keys, value) {
    const field = resolve(definition);
    if (field.readOnly) return;
    const path = keys.join(".");
    const props = field.properties;
    const wrapped = props?.number && props.set;
    if (props && !wrapped) {
      for (const [key, child] of Object.entries(props))
        add(child, [...keys, key], value?.[key]);
      return;
    }
    const label = labels[path] ? t(labels[path]) : keys.map(apiField).join(" / ");
    const box = node("fieldset");
    box.dataset.field = path;
    box.title = [path, field.description].filter(Boolean).join(" · ");
    box.append(node("legend", label + (path === "name" && !record ? " *" : "")));
    const content = node("div");
    box.append(content);
    sections.get(groupFor(path)).append(box);
    if (path === "name" && record) {
      box.append(node("strong", record.name + (record.id == null ? "" : " · ID " + record.id)));
      return;
    }
    let read;
    if (wrapped) {
      read = numericControl(content, { ...props, number: resolve(props.number) }, value, label);
    } else if (field.items && resolve(field.items).type === "string" &&
        (resolve(field.items).enum?.length || path === "preempt.list")) {
      box.className = "wide-field";
      const options = path === "preempt.list"
        ? [...names].filter(name => name !== record?.name) : resolve(field.items).enum;
      read = choices(content, options, value ?? []);
      if (!content.childElementCount) content.append(node("span", t("No records returned")));
    } else if (field.items || field.type === "array" || field.type === "object") {
      box.className = "wide-field";
      read = bodyEditor(content, field, resolve, t, value ?? undefined);
    } else {
      const input = node(field.enum || field.type === "boolean" ? "select" : "input");
      if (input.tagName === "SELECT") {
        input.add(new Option("—", ""));
        for (const item of field.enum || [true, false]) input.add(new Option(item, item));
      }
      const numeric = ["integer", "number"].includes(field.type);
      if (numeric && input.tagName === "INPUT") {
        input.type = "number";
        input.step = field.type === "integer" ? "1" : "any";
        if (path === "priority") input.min = "0";
      }
      input.value = value ?? "";
      input.required = path === "name" || (numeric && value != null);
      input.setAttribute("aria-label", label);
      content.append(input);
      read = () => path === "name" ? input.value.trim() : numeric ? (input.value === "" ? undefined : Number(input.value))
        : field.type === "boolean" ? (input.value === "" ? undefined : input.value === "true") : input.value;
    }
    // Compare normalized controls so omitted defaults never become writes.
    fields.push({ keys, label, read, before: read() });
  }
  const props = schema.properties;
  for (const key of new Set(["name", "description", "priority", ...Object.keys(props)]))
    if (key !== "id" && props[key]) add(props[key], [key], record?.[key]);
  for (const grid of sections.values()) if (grid.childElementCount) root.append(grid.parentNode);

  return () => {
    const policy = {};
    const changes = [];
    for (const { keys, label, read, before } of fields) {
      const value = read();
      if (JSON.stringify(before) === JSON.stringify(value) || value === undefined) continue;
      let parent = policy;
      for (const key of keys.slice(0, -1)) parent = parent[key] ??= {};
      parent[keys.at(-1)] = value;
      changes.push(label + "  " + (record ? display(before) + " → " : "") + display(value));
    }
    if (record) {
      if (!changes.length) throw Error(t("No changes to save"));
      policy.name = record.name;
      if (record.id != null && props.id && !resolve(props.id).readOnly) policy.id = record.id;
    } else {
      if (!policy.name) throw Error(t("Enter a QoS name"));
      if (names.some(name => name.toLowerCase() === policy.name.toLowerCase())) throw Error(t("QoS already exists. Use Edit instead."));
    }
    return { body: { qos: [policy] }, changes };
  };
}
