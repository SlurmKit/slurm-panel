import { t } from "../i18n/index.js";

export function setupSidebar(onResize) {
  const handle = document.querySelector("#sidebarHandle");
  const sidebar = document.querySelector("#sidebar");
  const toggle = document.querySelector("#sidebarToggle");
  setupMenu(sidebar);
  setupIconHints(sidebar);
  const storageKey = "slurm-panel.sidebarWidth";
  const iconWidth = 72;
  const minimum = 178;
  const snapPoint = (iconWidth + minimum) / 2;
  const maximum = () => Math.min(420, Math.floor(window.innerWidth * 0.42));
  const expandedKey = "slurm-panel.sidebarExpandedWidth";
  let expandedWidth = 0;
  let preferred;
  let drag;

  function layout() {
    const icons = preferred === iconWidth;
    const changed = icons !== sidebar.classList.contains("icons-only");
    sidebar.classList.toggle("icons-only", icons);
    const label = icons ? "Expand sidebar" : "Collapse sidebar";
    toggle.dataset.title = toggle.dataset.ariaLabel = label;
    toggle.title = t(label);
    toggle.setAttribute("aria-label", toggle.title);
    toggle.setAttribute("aria-expanded", String(!icons));
    if (preferred) {
      const width = icons ? iconWidth : Math.max(minimum, Math.min(preferred, maximum()));
      document.body.style.setProperty("--sidebar-width", width + "px");
    } else {
      document.body.style.removeProperty("--sidebar-width");
    }
    handle.setAttribute("aria-valuemax", maximum());
    if (changed) {
      sidebar.querySelector(".workspace-nav").scrollTop = 0;
      revealCurrentNav();
    }
    onResize();
  }
  function commit(width) {
    preferred = width;
    if (width !== iconWidth) expandedWidth = width;
    layout();
    try {
      if (preferred) localStorage.setItem(storageKey, preferred);
      else localStorage.removeItem(storageKey);
      if (expandedWidth) localStorage.setItem(expandedKey, expandedWidth);
      else localStorage.removeItem(expandedKey);
    } catch {
      return;
    }
  }
  try {
    preferred = Number(localStorage.getItem(storageKey));
    expandedWidth = preferred === iconWidth ? Number(localStorage.getItem(expandedKey)) : preferred;
  } catch {
    preferred = 0;
  }
  toggle.onclick = () => commit(preferred === iconWidth ? expandedWidth : iconWidth);
  handle.setAttribute("aria-valuemin", iconWidth);
  handle.onpointerdown = event => {
    if (event.button !== 0 || !event.isPrimary) return;
    drag = {id: event.pointerId, start: event.clientX, width: sidebar.offsetWidth, previous: preferred};
    handle.setPointerCapture(event.pointerId);
  };
  handle.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    const width = drag.width + event.clientX - drag.start;
    preferred = width <= snapPoint ? iconWidth : Math.max(minimum, Math.min(width, maximum()));
    layout();
  };
  handle.onpointerup = event => {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    commit(preferred);
  };
  handle.onlostpointercapture = event => {
    if (drag?.id !== event.pointerId) return;
    preferred = drag.previous;
    drag = null;
    layout();
  };
  handle.ondblclick = () => commit(0);
  handle.onkeydown = event => {
    const widths = {
      ArrowLeft: sidebar.offsetWidth <= minimum ? iconWidth : Math.max(minimum, sidebar.offsetWidth - 10),
      ArrowRight: Math.max(minimum, Math.min(maximum(), sidebar.offsetWidth + 10)),
      Home: iconWidth, End: maximum(), Enter: 0,
    };
    if (!Object.hasOwn(widths, event.key)) return;
    event.preventDefault();
    commit(widths[event.key]);
  };
  window.addEventListener("resize", layout);
  new ResizeObserver(() => {
    handle.setAttribute("aria-valuenow", sidebar.offsetWidth);
  }).observe(sidebar);
  layout();
}

export function revealCurrentNav() {
  const item = document.querySelector('.workspace-nav [aria-current="page"]');
  item?.scrollIntoView({block: "nearest"});
}

function setupIconHints(sidebar) {
  const hint = document.createElement("div");
  hint.className = "sidebar-hint";
  hint.setAttribute("aria-hidden", "true");
  sidebar.append(hint);
  const hide = () => { hint.hidden = true; };
  hide();
  for (const button of sidebar.querySelectorAll("nav button")) {
    const show = () => {
      if (!sidebar.classList.contains("icons-only") || button.disabled) return;
      const rect = button.getBoundingClientRect();
      hint.textContent = button.textContent.trim();
      hint.style.top = `${rect.top + rect.height / 2}px`;
      hint.hidden = false;
    };
    button.addEventListener("pointerenter", show);
    button.addEventListener("focus", show);
    button.addEventListener("pointerleave", hide);
    button.addEventListener("blur", hide);
  }
  sidebar.addEventListener("click", hide);
  sidebar.addEventListener("scroll", hide, true);
  sidebar.addEventListener("keydown", event => {
    if (event.key === "Escape") hide();
  });
  window.addEventListener("resize", hide);
}

function setupMenu(sidebar) {
  const compact = matchMedia("(max-width: 720px)");
  const trigger = document.querySelector("#openMenu");
  const close = document.querySelector("#closeMenu");
  const main = document.querySelector("main");

  function setOpen(open) {
    document.body.classList.toggle("menu-open", open);
    trigger.setAttribute("aria-expanded", String(open));
    trigger.inert = main.inert = open;
    if (open) {
      close.focus();
      revealCurrentNav();
    } else if (compact.matches) {
      trigger.focus();
    }
  }
  function dismiss() {
    if (document.body.classList.contains("menu-open")) setOpen(false);
  }
  trigger.onclick = () => setOpen(true);
  document.querySelector("#menuBackdrop").onclick = dismiss;
  sidebar.addEventListener("click", event => {
    if (event.target.closest("button")) dismiss();
  }, true);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") dismiss();
  });
  window.addEventListener("popstate", dismiss);
  compact.addEventListener("change", () => {
    dismiss();
    revealCurrentNav();
  });
}
