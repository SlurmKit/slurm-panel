// Resolve the palette before first paint and keep the user's choice separate from the OS palette.
(() => {
  const root = document.documentElement;
  const meta = document.querySelector('meta[name="color-scheme"]');
  const media = matchMedia("(prefers-color-scheme: dark)");
  let desktopTheme;
  let theme = "system";
  try {
    root.classList.toggle("compact", localStorage.getItem("slurm-panel.compactLayout") === "true");
    const saved = localStorage.getItem("slurm-panel.theme");
    if (saved === "dark" || saved === "light") theme = saved;
  } catch {
    // Follow the system when storage is unavailable.
  }
  function update() {
    const system = desktopTheme ?? (media.matches ? "dark" : "light");
    root.dataset.theme = theme;
    root.dataset.palette = theme === "system" ? system : theme;
    meta.content = root.dataset.palette;
  }
  window.addEventListener("slurm-panel:system-theme", event => {
    desktopTheme = event.detail;
    update();
  });
  media.addEventListener("change", update);
  document.addEventListener("change", event => {
    if (event.target.id !== "theme") return;
    theme = event.target.value;
    update();
  });
  update();
})();
