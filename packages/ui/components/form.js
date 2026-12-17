import { apiField } from "../i18n/index.js";
import { jobFilters, jobRequirements, requiredInputs } from "../slurm/validation.js";

// Show common fields immediately while keeping optional values out of partial updates.
export function bodyEditor(root, schema, resolve, translate, initial, resource = "", loadQos) {
  const reservation = ["slurm/reservation", "slurm/reservations"].includes(resource);
  const submission = resource === "slurm/job/submit";
  const sharedScript = submission && resolve(schema).properties?.script;
  const jobRequest = submission || resource === "slurm/job/allocate";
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
    "reservation", "reservations", "name", "start_time", "duration", "end_time",
    "partition", "node_count", "node_list", "core_count", "users", "accounts", "groups",
    "licenses", "tres", "flags", "burst_buffer", "qos", "allowed_partitions",
  ];
  function reservationNumber(row, key, property, required) {
    const input = element("input");
    input.type = "number";
    input.step = "1";
    input.min = "0";
    input.required = required;
    input.setAttribute("aria-label", apiField(key));
    if (key === "duration") input.placeholder = translate("Minutes");
    if (key === "start_time" || key === "end_time") input.placeholder = translate("Unix timestamp");
    row.append(input);
    const unlimited = element("input");
    if (property.properties.infinite) {
      const label = element("label");
      unlimited.type = "checkbox";
      unlimited.onchange = () => { input.disabled = unlimited.checked; };
      label.append(unlimited, document.createTextNode(translate("Unlimited")));
      row.append(label);
    }
    return () => {
      if (unlimited.checked) return {infinite: true};
      if (!input.value) return undefined;
      return {set: true, number: input.valueAsNumber};
    };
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
        const label = apiField(key);
        const title = required ? label + " *" : label;
        const scalar = ["string", "integer", "number", "boolean"].includes(property.type);
        const row = element("fieldset");
        row.dataset.field = key;
        const workingDirectory = jobRequest && key === "current_working_directory";
        if (!scalar || key === "script" || workingDirectory) row.className = "wide-field";
        destination.append(row);
        if ((container === "associations" || parent === root) && key === "qos" && loadQos && property.items &&
            (v == null || (Array.isArray(v) && v.every(item => typeof item === "string")))) {
          destination.prepend(row);
          entries.set(key, allowedQos(row, v ?? []));
          return;
        }
        const description = props[key].description || property.description;
        if (label !== key || description) row.title = [label !== key && key, description].filter(Boolean).join(" · ");
        if (reservation && reservationKeys.includes(key) && v === undefined &&
            property.properties?.set && property.properties.number) {
          row.classList.remove("wide-field");
          row.append(element("legend", title));
          entries.set(key, reservationNumber(row, key, property, required));
          return;
        }
        if (preview && !scalar) {
          const content = element("div");
          let read, edited = false;
          const markEdited = () => {
            if (edited) return;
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
            if (e.target.closest("button")) markEdited();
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
        if (!preview && !required) {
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
      }
      parent.append(rows);
      // Slurm applies the top-level script to the first component, including after reordering.
      const useSharedScript = sharedScript && (container === "job" || container === "jobs");
      const keys = Object.keys(props).filter(k => !(useSharedScript && k === "script") && !resolve(props[k]).readOnly);
      const active = new Set([...requiredFields, ...Object.keys(value || {})]);
      for (const k of active) if (keys.includes(k)) add(k, value?.[k], false, rows);
      let primary = parent === root ? primaryFields[resource] || [] : [];
      if (reservation && (parent === root || container === "reservations")) primary = reservationKeys;
      if (resource === "slurmdb/users_association" && container === "association_condition")
        primary = ["accounts", "wckeys", "clusters", "partitions"];
      if (container === "associations" && loadQos) primary = ["qos"];
      if (container === "qos" && ["slurmdb/qos", "slurmdb/config"].includes(resource)) primary = ["name", "id"];
      if (resource === "slurmdb/config" && parent === root)
        primary = ["accounts", "associations", "clusters", "qos", "tres", "users", "wckeys"];
      for (const key of primary) {
        if (keys.includes(key) && !entries.has(key)) add(key, undefined, true, rows);
      }
      const optionalScalars = keys.filter(k => !entries.has(k) &&
        ["string", "integer", "number", "boolean"].includes(resolve(props[k]).type));
      const common = commonKeys.filter(k => optionalScalars.includes(k));
      const visible = keys.length <= 6 ? optionalScalars :
        common.length ? common.slice(0, 6) : optionalScalars.slice(0, 3);
      if (!reservation || !entries.size)
        for (const key of visible) add(key, undefined, true, rows);
      const remaining = keys.filter(k => !entries.has(k));
      if (remaining.length) {
        if (parent.closest(".field-picker")) {
          for (const k of remaining) add(k, undefined, true, rows);
        } else {
          parent.append(advanced);
          advanced.ontoggle = () => {
            if (advanced.open && !extra.childElementCount)
              for (const k of remaining) add(k, undefined, true, extra);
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
            row.querySelector("legend").textContent = apiField(key) + (needed ? " *" : "");
            for (const input of row.querySelectorAll("input")) input.required = needed;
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
        button("Add item", () => add(undefined)),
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
      apiField(parent.dataset.field || s.type || "JSON"),
    );
    parent.append(control);
    let touched = false;
    control.addEventListener("input", () => { touched = true; });
    return () => {
      if (optional && control.value === "" &&
          (!touched || s.type !== "string" || enumValues)) return undefined;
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
  if (submission) {
    const hint = element("p", translate("For a standard batch job, enter a working directory on the compute node and at least one environment variable (NAME=value)."));
    hint.className = "hint";
    root.append(hint);
  }
  if (reservation) {
    const hint = element("p", translate("For a new reservation, specify the time window, resources and who can use them. For an update, enter the name and only the fields to change."));
    hint.className = "hint";
    root.append(hint);
  }
  return field(root, schema, initial);
}
