import { apiField, t } from "../i18n/index.js";

export function summarize(value, prefix = "") {
  if (value === undefined) return [];
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value);
    if (!entries.length) return [`${prefix} = ${JSON.stringify(value)} (${t("Clear value")})`];
    return entries.flatMap(([k, v]) =>
      summarize(v, prefix ? prefix + "." + apiField(k) : apiField(k)),
    );
  }
  return [prefix + " = " + String(value)];
}
