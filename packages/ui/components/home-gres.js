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

function resourceTitle(name) {
  return /^(gpu|npu|mps|fpga)$/i.test(name) ? name.toUpperCase() : name;
}

function resourceGroup(table, group, expanded) {
  const {name, types} = group;
  const body = table.createTBody();
  body.dataset.gres = name.toLowerCase();
  const title = resourceTitle(name);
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
    toggle(expanded.get(name) ?? false);
    button.onclick = () => {
      const open = button.getAttribute("aria-expanded") !== "true";
      expanded.set(name, open);
      toggle(open);
    };
  } else if (types[0]?.name) {
    row.label.append(el("span", types[0].name));
  }
  return {
    body,
    update(data) {
      row.update(data);
      models.forEach((model, index) => model.update(data.types[index]));
    },
  };
}

function resourcePicker(host, {listTool, positionListTool, visibility}, apply) {
  const picker = el("div", null, "column-picker gres-picker");
  const search = el("input");
  search.type = "search";
  search.placeholder = t("Search resources or models");
  search.setAttribute("aria-label", search.placeholder);
  const list = el("div", null, "column-list");
  const empty = el("div", t("No matching resources"), "empty-list");
  picker.append(search, list, empty);
  const reset = el("button", t("Show all"));
  reset.type = "button";
  const button = listTool(host, "Visible resources", "sliders", picker, reset);
  button.replaceChildren(button.firstElementChild);
  const count = el("span", null, "column-count");
  count.setAttribute("aria-live", "polite");
  host.querySelector("strong").append(count);
  let choices = [];

  function sync() {
    let shown = 0;
    for (const {name, box} of choices) {
      box.checked = visibility.visible(name);
      if (box.checked) shown++;
    }
    host.hidden = !choices.length;
    if (host.hidden && button.getAttribute("aria-expanded") === "true") button.click();
    count.textContent = shown + " / " + choices.length;
    reset.disabled = shown === choices.length;
    button.classList.toggle("customized", !reset.disabled);
    button.title = t("Visible resources") + " · " + count.textContent;
    button.setAttribute("aria-label", button.title);
    apply(shown);
    if (button.getAttribute("aria-expanded") === "true") positionListTool();
  }
  function filter() {
    const query = search.value.trim().toLowerCase();
    for (const {name, types, item, hint} of choices) {
      const matchName = name.toLowerCase().includes(query);
      const matches = matchName ? types :
        types.filter(type => type.toLowerCase().includes(query));
      item.hidden = !matchName && !matches.length;
      hint.textContent = matches.join(", ");
    }
    empty.hidden = choices.some(choice => !choice.item.hidden);
    list.scrollTop = 0;
  }
  search.oninput = () => {
    filter();
    // Clearing a search can grow a menu that opened above the trigger.
    if (picker.parentElement.getBoundingClientRect().bottom > window.innerHeight - 8) positionListTool();
  };
  reset.onclick = () => {
    visibility.showAll();
    sync();
  };
  button.addEventListener("click", () => {
    if (button.getAttribute("aria-expanded") !== "true") return;
    search.value = "";
    filter();
    positionListTool();
    if (!search.hidden && matchMedia("(pointer: fine)").matches) search.focus({preventScroll: true});
  });
  return groups => {
    const names = groups.map(group => group.name);
    choices = groups.map(group => {
      const {name} = group;
      const types = group.types.map(type => type.name).filter(Boolean);
      const item = el("div", null, "gres-choice");
      const label = el("label"), box = el("input"), hint = el("span", null, "gres-hint");
      box.type = "checkbox";
      box.value = name;
      box.onchange = () => {
        visibility.set(name, box.checked);
        sync();
      };
      const title = resourceTitle(name);
      box.setAttribute("aria-label", title);
      label.append(box, el("span", title), hint);
      label.title = [title, ...types].join(" · ");
      const only = el("button", t("Only"));
      only.type = "button";
      only.hidden = groups.length < 2;
      only.setAttribute("aria-label", t("Only") + " " + title);
      only.onclick = () => {
        visibility.only(name, names);
        sync();
      };
      item.append(label, only);
      return {name, types, item, box, hint};
    });
    list.replaceChildren(...choices.map(choice => choice.item));
    search.hidden = choices.length <= 6;
    if (search.hidden) search.value = "";
    filter();
    sync();
  };
}

// Shares the nodes card's response and lifetime, including permission changes.
export function homeGres(container, icon, options) {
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
  const titleRow = el("div", null, "gres-title");
  const tools = el("div", null, "gres-tools");
  tools.hidden = true;
  titleRow.append(heading, tools);
  first.append(titleRow);
  header.append(first, status);
  const columns = ["Allocation rate", "Allocated / configured", "Unallocated", "Nodes"]
    .map(name => el("th", t(name)));
  const warning = el("small", t("Refresh failed. Showing the last count."));
  warning.hidden = true;
  panel.append(table, warning);
  container.append(panel);

  let lastNodes, previous, structure, rows;
  const expanded = new Map();
  const setChoices = resourcePicker(tools, options, shown => {
    rows.forEach(({body}, i) => { body.hidden = !options.visibility.visible(previous[i].name); });
    if (shown) {
      if (status.parentNode) {
        status.remove();
        header.append(...columns);
      }
    } else {
      for (const column of columns) column.remove();
      status.textContent = t(rows.length ? "All resources hidden" : "No GRES reported");
      header.append(status);
    }
  });
  return {
    update(nodes) {
      warning.hidden = true;
      if (nodes === lastNodes) return;
      const groups = summarizeGres(nodes);
      lastNodes = nodes;
      if (sameData(groups, previous)) return;
      previous = groups;
      // Keep the buttons, focus and disclosure state during allocation updates.
      const keys = groups.map(g => [g.name, ...g.types.map(type => type.name)]);
      if (!sameData(keys, structure)) {
        structure = keys;
        for (const body of [...table.tBodies]) body.remove();
        rows = groups.map(group => resourceGroup(table, group, expanded));
        setChoices(groups);
      }
      groups.forEach((group, index) => rows[index].update(group));
    },
    failed() {
      if (!previous) status.textContent = t("Unavailable");
      else warning.hidden = false;
    },
  };
}
