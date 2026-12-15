export function setupSidebar(onResize) {
  const handle = document.querySelector("#sidebarHandle");
  const sidebar = document.querySelector("#sidebar");
  setupMenu(sidebar);
  const storageKey = "slurm-panel.sidebarWidth";
  const minimum = 178;
  const maximum = () => Math.min(420, Math.floor(window.innerWidth * 0.42));
  let preferred;
  let drag;

  function layout() {
    if (preferred) {
      const width = Math.max(minimum, Math.min(preferred, maximum()));
      document.body.style.setProperty("--sidebar-width", width + "px");
    } else {
      document.body.style.removeProperty("--sidebar-width");
    }
    handle.setAttribute("aria-valuemax", maximum());
    onResize();
  }
  function commit(width) {
    preferred = width;
    layout();
    try {
      if (preferred) localStorage.setItem(storageKey, preferred);
      else localStorage.removeItem(storageKey);
    } catch {
      return;
    }
  }
  try {
    preferred = Number(localStorage.getItem(storageKey));
  } catch {
    preferred = 0;
  }
  handle.setAttribute("aria-valuemin", minimum);
  handle.onpointerdown = event => {
    if (event.button !== 0 || !event.isPrimary) return;
    drag = {id: event.pointerId, start: event.clientX, width: sidebar.offsetWidth, previous: preferred};
    handle.setPointerCapture(event.pointerId);
  };
  handle.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    preferred = Math.max(minimum, Math.min(drag.width + event.clientX - drag.start, maximum()));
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
      ArrowLeft: Math.max(minimum, sidebar.offsetWidth - 10),
      ArrowRight: Math.min(maximum(), sidebar.offsetWidth + 10),
      Home: minimum, End: maximum(), Enter: 0,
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
