import { t } from "../i18n/index.js";
import { pages } from "../slurm/resources.js";

function label(tag, text, className) {
  const item = document.createElement(tag);
  item.textContent = text;
  if (className) item.className = className;
  return item;
}

export function renderHome(container, { connected, icon, openConnections, showCommand, submit, visit, available, queries, read }) {
  const updates = [];
  container.replaceChildren();
  const shortcuts = label("div", "", "sheet home-links");
  function shortcut(symbol, title, description, action) {
    const button = label("button", "");
    button.type = "button";
    const text = label("span", "");
    text.append(label("strong", t(title)), label("small", t(description)));
    button.append(icon(symbol), text, icon("arrow"));
    button.onclick = action;
    shortcuts.append(button);
  }

  if (!connected) {
    const welcome = label("div", "", "sheet home-welcome");
    const connect = label("button", t("Connect to cluster"), "primary");
    connect.onclick = openConnections;
    welcome.append(icon("nodes"), label("h2", t("Welcome to Slurm Panel")),
      label("p", t("Connect to a cluster to submit jobs, track their progress and explore compute resources.")), connect);
    container.append(welcome, label("h2", t("Before you connect")));
    shortcut("link", "API endpoint", "Use the Slurm REST URL provided by your cluster administrator.", openConnections);
    shortcut("key", "Generate an access token", "Copy the command, run it on your cluster and paste the JWT into Connections.", showCommand);
  } else {
    if (queries.length) {
      const stats = label("div", "", "home-stats");
      for (const { page, op } of queries) {
        const card = label("button", "", "metric");
        const value = label("strong", "…");
        const note = label("small", t("Loading…"));
        card.append(icon(page), label("span", t(pages[page][0])), value, note);
        card.onclick = () => visit(page);
        stats.append(card);
        // Each response belongs to this card, even if the user switches profiles.
        updates.push(async () => {
          try {
            const result = await read(op.path);
            const rows = result[page];
            if (!Array.isArray(rows)) throw Error(t("The response does not match the API schema."));
            card.removeAttribute("title");
            value.textContent = rows.length;
            note.textContent = summary(page, rows);
          } catch (error) {
            value.textContent = "—";
            note.textContent = t("Unavailable");
            card.title = error.message;
          }
        });
      }
      container.append(stats);
    }
    container.append(label("h2", t("Quick actions")));
    if (submit) shortcut("play", "Submit job", "Choose a partition and run a batch script.", submit);
    if (available("jobs")) shortcut("jobs", "Job queue", "Track running and pending jobs.", () => visit("jobs"));
    if (available("history")) shortcut("clock", "Job history", "Review completed jobs and their exit status.", () => visit("history"));
    shortcut("link", "Connections", "Switch users, add a cluster or check permissions.", openConnections);
  }
  container.append(shortcuts);
  return () => Promise.all(updates.map(update => update()));
}

function summary(page, rows) {
  if (page === "jobs") {
    const count = state => rows.filter(row => row.job_state?.includes(state)).length;
    return `${t("Running")} ${count("RUNNING")} · ${t("Pending")} ${count("PENDING")}`;
  }
  if (page === "nodes") return `${t("Idle")} ${rows.filter(row => row.state?.includes("IDLE")).length}`;
  return rows.slice(0, 3).map(row => row.name).join(", ") || t("No matching records");
}
