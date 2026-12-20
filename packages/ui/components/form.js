import { apiField, t } from "../i18n/index.js";
import { jobFilters, jobRequirements, requiredInputs } from "../slurm/validation.js";
import { listEntries, localTimeLabel, numberField } from "./field-controls.js";
import { batchOptions } from "../slurm/batch-script.js";

const inputLabels = {
  job: "Job", jobs: "Job components", hetjob: "Job components", array: "Array indices",
  standard_output: "Standard output", standard_error: "Standard error",
  script: "Job script", current_working_directory: "Working directory", environment: "Environment variables",
  account: "Account", partition: "Partition", qos: "QoS", time_limit: "Time limit", tasks: "Tasks",
  time_minimum: "Minimum run time", minimum_nodes: "Minimum nodes", maximum_nodes: "Maximum nodes",
  standard_input: "Standard input", dependency: "Dependency", priority: "Priority", comment: "Comment",
  cpus_per_task: "CPUs per task", nodes: "Node count or range", memory_per_cpu: "Memory per CPU",
  memory_per_node: "Memory per node", required_nodes: "Required nodes", excluded_nodes: "Excluded nodes",
  begin_time: "Earliest start", deadline: "Deadline", end_time: "End time", start_time: "Start time",
  duration: "Duration", node_count: "Nodes", node_list: "Node list", core_count: "Cores",
  users: "Allowed users", groups: "Allowed groups", accounts: "Allowed accounts", flags: "Flags",
  licenses: "Licenses", tres: "Trackable resources", burst_buffer: "Burst buffer",
  allowed_partitions: "Allowed partitions", reservations: "Reservations", reservation: "Reservation",
};
const jobFields = ["name", "partition", "account", "qos", "reservation", "time_limit",
  "tasks", "cpus_per_task", "nodes", "memory_per_node", "memory_per_cpu"];
const stringLists = ["node_list", "required_nodes", "excluded_nodes", "accounts", "users", "groups", "allowed_partitions", "licenses"];

export function formLabel(resource, key, translate = t, nested = false) {
  const reservation = ["slurm/reservation", "slurm/reservations"].includes(resource);
  if (reservation || ["slurm/job/submit", "slurm/job/allocate"].includes(resource)) {
    if (key === "name") {
      if (reservation) return translate(nested ? "Resource name" : "Reservation name");
      return translate("Job name");
    }
    if (Object.hasOwn(inputLabels, key)) return translate(inputLabels[key]);
  }
  return apiField(key);
}

// Show common fields immediately while keeping optional values out of partial updates.
export function bodyEditor(root, schema, resolve, translate, initial, resource = "", loadQos) {
  const reservation = ["slurm/reservation", "slurm/reservations"].includes(resource);
  const submission = resource === "slurm/job/submit";
  const sharedScript = submission && resolve(schema).properties?.script;
  const jobRequest = submission || resource === "slurm/job/allocate";
  root.classList.toggle("guided-fields", jobRequest || reservation);
  // Some Slurm versions describe these inputs without listing them in required.
  const primaryFields = {
    "slurm/job/submit": ["script", "job", "jobs"],
    "slurm/job/allocate": ["job", "hetjob"],
    "slurm/jobs": jobFilters,
    "slurm/jobs/requeue": ["flags"],
    "slurm/nodes": ["state"],
    "slurmdb/accounts_association": ["account"],
  };
  function element(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function button(label, action) {
    const node = element("button", translate(label));
    node.type = "button";
    node.onclick = action;
    return node;
  }
  function allowedQos(row, initial = []) {
    const selected = new Set(initial);
    const items = element("div");
    items.className = "allowed-qos";
    const select = element("select");
    select.setAttribute("aria-label", translate("Add QoS"));
    row.append(element("legend", translate("Allowed QoS")), items, select);
    let names = [];
    function render(placeholder) {
      items.replaceChildren();
      for (const name of selected) {
        const remove = button("Remove", () => {
          selected.delete(name);
          render();
        });
        remove.textContent = name + " ×";
        remove.setAttribute("aria-label", translate("Remove") + " " + name);
        items.append(remove);
      }
      select.replaceChildren(new Option(translate(placeholder || "Add QoS"), ""));
      for (const name of names) if (!selected.has(name)) select.add(new Option(name, name));
      select.disabled = select.options.length === 1;
    }
    select.onchange = () => {
      if (select.value) selected.add(select.value);
      render();
    };
    render("Loading…");
    loadQos().then(values => {
      names = new Set([...initial, ...values]);
      render();
    }).catch(() => {
      names = initial;
      render("Could not load QoS policies");
    });
    return () => {
      if (initial.length === selected.size && initial.every(name => selected.has(name))) return undefined;
      if (!selected.size) throw Error(translate("Select at least one QoS"));
      return [...selected];
    };
  }
  const commonKeys = [
    "name", "script", "account", "user", "cluster", "partition", "qos", "time_limit",
    "description", "organization", "reason", "state", "comment", "priority",
    "start_time", "end_time", "node_list", "tasks", "cpus_per_task",
  ];
  const ancestors = new WeakMap();
  const reservationKeys = [
    "reservation", "reservations", "name", "start_time", "end_time", "duration",
    "partition", "node_count", "core_count", "node_list", "users", "accounts", "groups",
    "licenses", "tres", "flags", "burst_buffer", "qos", "allowed_partitions",
  ];
  const inputLabel = (key, nested = false) => formLabel(resource, key, translate, nested);
  function listField(row, key, label, required) {
    const environment = key === "environment";
    const hosts = ["node_list", "required_nodes", "excluded_nodes"].includes(key);
    const input = element(environment ? "textarea" : "input");
    input.setAttribute("aria-label", label);
    input.placeholder = hosts ? "node[01-04,08],gpu01" : translate("Separate with commas");
    if (environment) {
      input.placeholder = "PATH=/usr/local/bin:/usr/bin:/bin";
      input.spellcheck = false;
      input.rows = 2;
    }
    input.required = required;
    row.append(input);
    if (environment) {
      const hints = element("div");
      hints.className = "environment-help";
      const example = button("Insert example PATH", () => {
        if (input.value.trim()) return;
        input.value = input.placeholder;
        input.dispatchEvent(new Event("input", {bubbles: true}));
        input.focus();
      });
      input.addEventListener("input", () => { example.hidden = Boolean(input.value.trim()); });
      hints.append(element("small", translate("One NAME=value per line.")), example);
      row.append(hints);
    } else input.dataset.list = hosts ? "hosts" : "csv";
    return () => {
      const items = environment ? input.value.split(/\r?\n/).filter(line => line.trim()) : listEntries(input.value, hosts);
      return items.length ? items : undefined;
    };
  }
  function advancedSearch(details, fields) {
    const search = element("input");
    search.type = "search";
    search.placeholder = translate("Search fields");
    search.setAttribute("aria-label", search.placeholder);
    const empty = element("p", translate("No matching fields"));
    empty.hidden = true;
    fields.before(search);
    details.append(empty);
    search.oninput = () => {
      const normalize = text => text.toLowerCase().replace(/[ _-]/g, "");
      const query = normalize(search.value.trim());
      for (const row of fields.children) {
        row.hidden = !normalize(row.dataset.field + " " + row.title + " " + row.textContent).includes(query);
      }
      empty.hidden = !!fields.querySelector(":scope > :not([hidden])");
    };
  }
  function jobMode(rows, props, entries, multi) {
    const select = element("select");
    const label = element("label", translate("Job type"));
    select.add(new Option(translate("Single job"), "job"));
    select.add(new Option(translate("Heterogeneous job"), multi));
    label.className = "job-mode";
    label.append(select);
    rows.before(label);
    const groups = new Map();
    function switchMode() {
      const key = select.value;
      if (!groups.has(key)) {
        const row = element("fieldset");
        row.dataset.field = key;
        row.className = "wide-field job-component";
        rows.append(row);
        const read = field(row, props[key], initial?.[key] ?? (key === "job" ? {} : [{}]), false, true, 1);
        groups.set(key, row);
        entries.set(key, () => key === select.value ? read() : undefined);
      }
      for (const [name, group] of groups) group.disabled = group.hidden = name !== key;
    }
    if (initial?.[multi]) select.value = multi;
    select.onchange = switchMode;
    switchMode();
  }
  function scriptOptions() {
    const script = root.querySelector('[data-field="script"] textarea');
    const single = root.querySelector('[data-field="job"]');
    if (!script || !single) return;
    script.spellcheck = false;
    const actions = element("div");
    actions.className = "script-options";
    script.closest("fieldset").append(actions);
    const legend = script.closest("fieldset").querySelector("legend");
    let previousScript, parsed;
    function refresh() {
      const first = single.hidden ? root.querySelector(".job-component:not([hidden]) > div > fieldset") : single;
      const external = first?.querySelector('[data-field="flags"] option[value="EXTERNAL_JOB"]:checked');
      script.required = !external;
      legend.textContent = inputLabel("script") + (script.required ? " *" : "");
      actions.replaceChildren();
      if (script.value !== previousScript) {
        previousScript = script.value;
        parsed = batchOptions(previousScript);
      }
      const {options} = parsed;
      const skipped = [...parsed.skipped];
      if (!options.size && !skipped.length) return;
      if (single.hidden) {
        actions.append(element("small", translate("Set #SBATCH options on each job component.")));
        return;
      }
      const fill = [];
      for (const [key, {flag, value}] of options) {
        const field = single.querySelector('[data-field="' + key + '"]');
        const input = field?.querySelector("input");
        const unit = field?.querySelector(".value-control select");
        const otherMemory = key === "memory_per_cpu" ? "memory_per_node" : "memory_per_cpu";
        const conflict = key.startsWith("memory_per_") && single.querySelector('[data-field="' + otherMemory + '"] input')?.value;
        if (!input || input.disabled || conflict || (unit && unit.selectedIndex !== 0)) skipped.push(flag);
        else if (!input.value) fill.push({input, flag, value});
        else if (input.value !== value) skipped.push(flag);
      }
      if (fill.length) {
        const apply = button("Fill empty fields", () => {
          for (const {input, value} of fill) {
            input.value = value;
            input.dispatchEvent(new Event("input", {bubbles: true}));
          }
        });
        actions.append(apply, element("small", fill.map(item => item.flag).join(", ")));
      }
      if (skipped.length) actions.append(element("small", translate("Review manually") + " · " + skipped.join(", ")));
    }
    const formFields = script.closest(".schema-fields");
    formFields.addEventListener("input", refresh);
    formFields.addEventListener("click", event => {
      if (event.target.closest("button")) refresh();
    });
    root.querySelector(".job-mode select")?.addEventListener("change", refresh);
    refresh();
  }
  function field(parent, definition, value, optional = false, requiredList = false, minimumItems = 0) {
    const s = resolve(definition);
    ancestors.set(parent, s);
    if (
      !s.properties &&
      (s.type === "object" || !s.type || s.oneOf || s.anyOf)
    ) {
      const fixed = s.type === "object";
      const type = element("select"),
        content = element("div");
      for (const k of [
        "string",
        "number",
        "boolean",
        "object",
        "array",
        "null",
      ])
        type.add(new Option(k, k));
      type.value = fixed
        ? "object"
        : Array.isArray(value)
          ? "array"
          : value === null
            ? "null"
            : typeof value === "undefined"
              ? "string"
              : typeof value;
      if (!fixed) {
        type.setAttribute("aria-label", translate("Value type"));
        parent.append(type);
      }
      parent.append(content);
      let read;
      function build(v) {
        content.replaceChildren();
        if (type.value === "object") {
          const pairs = new Set();
          const rows = element("div");
          function add(k, initial) {
            const row = element("fieldset"),
              name = element("input");
            name.placeholder = translate("Field name");
            name.value = k;
            name.required = true;
            const pair = { name };
            row.append(
              name,
              button("Remove", () => {
                pairs.delete(pair);
                row.remove();
              }),
            );
            rows.append(row);
            pair.read = field(
              row,
              typeof s.additionalProperties === "object"
                ? s.additionalProperties
                : {},
              initial,
            );
            pairs.add(pair);
          }
          content.append(
            rows,
            button("Add field", () => add("", undefined)),
          );
          for (const [k, val] of Object.entries(v || {})) add(k, val);
          read = () => {
            const entries = [...pairs].map((p) => [p.name.value, p.read()]);
            if (new Set(entries.map((e) => e[0])).size !== entries.length)
              throw Error(translate("Duplicate field name"));
            return Object.fromEntries(entries);
          };
        } else if (type.value === "null") read = () => null;
        else
          read = field(
            content,
            type.value === "array"
              ? { type: "array", items: {} }
              : { type: type.value },
            v,
          );
      }
      type.onchange = () => build(undefined);
      build(value);
      return () => read();
    }
    if (
      s.properties ||
      (s.type === "object" &&
        s.additionalProperties !== true &&
        s.additionalProperties === undefined)
    ) {
      const props = s.properties || {};
      const requiredFields = new Set(s.required || []);
      const container = parent === root ? "" : parent.closest("[data-field]")?.dataset.field;
      const implicit = requiredInputs(resource, container);
      for (const key of implicit) {
        if (props[key]) requiredFields.add(key);
      }
      const entries = new Map();
      const rows = element("div");
      rows.className = "schema-fields";
      const advanced = element("details");
      advanced.className = "field-picker";
      const extra = element("div");
      extra.className = "schema-fields";
      advanced.append(element("summary", translate("Advanced")), extra);
      function add(key, v, preview, destination) {
        const property = resolve(props[key]);
        const required = requiredFields.has(key);
        // A reservation batch contains reservation objects below `reservations`.
        // Their name is still the reservation name. Only the name inside a TRES
        // item needs the resource-specific label.
        const label = inputLabel(key, reservation && key === "name"
          ? container === "tres"
          : false);
        const title = required ? label + " *" : label;
        const scalar = ["string", "integer", "number", "boolean"].includes(property.type);
        const row = element("fieldset");
        row.dataset.field = key;
        const workingDirectory = jobRequest && key === "current_working_directory";
        if (!scalar || key === "script" || workingDirectory || (reservation && key === "name")) row.className = "wide-field";
        destination.append(row);
        if ((container === "associations" || parent === root) && key === "qos" && loadQos && property.items &&
            (v == null || (Array.isArray(v) && v.every(item => typeof item === "string")))) {
          destination.prepend(row);
          entries.set(key, allowedQos(row, v ?? []));
          return;
        }
        const description = props[key].description || property.description;
        if (label !== key || description) row.title = [label !== key && key, description].filter(Boolean).join(" · ");
        const wrapped = property.properties?.set && property.properties.number &&
          Object.keys(property.properties).every(name => ["set", "infinite", "number"].includes(name));
        let kind;
        if (jobRequest || reservation) {
          if (["start_time", "end_time", "begin_time", "deadline"].includes(key)) kind = "date";
          if (["duration", "time_limit", "time_minimum"].includes(key)) kind = "duration";
          if (["memory_per_node", "memory_per_cpu"].includes(key)) kind = "memory";
          if (["node_count", "core_count"].includes(key)) kind = "count";
        }
        if (v === undefined && (wrapped || (kind && property.type === "integer"))) {
          row.classList.toggle("wide-field", kind === "date");
          row.append(element("legend", title));
          entries.set(key, numberField(row, key, property, label, required, kind, props[key].$ref));
          return;
        }
        if ((reservation || jobRequest) && v === undefined && property.items &&
            resolve(property.items).type === "string" && !resolve(property.items).enum &&
            (stringLists.includes(key) || key === "environment")) {
          row.classList.toggle("wide-field", key === "environment" || key === "node_list");
          row.append(element("legend", title));
          entries.set(key, listField(row, key, label, required));
          return;
        }
        if (preview && !scalar) {
          const content = element("div");
          let read, edited = false;
          const markEdited = event => {
            if (edited || event.target.type === "search" || event.target.closest(".clear-field")?.querySelector("input[type=search]")) return;
            edited = true;
            content.dataset.optional = "edited";
            for (const control of content.querySelectorAll("[data-required]")) {
              if (control.closest("[data-optional]") === content) control.required = true;
            }
          };
          content.dataset.optional = "";
          content.addEventListener("input", markEdited);
          content.addEventListener("change", markEdited);
          content.addEventListener("click", e => {
            if (e.target.closest("button")) markEdited(e);
          });
          let ancestor = parent;
          while (ancestor && ancestors.get(ancestor) !== property) ancestor = ancestor.parentElement;
          if (ancestor) {
            const group = element("details");
            group.append(element("summary", label), content);
            row.append(group);
            group.ontoggle = () => {
              if (group.open && !read) read = field(content, property, undefined);
            };
          } else {
            row.append(element("legend", label), content);
            read = field(content, property, undefined);
            for (const control of content.querySelectorAll(":required")) {
              control.dataset.required = "";
              control.required = false;
            }
          }
          entries.set(key, () => edited && read ? read() : undefined);
          return;
        }
        const legend = element("legend", title);
        if (!preview && !required && !(submission && key === "script")) {
          legend.append(button("Remove", () => {
            row.remove();
            add(key, undefined, true, destination);
          }));
        }
        row.append(legend);
        const nonempty = required && (parent === root || container === "association_condition");
        entries.set(key, field(row, property, v, preview, required, nonempty ? 1 : 0));
        if (required && scalar) {
          const control = row.querySelector("input,select,textarea");
          control.required = true;
          if (control.type === "text") control.pattern = ".*\\S.*";
        }
        if (workingDirectory) {
          const input = row.querySelector("input");
          input.placeholder = translate("Path on the compute node");
        }
        if (jobRequest && key === "nodes" && property.type === "string")
          row.querySelector("input").placeholder = translate("e.g. 1 or 2-4");
        if (submission && key === "array" && property.type === "string")
          row.querySelector("input").placeholder = "0-99%10";
        if (jobRequest && ["tasks", "cpus_per_task"].includes(key) && property.type === "integer")
          row.querySelector("input").min = "1";
      }
      parent.append(rows);
      // Slurm applies the top-level script to the first component, including after reordering.
      const useSharedScript = sharedScript && (container === "job" || container === "jobs");
      const keys = Object.keys(props).filter(k => !(useSharedScript && k === "script") && !resolve(props[k]).readOnly);
      const multi = submission ? "jobs" : "hetjob";
      const switchJob = jobRequest && parent === root && keys.includes("job") && keys.includes(multi);
      const active = new Set([...requiredFields, ...Object.keys(value || {})]);
      if (switchJob) {
        active.delete("job");
        active.delete(multi);
      }
      for (const k of active) if (keys.includes(k)) add(k, value?.[k], false, rows);
      if (switchJob) jobMode(rows, props, entries, multi);
      let primary = parent === root ? primaryFields[resource] || [] : [];
      const component = jobRequest && ["job", "jobs", "hetjob"].includes(container);
      if (component) primary = [...(!sharedScript && submission ? ["script"] : []), ...jobFields,
        ...(submission ? ["array", "standard_output", "standard_error"] : [])];
      if (reservation && (parent === root || container === "reservations")) primary = reservationKeys;
      if (resource === "slurmdb/users_association" && container === "association_condition")
        primary = ["accounts", "wckeys", "clusters", "partitions"];
      if (container === "associations" && loadQos) primary = ["qos"];
      if (container === "qos" && ["slurmdb/qos", "slurmdb/config"].includes(resource)) primary = ["name", "id"];
      if (resource === "slurmdb/config" && parent === root)
        primary = ["accounts", "associations", "clusters", "qos", "tres", "users", "wckeys"];
      if (reservation && primary === reservationKeys && keys.includes("start_time")) rows.classList.add("reservation-fields");
      for (const key of primary) {
        if (switchJob && [multi, "job"].includes(key)) continue;
        if (!keys.includes(key) || entries.has(key)) continue;
        if (rows.classList.contains("reservation-fields")) {
          const section = {start_time: "Time window", partition: "Resources", users: "Access"};
          if (section[key]) rows.append(element("h3", translate(section[key])));
        }
        if (component && key === "tasks") rows.append(element("h3", translate("Resources")));
        if (component && key === "array") rows.append(element("h3", translate("Job array and output")));
        add(key, undefined, true, rows);
      }
      const optionalScalars = keys.filter(k => !entries.has(k) &&
        ["string", "integer", "number", "boolean"].includes(resolve(props[k]).type));
      const common = commonKeys.filter(k => optionalScalars.includes(k));
      const visible = keys.length <= 6 ? optionalScalars :
        common.length ? common.slice(0, 6) : optionalScalars.slice(0, 3);
      if (!component && (!reservation || !entries.size))
        for (const key of visible) add(key, undefined, true, rows);
      const remaining = keys.filter(k => !entries.has(k) && !(switchJob && [multi, "job"].includes(k)));
      if (remaining.length) {
        if (parent.closest(".field-picker")) {
          for (const k of remaining) add(k, undefined, true, rows);
        } else {
          parent.append(advanced);
          advanced.ontoggle = () => {
            if (advanced.open && !extra.childElementCount) {
              for (const k of remaining) add(k, undefined, true, extra);
              if (remaining.length > 8) advancedSearch(advanced, extra);
            }
          };
        }
      }
      if (jobRequest && implicit.includes("current_working_directory")) {
        // Each heterogeneous component has its own container and flags.
        const updateRequirements = () => {
          if (parent.dataset.optional === "") return;
          const required = jobRequirements({
            flags: entries.get("flags")?.(),
            container: entries.get("container")?.(),
            container_id: entries.get("container_id")?.(),
          }, submission);
          for (const key of implicit) {
            const row = rows.querySelector(`:scope > [data-field="${key}"]`);
            if (!row) continue;
            const needed = required.includes(key) || Boolean(s.required?.includes(key));
            row.querySelector("legend").textContent = inputLabel(key) + (needed ? " *" : "");
            for (const input of row.querySelectorAll("input, textarea")) input.required = needed;
          }
        };
        for (const event of ["input", "change", "click"]) parent.addEventListener(event, updateRequirements);
        updateRequirements();
      }
      return () =>
        Object.fromEntries([...entries].map(([k, read]) => [k, read()]).filter(([, v]) => v !== undefined));
    }
    if (s.type === "array" || s.items) {
      const rows = element("div"),
        readers = new Map();
      const environment = submission && parent.dataset.field === "environment";
      const minimum = Math.max(s.minItems || 0, minimumItems);
      function add(v) {
        const row = element("fieldset"),
          legend = element("legend");
        legend.append(
          button("Remove", () => {
            row.remove();
            readers.delete(row);
          }),
        );
        row.append(legend);
        rows.append(row);
        readers.set(row, field(row, s.items || {}, v));
        const input = row.querySelector(":scope > input, :scope > select, :scope > textarea");
        if (input && (requiredList || minimum || reservation || resource === "slurmdb/users_association" || resource === "slurm/jobs")) {
          input.required = true;
          if (input.type === "text") input.pattern = ".*\\S.*";
        }
        if (input && environment) input.placeholder = translate("NAME=value");
      }
      parent.append(
        rows,
        button(jobRequest && ["jobs", "hetjob"].includes(parent.dataset.field) ? "Add component" : "Add item", () => add(undefined)),
      );
      (value || []).forEach(add);
      if (!readers.size && (requiredList || minimum) && !parent.hasAttribute("data-optional")) add(undefined);
      return () => {
        if (readers.size < minimum) {
          const name = parent.closest("[data-field]")?.dataset.field || translate("Items");
          throw Error(apiField(name) + " · " + translate("Minimum items") + " " + minimum);
        }
        if (!readers.size && ["slurm/job/submit", "slurm/job/allocate"].includes(resource) &&
            ["jobs", "hetjob"].includes(parent.closest("[data-field]")?.dataset.field)) return undefined;
        return [...readers.values()].map(read => read());
      };
    }

    const enumValues = s.enum || (s.type === "boolean" ? [true, false] : null);
    const control = element(
      enumValues
        ? "select"
        : parent.dataset.field === "script" || s.format === "multiline"
          ? "textarea"
          : "input",
    );
    if (enumValues) {
      if (optional) control.add(new Option("—", ""));
      for (const v of enumValues) control.add(new Option(String(v), String(v)));
    }
    if (["number", "integer"].includes(s.type)) {
      if (!enumValues) control.type = "number";
      control.step = s.type === "integer" ? "1" : "any";
    }
    if (value !== undefined) control.value = String(value);
    control.setAttribute(
      "aria-label",
      inputLabel(parent.dataset.field || s.type || "JSON"),
    );
    parent.append(control);
    let touched = false;
    control.addEventListener("input", () => { touched = true; });
    return () => {
      if (optional && control.value === "" &&
          (jobRequest || !touched || s.type !== "string" || enumValues)) return undefined;
      if (enumValues) return enumValues.find(v => String(v) === control.value);
      if (s.type === "boolean") return control.value === "true";
      if (["number", "integer"].includes(s.type)) {
        const n = control.valueAsNumber;
        if (!Number.isFinite(n) || !control.validity.valid)
          throw Error(translate("Enter a valid number"));
        return n;
      }
      return control.value;
    };
  }
  root.replaceChildren();
  const hints = {
    "slurm/new/node": "Specify NodeName and set State to CLOUD, FUTURE or EXTERNAL.",
    "slurm/jobs": "Enter a job ID or a job filter before canceling jobs.",
    "slurm/job/allocate": "Enter a working directory accessible on the compute node.",
    "slurmdb/users_association": "Specify an account or workload key in the association or user defaults.",
    "slurmdb/qos": "Enter a name for each new QoS policy or an ID for an existing policy.",
    "slurmdb/tres": "Slurm 26.05 release builds disable TRES updates.",
  };
  if (hints[resource]) {
    const hint = element("p", translate(hints[resource]));
    hint.className = "hint";
    root.append(hint);
  }
  if (reservation) {
    const hint = element("p", translate("For a new reservation, specify the time window, resources and who can use them. For an update, enter the name and only the fields to change.") + " " + localTimeLabel());
    hint.className = "hint";
    root.append(hint);
  }
  const read = field(root, schema, initial);
  if (sharedScript) scriptOptions();
  return read;
}
