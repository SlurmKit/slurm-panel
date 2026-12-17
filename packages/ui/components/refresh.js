// Slurm sends fresh JSON objects even when the records have not changed.
// Compare them without serializing another copy of a potentially large queue.
export function sameData(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length &&
      a.every((value, index) => sameData(value, b[index]));
  }
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length &&
    keys.every(key => Object.hasOwn(b, key) && sameData(a[key], b[key]));
}

// A page has one read in flight. Navigation retires it even if its response arrives later.
export function bindRefresh(button, { load, interval, canRefresh }) {
  const icon = button.querySelector(".icon");
  let active, timer;

  // Finish the current turn even when the server responds before the first paint.
  function stopIfIdle() {
    if (!active) icon.classList.remove("spinning");
  }
  icon.addEventListener("animationiteration", stopIfIdle);
  icon.addEventListener("animationcancel", stopIfIdle);

  function schedule() {
    clearTimeout(timer);
    const delay = interval();
    if (!delay || active) return;
    timer = setTimeout(() => {
      if (canRefresh()) run("auto");
      else schedule();
    }, delay);
  }

  function finish() {
    active = null;
    button.removeAttribute("aria-busy");
    button.removeAttribute("aria-disabled");
  }

  function reset() {
    clearTimeout(timer);
    active?.controller.abort();
    finish();
    icon.classList.remove("spinning");
  }

  function run(mode = "manual") {
    if (active) return active.done;
    clearTimeout(timer);
    const request = { controller: new AbortController() };
    active = request;
    button.setAttribute("aria-busy", "true");
    button.setAttribute("aria-disabled", "true");
    if (mode !== "initial" && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      icon.classList.add("spinning");
    const stale = () => active !== request || (mode === "auto" && !canRefresh());
    request.done = load(mode, stale, request.controller.signal).finally(() => {
      if (active !== request) return;
      finish();
      // A hidden page or a change in motion preferences can cancel the turn early.
      if (icon.getAnimations?.().length === 0) stopIfIdle();
      schedule();
    });
    return request.done;
  }

  button.onclick = () => run();
  return { run, reset, schedule };
}
