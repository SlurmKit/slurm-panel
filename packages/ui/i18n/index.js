import slurmFields from "./locales/slurm-zh-CN.js";
import chinese from "./locales/zh-CN.js";

export let language = "en";

export function setLanguage(value) {
  language = value === "zh-CN" ? "zh-CN" : "en";
}

export function t(message) {
  return language === "zh-CN" && Object.hasOwn(chinese, message)
    ? chinese[message]
    : message;
}

export let deepTranslation = false;

export function setDeepTranslation(enabled) {
  deepTranslation = enabled;
}

// Translate known schema keys only. Record values and custom identifiers are opaque.
export function apiField(key) {
  if (!deepTranslation || !Object.hasOwn(slurmFields, key)) return key;
  if (language === "zh-CN") return slurmFields[key];
  const words = key.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b(cpu|cpus|gpu|id|rpc|tres|gres|qos)\b/gi, word => {
      const term = word.toLowerCase();
      if (term === "qos") return "QoS";
      if (term === "cpus") return "CPUs";
      return term.toUpperCase();
    });
  return words[0].toUpperCase() + words.slice(1);
}
