import { t } from "../i18n/index.js";

// datetime-local represents a wall clock. Its valueAsNumber would treat that clock as UTC.
export function localDateTime(seconds) {
  const date = new Date(seconds * 1000);
  if (!Number.isFinite(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 19);
}

export function timestamp(input) {
  if (!input.value) return undefined;
  const seconds = input.type === "datetime-local" ? Date.parse(input.value) / 1000 : Number(input.value);
  if (!Number.isSafeInteger(seconds) || seconds < 0 || !input.validity.valid)
    throw Error(t("Enter a valid date and time."));
  // A local clock time in a daylight-saving gap rolls forward in Date.parse.
  const local = input.value.length === 16 ? input.value + ":00" : input.value;
  if (input.type === "datetime-local" && localDateTime(seconds) !== local)
    throw Error(t("This time does not exist in your local time zone."));
  return seconds;
}

export function localTimeLabel() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zone ? t("Local time") + " · " + zone : t("Local time");
}

export function scaledValue(value, unit, integer) {
  if (value === "") return undefined;
  const scale = { minutes: 1, hours: 60, days: 1440, MiB: 1, GiB: 1024 };
  let result = Number(value) * (scale[unit] ?? 1);
  // Decimal hours such as 1.15 can be one floating point step short of a whole minute.
  if (integer && Math.abs(result - Math.round(result)) <= Math.abs(result) * Number.EPSILON)
    result = Math.round(result);
  if (!Number.isFinite(result) || (integer && !Number.isSafeInteger(result))) {
    if (["hours", "days"].includes(unit)) throw Error(t("Enter a duration in whole minutes."));
    if (unit === "GiB") throw Error(t("Enter a size in whole MiB."));
    throw Error(t("Enter a valid number"));
  }
  return result;
}

export function numberField(row, key, property, label, required, kind, ref = "") {
  const wrapped = property.properties;
  const schema = wrapped ? wrapped.number : property;
  const input = document.createElement("input");
  input.setAttribute("aria-label", label);
  input.type = "number";
  input.required = required;
  if (schema.minimum != null) input.min = schema.minimum;
  else if (kind || /uint\d+_no_val/.test(ref)) input.min = "0";
  const unit = document.createElement("select");
  unit.setAttribute("aria-label", label + " · " + t("Unit"));
  const add = (name, value) => unit.add(new Option(t(name), value));
  if (kind === "date") {
    add("Local time", "local");
    add("Unix timestamp", "unix");
    input.title = localTimeLabel();
  } else if (kind === "duration") {
    add("Minutes", "minutes");
    add("Hours", "hours");
    add("Days", "days");
  } else if (kind === "memory") {
    add("MiB", "MiB");
    add("GiB", "GiB");
  } else add("Value", "number");
  if (wrapped?.infinite && !["count", "memory"].includes(kind) && !(kind === "date" && ["begin_time", "start_time"].includes(key)))
    add("Unlimited", "infinite");
  if (wrapped?.set && !required && !kind) add("Unset", "unset");

  const group = document.createElement("div");
  group.className = "value-control";
  group.append(input);
  if (unit.options.length > 1) group.append(unit);
  row.append(group);

  // Keep the typed value when temporarily selecting "Unlimited".
  function update() {
    input.disabled = ["infinite", "unset"].includes(unit.value);
    if (input.disabled) return;
    if (kind === "date") {
      const changeType = unit.value === "local" ? "datetime-local" : "number";
      if (input.type !== changeType) {
        const seconds = input.value ? timestamp(input) : undefined;
        const value = seconds == null ? "" : unit.value === "local" ? localDateTime(seconds) : String(seconds);
        if (seconds != null && (!value || seconds >= 253402300800))
          throw Error(t("Enter a valid date and time."));
        input.type = changeType;
        input.removeAttribute("min");
        if (input.type === "number") input.min = "0";
        input.value = value;
      }
    }
    input.step = schema.type === "number" || ["hours", "days", "GiB"].includes(unit.value) ? "any" : "1";
  }
  update();
  unit.onchange = () => {
    try {
      update();
      input.setCustomValidity("");
    } catch (error) {
      unit.value = input.type === "number" ? "unix" : "local";
      input.setCustomValidity(error.message);
      input.reportValidity();
    }
  };
  input.oninput = () => input.setCustomValidity("");
  return () => {
    if (unit.value === "infinite") return { infinite: true };
    if (unit.value === "unset") return { set: false };
    if (!input.value) return undefined;
    try {
      const value = kind === "date" ? timestamp(input) : scaledValue(input.value, unit.value, schema.type === "integer");
      if (!input.validity.valid || (schema.maximum != null && value > schema.maximum))
        throw Error(t("Enter a valid number"));
      return wrapped ? { set: true, number: value } : value;
    } catch (error) {
      error.control = input;
      error.message = label + " · " + error.message;
      throw error;
    }
  };
}

function parseList(value, hosts) {
  const entries = [];
  let bracket = false;
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    if (hosts && value[i] === "[") bracket = true;
    if (hosts && value[i] === "]") bracket = false;
    if (value[i] === "," && !bracket) {
      entries.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  entries.push(value.slice(start).trim());
  return {entries, start, bracket};
}

export function listEntries(value, hosts) {
  return parseList(value, hosts).entries.filter(Boolean);
}

// A datalist replaces the entire input. Preserve everything before the current entry.
export function listPrefix(value, hosts) {
  const {start, bracket} = parseList(value, hosts);
  if (bracket) return null;
  return value.slice(0, value.length - value.slice(start).trimStart().length);
}
