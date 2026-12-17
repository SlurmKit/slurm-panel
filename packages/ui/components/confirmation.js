import { apiField, language, t } from "../i18n/index.js";
import { el } from "./elements.js";
import { formatValue, isSlurmNumber, scalar, timestamps } from "./table-fields.js";

function changeValue(value, key) {
  if (isSlurmNumber(value)) {
    value = scalar(value);
    if (value === Infinity) return t("Unlimited");
    if (value == null) return t("Unset");
  }
  if (typeof value === "number") {
    if (timestamps.has(key)) return formatValue(key, value, language) + " (" + value + ")";
    if (["duration", "time_limit", "time_minimum"].includes(key)) return value + " " + t("min");
    if (["memory_per_cpu", "memory_per_node"].includes(key)) return value + " MiB";
  }
  if (value === "" || (value != null && typeof value === "object"))
    return JSON.stringify(value) + " (" + t("Clear value") + ")";
  return String(value);
}

export function summarize(value, prefix = "", key = "") {
  if (value === undefined) return [];
  if (value && typeof value === "object" && !isSlurmNumber(value) && Object.keys(value).length) {
    return Object.entries(value).flatMap(([k, v]) =>
      summarize(v, prefix ? prefix + "." + apiField(k) : apiField(k), k));
  }
  return [prefix + " = " + changeValue(value, key)];
}

// Use the same labels as the editor. Keep each component identifiable and long
// scripts out of the way of the actual resource and scheduling choices.
export function reviewFields(body, label) {
  const fields = [];
  function visit(value, key, name) {
    if (value === undefined) return;
    if (value && typeof value === "object" && !isSlurmNumber(value) && Object.keys(value).length) {
      if (Array.isArray(value) && value.every(item => typeof item === "string")) {
        fields.push([name, value.join(key === "environment" ? "\n" : ", "), key]);
      } else if (Array.isArray(value)) {
        value.forEach((item, i) => visit(item, key, name + " " + (i + 1)));
      } else {
        for (const [k, item] of Object.entries(value)) {
          const field = !key && k === "job" ? "" : label(k);
          visit(item, k, name ? name + " · " + field : field);
        }
      }
    } else fields.push([name || label(key), changeValue(value, key), key]);
  }
  visit(body, "", "");
  return fields;
}

export function reviewRequest(body, parameters, label) {
  const review = el("div", null, "request-review");
  const list = el("dl");
  review.append(list);
  function section(title, read) {
    const details = el("details");
    details.append(el("summary", title));
    details.ontoggle = () => {
      if (details.open && details.childElementCount === 1) details.append(el("pre", read()));
    };
    review.append(details);
  }
  for (const [name, value, key] of [...parameters, ...reviewFields(body, label)]) {
    if (key === "script" || key === "environment") {
      section(name, () => value);
      continue;
    }
    const pair = el("div");
    const term = el("dt", name);
    if (key) term.title = key;
    pair.append(term, el("dd", value));
    list.append(pair);
  }
  section(t("Request body") + " · JSON", () => JSON.stringify(body, null, 2));
  return review;
}
