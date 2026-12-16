// Apply the saved palette before the first paint, independently of app startup.
(() => {
  let theme = "light";
  try {
    document.documentElement.classList.toggle("compact", localStorage.getItem("slurm-panel.compactLayout") === "true");
    const saved = localStorage.getItem("slurm-panel.theme");
    if (saved === "dark" || saved === "system") theme = saved;
  } catch {
    // Use the default theme when browser storage is unavailable.
  }
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="color-scheme"]').content =
    theme === "system" ? "light dark" : theme;
})();
