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
