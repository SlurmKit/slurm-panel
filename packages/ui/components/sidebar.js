import { t } from "../i18n/index.js";

export function setupSidebar(onResize) {
  const handle = document.querySelector("#sidebarHandle");
  const sidebar = document.querySelector("#sidebar");
  const toggle = document.querySelector("#sidebarToggle");
  setupMenu(sidebar);
  const desktop = matchMedia("(min-width: 721px)");
  const storageKey = "slurm-panel.sidebarWidth";
  // Keep the existing stored value for icons. CSS sets the width for each density.
  const collapsed = 72;
  const railWidth = () => parseInt(getComputedStyle(sidebar).getPropertyValue("--sidebar-rail"), 10);
  const minimum = 178;
  const maximum = () => Math.min(420, Math.floor(window.innerWidth * 0.42));
  const expandedKey = "slurm-panel.sidebarExpandedWidth";
  let expandedWidth = 0;
  let preferred;
  let drag;
  let hoverTimer;

  function updateToggle() {
    const preview = sidebar.classList.contains("preview");
    const label = preview ? "Pin sidebar" : preferred === collapsed ? "Expand sidebar" : "Collapse sidebar";
    toggle.dataset.ariaLabel = label;
    toggle.setAttribute("aria-label", t(label));
    toggle.dataset.title = preview ? "" : label;
    toggle.title = t(toggle.dataset.title);
    toggle.setAttribute("aria-expanded", String(preview || preferred !== collapsed));
  }
  // A preview covers the page without resizing the grid or saving a new width.
  function preview(open) {
    clearTimeout(hoverTimer);
    if (open && (preferred !== collapsed || drag || !desktop.matches)) return;
    if (sidebar.classList.contains("preview") === open) return;
    sidebar.classList.toggle("preview", open);
    updateToggle();
  }
  sidebar.addEventListener("pointerover", event => {
    if (event.pointerType !== "mouse" || event.buttons || drag || preferred !== collapsed || !desktop.matches) return;
    if (event.target !== handle && sidebar.contains(event.relatedTarget) && event.relatedTarget !== handle) return;
    clearTimeout(hoverTimer);
    if (event.target !== handle && !sidebar.classList.contains("preview"))
      hoverTimer = setTimeout(() => preview(true), 140);
  });
  sidebar.addEventListener("pointerleave", () => {
    clearTimeout(hoverTimer);
    if (sidebar.classList.contains("preview") && !sidebar.querySelector("button:focus-visible"))
      hoverTimer = setTimeout(() => preview(false), 120);
  });
  sidebar.addEventListener("focusin", event => {
    if (event.target.matches("button:focus-visible")) preview(true);
  });
  sidebar.addEventListener("focusout", event => {
    if (!sidebar.contains(event.relatedTarget) || event.relatedTarget === handle) preview(false);
  });
  sidebar.addEventListener("click", event => {
    if (event.target.closest("button")) preview(false);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") preview(false);
  });
  window.addEventListener("blur", () => preview(false));

  function layout() {
    const icons = preferred === collapsed;
    const changed = icons !== sidebar.classList.contains("icons-only");
    sidebar.classList.toggle("icons-only", icons);
    if (!icons || drag || !desktop.matches) preview(false);
    updateToggle();
    const expanded = icons ? expandedWidth : preferred;
    if (expanded) {
      const width = Math.max(minimum, Math.min(expanded, maximum()));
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
    if (width !== collapsed) expandedWidth = width;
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
    expandedWidth = preferred === collapsed ? Number(localStorage.getItem(expandedKey)) : preferred;
  } catch {
    preferred = 0;
  }
  toggle.onclick = () => commit(preferred === collapsed ? expandedWidth : collapsed);
  handle.onpointerdown = event => {
    if (event.button !== 0 || !event.isPrimary) return;
    clearTimeout(hoverTimer);
    drag = {id: event.pointerId, start: event.clientX, width: sidebar.offsetWidth,
      previous: preferred, snapPoint: (railWidth() + minimum) / 2};
    handle.setPointerCapture(event.pointerId);
  };
  handle.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    const width = drag.width + event.clientX - drag.start;
    preferred = width <= drag.snapPoint ? collapsed : Math.max(minimum, Math.min(width, maximum()));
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
    const width = preferred === collapsed ? railWidth() : sidebar.offsetWidth;
    const widths = {
      ArrowLeft: width <= minimum ? collapsed : Math.max(minimum, width - 10),
      ArrowRight: Math.max(minimum, Math.min(maximum(), width + 10)),
      Home: collapsed, End: maximum(), Enter: 0,
    };
    if (!Object.hasOwn(widths, event.key)) return;
    event.preventDefault();
    commit(widths[event.key]);
  };
  window.addEventListener("resize", layout);
  function updateHandle() {
    const rail = railWidth();
    handle.setAttribute("aria-valuemin", rail);
    handle.setAttribute("aria-valuenow", preferred === collapsed ? rail : sidebar.offsetWidth);
  }
  document.querySelector("#layoutSize").addEventListener("change", updateHandle);
  new ResizeObserver(updateHandle).observe(sidebar);
  layout();
}

export function revealCurrentNav() {
  const item = document.querySelector('.workspace-nav [aria-current="page"]');
  item?.scrollIntoView({block: "nearest"});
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
