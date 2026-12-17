import { t } from "../i18n/index.js";
import { localDateTime, localTimeLabel, timestamp } from "./field-controls.js";

const periods = new Map([
  ["default", ["Cluster default", 0]],
  ["hour", ["Last hour", 3600]],
  ["day", ["Last 24 hours", 86400]],
  ["week", ["Last 7 days", 604800]],
]);

export function validRange(range) {
  if (periods.has(range)) return range;
  if (Number.isSafeInteger(range?.start) && Number.isSafeInteger(range?.end) &&
      range.start >= 0 && range.start < range.end && range.end < 253402300800) {
    return {start: range.start, end: range.end};
  }
  return "default";
}

export function historyPath(path, value, now = Math.floor(Date.now() / 1000)) {
  const range = validRange(value);
  if (range === "default") return path;
  const {start, end} = typeof range === "object" ? range : {start: now - periods.get(range)[1], end: now};
  return path + "?" + new URLSearchParams({start_time: start, end_time: end});
}

export function historyControls(parent, value, apply) {
  const range = validRange(value);
  const label = document.createElement("label");
  label.className = "history-range";
  const select = document.createElement("select");
  for (const [key, [title]] of periods) select.add(new Option(t(title), key));
  select.add(new Option(t("Custom range"), "custom"));
  select.value = typeof range === "object" ? "custom" : range;
  label.append(t("Time range"), select);

  const form = document.createElement("form");
  form.className = "history-custom";
  form.hidden = select.value !== "custom";
  function dateField(title, seconds) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "datetime-local";
    input.step = "1";
    input.required = true;
    input.value = localDateTime(seconds);
    input.oninput = () => {
      start.setCustomValidity("");
      end.setCustomValidity("");
    };
    label.append(t(title), input);
    form.append(label);
    return input;
  }
  const now = Math.floor(Date.now() / 1000);
  const start = dateField("Start time", range.start ?? now - 86400);
  const end = dateField("End time", range.end ?? now);
  const zone = document.createElement("small");
  zone.textContent = localTimeLabel();
  const confirm = document.createElement("button");
  confirm.className = "primary";
  confirm.textContent = t("Apply");
  form.append(zone, confirm);
  select.onchange = () => {
    if (select.value === "custom") {
      form.hidden = false;
      start.focus();
    } else apply(select.value);
  };
  form.onsubmit = event => {
    event.preventDefault();
    let input = start;
    try {
      const from = timestamp(start);
      input = end;
      const to = timestamp(end);
      if (from >= to) throw Error(t("End time must be after start time."));
      apply({ start: from, end: to });
    } catch (error) {
      input.setCustomValidity(error.message);
      input.reportValidity();
    }
  };
  parent.prepend(label);
  parent.append(form);
}
