import { language, t } from "../i18n/index.js";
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

// Match the JSON sent by the client, including string escaping, nulls and
// omitted properties. Keep translations out of the copyable API expressions.
export function summarize(body) {
  const result = [];
  function visit(value, path) {
    if (Array.isArray(value) && value.some(item => item && typeof item === "object")) {
      value.forEach((item, index) => visit(item, path + "[" + index + "]"));
    } else if (value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length) {
      for (const [key, item] of Object.entries(value)) {
        const segment = /^[A-Za-z_]\w*$/.test(key)
          ? (path ? "." : "") + key : "[" + JSON.stringify(key) + "]";
        visit(item, path + segment);
      }
    } else {
      const json = JSON.stringify(value);
      result.push({ line: path ? path + " = " + json : json, clear: !!path && ['""', "[]", "{}", "null"].includes(json) });
    }
  }
  if (body !== undefined) visit(JSON.parse(JSON.stringify(body)), "");
  return result;
}

export function reviewChanges(body, parameters = [], note, comparison) {
  const review = el("div", null, "request-review api-review");
  if (note) review.append(el("p", note, "hint"));
  const lines = el("div", null, "api-lines");
  for (const [key, value] of parameters)
    lines.append(el("code", key + " = " + JSON.stringify(value)));
  for (const {line, clear} of summarize(body)) {
    const row = el("div");
    row.append(el("code", line));
    if (clear) row.append(el("span", t("Clear value"), "clear-notice"));
    lines.append(row);
  }
  review.append(lines);
  if (comparison?.length) {
    const changes = el("details");
    changes.append(el("summary", t("Compare values")), el("pre", comparison.join("\n")));
    review.append(changes);
  }
  if (body !== undefined) review.append(jsonSection(body));
  return review;
}

function jsonSection(body) {
  const section = el("details");
  section.append(el("summary", t("Request body") + " · JSON"));
  section.ontoggle = () => {
    if (section.open && section.childElementCount === 1)
      section.append(el("pre", JSON.stringify(body, null, 2)));
  };
  return section;
}

// Use the same labels as the editor. Keep each component identifiable and long
// scripts out of the way of the actual resource and scheduling choices.
export function reviewFields(body, label) {
  const fields = [];
  function visit(value, key, name, path = []) {
    if (value === undefined) return;
    if (value && typeof value === "object" && !isSlurmNumber(value) && Object.keys(value).length) {
      if (Array.isArray(value) && value.every(item => typeof item === "string")) {
        fields.push([name, value.join(key === "environment" ? "\n" : ", "), key]);
      } else if (Array.isArray(value)) {
        value.forEach((item, i) => visit(item, key, name + " " + (i + 1), path));
      } else {
        for (const [k, item] of Object.entries(value)) {
          const nestedResourceName = k === "name" && path.includes("tres");
          const field = !key && k === "job" ? "" : label(k, nestedResourceName);
          visit(item, k, name ? name + " · " + field : field, [...path, k]);
        }
      }
    } else fields.push([name || label(key, key === "name" && path.includes("tres")), changeValue(value, key), key]);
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
  review.append(jsonSection(body));
  return review;
}
