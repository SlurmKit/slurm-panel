import { t } from "../i18n/index.js";
import { checkPartitionTarget, partitionAllowList, partitionChange, partitionFields, partitionItem, partitionValue } from "../slurm/partitions.js";
import { el } from "./elements.js";
import { listEntries, numberField } from "./field-controls.js";

function action(text, click) {
  const button = el("button", t(text));
  button.type = "button";
  button.onclick = click;
  return button;
}

function currentText(value, field) {
  if (value?.infinite) return t("Unlimited");
  if (value?.set === false) return t("Unset");
  if (value?.set) value = value.number;
  if (Array.isArray(value)) return value.join(", ") || "—";
  if (value == null || value === "") return "—";
  const unit = field.kind === "duration" ? " " + t("min") : field.kind === "memory" ? " MiB" : "";
  return String(value) + unit;
}

function control(host, field, current, placeholder) {
  const {kind, property, path, options, suggest} = field;
  const label = t(field.label);
  if (["duration", "memory", "number"].includes(kind)) {
    const read = numberField(host, path, property, label, false, kind);
    host.querySelector("input").placeholder = placeholder;
    return read;
  }
  if (kind === "choices" || kind === "flags") {
    host.classList.add("partition-options");
    host.setAttribute("role", "group");
    host.setAttribute("aria-label", label);
    for (const name of options) {
      if (name.endsWith("_CLEAR") || name === "CLUSTER_GLOBAL") continue;
      const item = el("label"), box = el("input");
      box.type = "checkbox";
      box.value = name;
      box.defaultChecked = current?.includes(name) ?? false;
      if (kind === "flags" && box.checked && !options.includes(name + "_CLEAR")) box.disabled = true;
      item.append(box, name);
      host.append(item);
    }
    const boxes = [...host.querySelectorAll("input")];
    return () => boxes.some(box => box.checked !== box.defaultChecked)
      ? boxes.filter(box => box.checked).map(box => box.value) : undefined;
  }
  if (kind === "state" || kind === "exclusive" || options?.length) {
    const select = el("select");
    select.setAttribute("aria-label", label);
    select.add(new Option(placeholder, ""));
    for (const option of options || ["NO", "NODE", "USER", "TOPO"]) {
      if (option !== "UNKNOWN") select.add(new Option(option, option));
    }
    host.append(select);
    return () => property.items && select.value ? [select.value] : select.value;
  }
  const input = el("input");
  input.setAttribute("aria-label", label);
  input.autocomplete = "off";
  input.spellcheck = false;
  input.placeholder = placeholder;
  if (suggest) input.dataset.suggest = suggest;
  if (["csv", "hosts"].includes(kind)) input.dataset.list = kind;
  host.append(input);
  return () => input.dataset.list
    ? listEntries(input.value, kind === "hosts").join(",") : input.value.trim();
}

// The previous value is displayed separately. A blank input always means
// "keep", including after using Backspace or the browser's clear button.
let nextField = 0;
function setting(field, record) {
  const current = partitionValue(record, field.path);
  const displayed = ["qos.allowed", "accounts.allowed"].includes(field.path)
    ? partitionAllowList(record?.[field.path.split(".")[0]]) : current;
  const row = el("div", null, "partition-setting");
  row.dataset.field = field.path;
  const id = "partition-field-" + ++nextField;
  const label = el("label", t(field.label), "partition-label");
  label.htmlFor = id;
  label.append(el("code", field.path));
  label.title = field.property.description || field.path;
  row.append(label);
  if (record) {
    const before = el("div", currentText(displayed, field), "partition-current");
    before.id = id + "-current";
    before.title = JSON.stringify(current) ?? t("Unspecified");
    before.prepend(el("span", t("Current value") + " · "));
    row.append(before);
  }
  const host = el("div", null, "partition-input");
  const placeholder = t(record ? "Keep current" : "Cluster default");
  const clearValue = partitionChange(field, current, undefined, true);
  function build() {
    const read = control(host, field, current, placeholder);
    const input = host.querySelector("input, select");
    if (input) {
      input.id = id;
      if (record) input.setAttribute("aria-describedby", id + "-current");
    }
    return read;
  }
  let read = build();
  let clear = false;
  const change = () => clear ? clearValue : partitionChange(field, displayed, read());
  const button = action("Clear", () => {
    if (button.dataset.mode === "undo") {
      clear = false;
      host.replaceChildren();
      read = build();
      host.querySelector("input:enabled,select")?.focus();
    } else {
      clear = true;
      host.replaceChildren(el("code", JSON.stringify(clearValue)), t("Clear value"));
    }
    row.dispatchEvent(new Event("input", {bubbles: true}));
  });
  row.append(host, button);
  function refresh() {
    let changed;
    try { changed = change() !== undefined; }
    catch { changed = true; } // Validation is reported when reviewing the request.
    const undo = changed || Boolean(host.querySelector("input:not([type=checkbox])")?.value ||
      host.querySelector("select")?.selectedIndex > 0);
    if (changed) row.dataset.change = clear ? "clear" : "set";
    else delete row.dataset.change;
    button.hidden = !undo && clearValue === undefined;
    button.dataset.mode = undo ? "undo" : "clear";
    button.textContent = t(undo ? "Undo" : "Clear");
    button.setAttribute("aria-label", button.textContent + " · " + t(field.label));
  }
  row.addEventListener("input", refresh);
  row.addEventListener("change", refresh);
  refresh();
  return {row, change};
}

export function partitionEditor(root, schema, resolve, record, cluster, rows, onChange) {
  const fields = partitionFields(schema, resolve);
  const targets = new Map();
  const editor = el("div", null, "partition-editor");
  const scope = el("div", null, "partition-scope");
  if (cluster) scope.append(el("span", t("Cluster") + " · " + cluster));
  scope.append(el("p", t(record
    ? "Leave fields blank to keep their current values. Use Clear to remove a value."
    : "Only the name is required. Blank fields use the cluster defaults."), "hint"));
  const items = el("div");
  editor.append(scope, items);
  root.replaceChildren(editor);

  function update() {
    for (const section of items.querySelectorAll(".partition-section")) {
      const count = section.querySelectorAll("[data-change]").length;
      section.querySelector("summary span").textContent = count ? " · " + count : "";
    }
    const count = items.querySelectorAll("[data-change]").length;
    onChange(count, targets.size);
  }
  function add(target) {
    const area = el("div", null, "partition-item");
    area.classList.toggle("partition-create", !target);
    const header = el("div", null, "partition-identity");
    let name;
    if (target) header.append(el("strong", target.name));
    else {
      const label = el("label", t("Partition name") + " *");
      name = el("input");
      name.required = true;
      name.pattern = ".*\\S.*";
      name.autocomplete = "off";
      name.dataset.key = "name";
      label.append(name);
      header.append(label);
    }
    if (targets.size) header.append(action("Remove", () => {
      targets.delete(area);
      area.remove();
      updateTargets();
      update();
    }));
    area.append(header);
    const columns = el("div", null, "partition-columns");
    columns.append(el("span", t("Setting")));
    if (target) columns.append(el("span", t("Current value")));
    columns.append(el("span", t(target ? "New value" : "Value")));
    area.append(columns);
    const sections = new Map([["", area]]);
    const readers = new Map();
    for (const field of fields) {
      if (!sections.has(field.section)) {
        const group = el("details", null, "partition-section");
        const summary = el("summary", t(field.section));
        summary.append(el("span"));
        group.append(summary);
        sections.set(field.section, group);
        area.append(group);
      }
      const {row, change} = setting(field, target);
      readers.set(field.path, change);
      sections.get(field.section).append(row);
    }
    targets.set(area, {target, name, readers});
    items.append(area);
    updateTargets();
    update();
  }

  // Keep batch operations available without mixing creates and edits.
  const more = record ? el("select") : action("Add partition", () => add());
  more.className = "partition-add";
  if (record) {
    more.setAttribute("aria-label", t("Edit another partition"));
    more.onchange = () => { if (more.value) add(rows.find(row => row.name === more.value)); };
  }
  function updateTargets() {
    if (!record) return;
    const selected = new Set([...targets.values()].map(entry => entry.target.name));
    more.replaceChildren(new Option(t("Edit another partition"), ""));
    for (const row of rows) if (row.name && !selected.has(row.name)) more.add(new Option(row.name, row.name));
    more.hidden = more.options.length === 1;
  }
  editor.append(more);
  items.addEventListener("input", update);
  items.addEventListener("change", update);
  add(record);

  function read() {
    const partitions = [];
    for (const {target, name, readers} of targets.values()) {
      const changes = [...readers].map(([path, read]) => [path, read()]);
      if (target && changes.every(([, value]) => value === undefined)) continue;
      try {
        const cluster = schema.properties.cluster;
        const item = partitionItem(target, name?.value, changes, cluster && !cluster.readOnly && !resolve(cluster).readOnly);
        if (!target) checkPartitionTarget(null, item, [...rows, ...partitions], fields);
        partitions.push(item);
      } catch (error) {
        error.control = name;
        throw error;
      }
    }
    if (!partitions.length) throw Error(t("No changes to save"));
    return {partitions};
  }
  function verify(body, latest) {
    const originals = new Map([...targets.values()].map(({target}) => [target?.name, target]));
    for (const item of body.partitions) checkPartitionTarget(originals.get(item.name), item, latest, fields);
  }
  return { read, verify, editing: Boolean(record) };
}
