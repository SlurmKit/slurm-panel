// Only the explicit /demo entry contacts this public service. Each visitor
// gets an independent session, even when they already have a saved profile.
const origin = "https://slurm-panel-demo.vktest.workers.dev";
const status = document.querySelector('[role="status"]');
const retry = document.querySelector("a");
let chinese = false;
try {
  chinese = localStorage.getItem("slurm-panel.language") === "zh-CN";
} catch {
  // Use English when browser storage is unavailable.
}
if (chinese) {
  document.documentElement.lang = "zh-CN";
  status.textContent = "正在打开在线演示…";
  retry.textContent = "重试";
}

try {
  const response = await fetch(origin + "/session", {
    method: "POST", credentials: "omit", redirect: "error", cache: "no-store",
    referrerPolicy: "no-referrer", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error();
  const { token, expires_in } = await response.json();
  if (!Number.isInteger(expires_in) || expires_in <= 0 || expires_in > 7200 ||
      typeof token !== "string" || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) throw Error();
  const fields = new URLSearchParams({endpoint: origin + "/api", jwt: token, page: "home"});
  location.replace("/#" + fields);
} catch {
  status.textContent = chinese ? "暂时无法创建演示会话。" : "The demo is temporarily unavailable.";
  retry.hidden = false;
}
