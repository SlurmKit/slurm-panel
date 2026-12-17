import { language, t } from "../i18n/index.js";
import { summarizeGres } from "../slurm/gres.js";
import { el } from "./elements.js";
import { sameData } from "./refresh.js";

function amount(value) {
  if (value == null) return "—";
  // Keep large, exactly scaled counts readable (e.g. bandwidth:lustre:4G).
  if (value >= 1024 ** 2) {
    let power = 0;
    while (value % 1024 === 0 && power < 5) {
      value /= 1024;
      power++;
    }
    if (power) return value.toLocaleString(language) + "KMGTP"[power - 1];
  }
  return value.toLocaleString(language);
}

function resourceRow(body, name, model = false) {
  const tr = body.insertRow();
  if (model) tr.className = "gres-model";
  const label = el("th", name);
  label.scope = "row";
  const ratio = el("span", null, "gres-ratio");
  const bar = el("progress");
  bar.setAttribute("aria-hidden", "true");
  const percent = el("span");
  ratio.append(bar, percent);
  tr.append(label);
  tr.insertCell().append(ratio);
  const counts = tr.insertCell(), remaining = tr.insertCell(), nodes = tr.insertCell();
  function update({total, allocated, noConsume, nodes: count}) {
    const known = allocated != null;
    bar.hidden = !known;
    if (known) {
      bar.max = total;
      bar.value = allocated;
      percent.textContent = (allocated / total).toLocaleString(language, {style: "percent", maximumFractionDigits: 1});
    } else {
      percent.textContent = t(noConsume ? "Non-consumable" : "Not reported");
    }
    counts.textContent = amount(allocated) + " / " + amount(total);
    remaining.textContent = known && allocated <= total ? amount(total - allocated) : "—";
    nodes.textContent = amount(count);
  }
  return {tr, label, update};
}

function resourceGroup(table, group, expanded) {
  const {name, types} = group;
  const body = table.createTBody();
  body.dataset.gres = name.toLowerCase();
  const title = /^(gpu|npu|mps|fpga)$/i.test(name) ? name.toUpperCase() : name;
  const row = resourceRow(body, title);
  const models = [];
  if (types.length > 1) {
    const button = el("button", title);
    button.type = "button";
    row.label.scope = "rowgroup";
    row.label.replaceChildren(button);
    for (const type of types) models.push(resourceRow(body, type.name || t("Unspecified"), true));
    function toggle(open) {
      button.setAttribute("aria-expanded", String(open));
      for (const model of models) model.tr.hidden = !open;
    }
    toggle(expanded.get(name) ?? types.length <= 3);
    button.onclick = () => {
      const open = button.getAttribute("aria-expanded") !== "true";
      expanded.set(name, open);
      toggle(open);
    };
  } else if (types[0]?.name) {
    row.label.append(el("span", types[0].name));
  }
  return data => {
    row.update(data);
    models.forEach((model, index) => model.update(data.types[index]));
  };
}

// Shares the nodes card's response and lifetime, including permission changes.
export function homeGres(container, icon) {
  const panel = el("div", null, "sheet home-gres");
  const title = t("Generic resources (GRES)");
  const heading = el("h2", null, "gres-heading");
  const short = el("abbr", "GRES");
  short.title = title;
  heading.append(icon("resources"), el("span", title), short);
  const status = el("th", t("Loading…"), "gres-status");
  const table = el("table");
  table.setAttribute("aria-label", title);
  const head = table.createTHead();
  const header = head.insertRow();
  const first = el("th");
  first.append(heading);
  header.append(first, status);
  const columns = ["Allocation rate", "Allocated / configured", "Unallocated", "Nodes"]
    .map(name => el("th", t(name)));
  const warning = el("small", t("Refresh failed. Showing the last count."));
  warning.hidden = true;
  panel.append(table, warning);
  container.append(panel);

  let lastNodes, previous, structure, rows;
  const expanded = new Map();
  return {
    update(nodes) {
      warning.hidden = true;
      if (nodes === lastNodes) return;
      const groups = summarizeGres(nodes);
      lastNodes = nodes;
      if (sameData(groups, previous)) return;
      previous = groups;
      if (!groups.length) {
        structure = rows = null;
        table.replaceChildren(head);
        header.replaceChildren(first, status);
        status.textContent = t("No GRES reported");
        return;
      }
      // Keep the buttons, focus and disclosure state during allocation updates.
      const keys = groups.map(g => [g.name, ...g.types.map(type => type.name)]);
      if (!sameData(keys, structure)) {
        structure = keys;
        header.replaceChildren(first, ...columns);
        table.replaceChildren(head);
        rows = groups.map(group => resourceGroup(table, group, expanded));
      }
      groups.forEach((group, index) => rows[index](group));
    },
    failed() {
      if (!previous) status.textContent = t("Unavailable");
      else warning.hidden = false;
    },
  };
}
