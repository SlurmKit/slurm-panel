import { t, language } from "../i18n/index.js";
import { el } from "./elements.js";
import { localDateTime, localTimeLabel, timestamp } from "./field-controls.js";
import { fieldText } from "./table-fields.js";
import { renderRecord } from "./record-details.js";
import { autoRefreshDelay } from "./refresh.js";
import {
  attemptKey, historyFields, historyFilters, invalidHistoryValue, parseHistoryValues, pastRange, periods, rangeBounds,
  states, supports, validRange,
} from "../slurm/history.js";

export { historyPath, validRange } from "../slurm/history.js";

export function historyRefreshDelay(toggle, seconds, range) {
  const reason = pastRange(range) ? t("Past date ranges refresh manually.") : "";
  return autoRefreshDelay(toggle, seconds, toggle.checked, reason);
}

// Only a foreground search takes over the refresh control. An aborted read
// can settle after its replacement, so retire its controls synchronously.
export function showHistoryProgress({refresh, cancel, status, signal, stop}) {
  status.textContent = t("Searching job history…");
  let done = false;
  const delay = setTimeout(() => {
    const focused = document.activeElement === refresh;
    cancel.hidden = false;
    if (focused) cancel.focus({preventScroll: true});
  }, 1000);
  function finish() {
    if (done) return;
    done = true;
    clearTimeout(delay);
    signal.removeEventListener("abort", finish);
    const focused = document.activeElement === cancel;
    cancel.hidden = true;
    cancel.onclick = null;
    status.textContent = "";
    if (focused) refresh.focus({preventScroll: true});
  }
  cancel.onclick = () => {
    stop();
    status.textContent = t("Search cancelled. Change the criteria or refresh to try again.");
  };
  signal.addEventListener("abort", finish, {once: true});
  return finish;
}

export function historyAttempts(parent, rows) {
  const records = [...rows].sort((a, b) => (b.time?.submission || 0) - (a.time?.submission || 0));
  const label = el("label", t("Job record") + " (" + records.length + ")", "history-attempt");
  const select = el("select");
  const content = el("div");
  for (const row of records) {
    const title = ["#" + row.job_id, row.cluster, t("Submitted") + " " + fieldText(row, "time.submission", language),
      fieldText(row, "state.current", language)].filter(Boolean).join(" · ");
    select.add(new Option(title, attemptKey(row)));
  }
  const active = records.findIndex(row => attemptKey(row) === history.state?.jobAttempt);
  select.selectedIndex = Math.max(0, active);
  function show() {
    content.replaceChildren();
    renderRecord(content, "jobs", records[select.selectedIndex]);
  }
  select.onchange = () => {
    history.replaceState({...history.state, jobAttempt: select.value}, "");
    show();
  };
  label.append(select);
  parent.append(label, content);
  show();
}

export function historyControls(parent, op, view, {apply, advanced, enhance, icon, username}) {
  const range = validRange(view.historyRange);
  const filters = historyFilters(op, view.historyFilters);
  const currentUser = view.priorJobUsers && username;
  const label = el("label", t("Time range"), "history-range");
  const select = el("select");
  for (const [key, [title]] of periods) select.add(new Option(t(title), key));
  select.add(new Option(t("Custom range"), "custom"));
  const selected = typeof range === "object" ? "custom" : range;
  select.value = selected;
  label.append(select);

  function button(text, click) {
    const item = el("button", t(text));
    item.type = "button";
    item.onclick = click;
    return item;
  }
  const toggle = button("Search job history", () => expand(form.hidden));
  toggle.prepend(icon("sliders"));
  toggle.setAttribute("aria-expanded", "false");
  const form = el("form", null, "history-query");
  form.id = "historyQuery";
  form.hidden = true;
  form.autocomplete = "off";
  toggle.setAttribute("aria-controls", form.id);
  const dates = el("div", null, "history-custom");
  function dateField(title, seconds) {
    const label = el("label", t(title));
    const input = el("input");
    input.type = "datetime-local";
    input.step = "1";
    input.required = true;
    input.defaultValue = localDateTime(seconds);
    input.oninput = () => {
      start.setCustomValidity("");
      end.setCustomValidity("");
    };
    label.append(input);
    dates.append(label);
    return input;
  }
  const bounds = rangeBounds(range, Math.floor(Date.now() / 1000));
  const start = dateField("Start time", bounds.start);
  const end = dateField("End time", bounds.end);
  dates.append(el("small", localTimeLabel()));

  const common = el("div", null, "history-fields");
  const more = el("details");
  const extra = el("div", null, "history-fields");
  more.append(el("summary", t("More filters")), extra);
  const inputs = new Map();
  const hints = {step: "12345, 12346", node: "node[01-04]", exit_code: "0, 1"};
  for (const [key, title] of Object.entries(historyFields)) {
    if (key === "state" || !supports(op, key)) continue;
    const label = el("label", t(title));
    const input = el("input");
    input.type = "text";
    input.name = key;
    input.dataset.suggest = key;
    input.dataset.list = key === "node" ? "hosts" : "csv";
    input.placeholder = hints[key] || t("All");
    input.defaultValue = filters[key]?.join(", ") || "";
    input.oninput = () => input.setCustomValidity("");
    if (key === "users" && currentUser) {
      input.disabled = true;
      input.defaultValue = currentUser;
      input.title = t("Turn off Only my jobs to search other users.");
    }
    label.append(input);
    const container = ["groups", "cluster", "reservation", "wckey", "reason"].includes(key) ? extra : common;
    if (container === extra && filters[key]) more.open = true;
    container.append(label);
    enhance(input);
    inputs.set(key, input);
  }

  const choices = el("fieldset", null, "history-states");
  if (supports(op, "state")) {
    choices.append(el("legend", t("State")));
    for (const [key, title] of Object.entries(states)) {
      const label = el("label");
      const input = el("input");
      input.type = "checkbox";
      input.name = "state";
      input.value = key;
      input.defaultChecked = Boolean(filters.state?.includes(key));
      label.title = key;
      label.append(input, el("span", t(title)));
      choices.append(label);
    }
  }
  const actions = el("div", null, "history-buttons");
  const clear = button("Clear", () => {
    for (const input of inputs.values()) {
      if (!input.disabled) input.value = "";
      input.setCustomValidity("");
    }
    for (const input of choices.querySelectorAll("input")) input.checked = false;
  });
  const raw = button("API parameters", advanced);
  const submit = el("button", t("Apply"), "primary");
  submit.prepend(icon("search"));
  actions.append(raw, clear, submit);
  form.append(dates, common);
  if (choices.childElementCount) form.append(choices);
  if (extra.childElementCount) form.append(more);
  form.append(el("small", t("Separate multiple values with commas. Narrow the time range or enter job IDs for faster searches.")), actions);
  function expand(open) {
    form.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (!open) {
      select.value = selected;
      form.reset();
      for (const input of form.querySelectorAll("input")) input.setCustomValidity("");
      toggle.focus({preventScroll: true});
    }
    dates.hidden = start.disabled = end.disabled = select.value !== "custom";
    if (open && !dates.hidden) start.focus();
  }
  select.onchange = () => {
    if (select.value === "custom" || !form.hidden) expand(true);
    else apply(select.value, filters);
  };
  form.onkeydown = event => {
    if (event.key === "Escape") expand(false);
  };
  form.onsubmit = event => {
    event.preventDefault();
    let next = select.value;
    if (next === "custom") {
      let input = start;
      try {
        const from = timestamp(start);
        input = end;
        const to = timestamp(end);
        if (from >= to) throw Error(t("End time must be after start time."));
        next = {start: from, end: to};
      } catch (error) {
        input.setCustomValidity(error.message);
        input.reportValidity();
        return;
      }
    }
    const values = {};
    for (const [key, input] of inputs) {
      if (input.disabled) {
        if (filters[key]) values[key] = filters[key];
        continue;
      }
      const parts = parseHistoryValues(key, input.value);
      const error = invalidHistoryValue(key, parts);
      if (error) {
        input.setCustomValidity(t(error));
        input.reportValidity();
        return;
      }
      if (parts.length) values[key] = parts;
    }
    const checked = [...choices.querySelectorAll(":checked")].map(item => item.value);
    if (checked.length) values.state = checked;
    apply(next, values);
  };

  const chips = el("div", null, "history-applied");
  if (selected === "custom") {
    const date = new Intl.DateTimeFormat(language, {dateStyle:"medium", timeStyle:"medium"});
    const text = [range.start, range.end].map(time => date.format(time * 1000)).join(" – ");
    chips.append(button(text, () => expand(true)));
    if (pastRange(range)) chips.append(el("small", t("Past date ranges refresh manually.")));
  }
  for (const [key, values] of Object.entries(filters)) {
    if (key === "users" && currentUser) continue;
    const text = t(historyFields[key]) + " · " + values.map(v => key === "state" ? t(states[v]) : v).join(", ");
    const chip = button("", () => {
      const next = {...filters};
      delete next[key];
      apply(range, next);
    });
    chip.append(el("span", text), icon("clear"));
    chip.title = t("Remove") + " · " + text;
    chip.setAttribute("aria-label", chip.title);
    chips.append(chip);
  }
  if (Object.keys(filters).length > 1) {
    chips.append(button("Clear query", () => apply(range, currentUser && filters.users ? {users:filters.users} : {})));
  }
  if (chips.childElementCount) parent.append(chips);
  parent.prepend(label, toggle);
  parent.append(form);
  // Keep an open form and its draft fields intact when the local owner shortcut changes.
  const user = inputs.get("users");
  let draft = filters.users?.join(", ") || "";
  return () => {
    const mine = Boolean(view.priorJobUsers && username);
    if (!user || user.disabled === mine) return;
    if (mine) draft = user.value;
    user.disabled = mine;
    user.defaultValue = mine ? username : filters.users?.join(", ") || "";
    user.value = mine ? username : draft;
    user.title = mine ? t("Turn off Only my jobs to search other users.") : "";
  };
}
