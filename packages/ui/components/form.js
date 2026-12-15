// Show common fields immediately while keeping optional values out of partial updates.
export function bodyEditor(root, schema, resolve, translate, initial, showAll = false) {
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
  const commonKeys = [
    "name", "script", "account", "user", "cluster", "partition", "qos", "time_limit",
    "description", "organization", "reason", "state", "comment", "priority",
    "start_time", "end_time", "node_list", "tasks", "cpus_per_task",
  ];
  const ancestors = new WeakMap();
  function field(parent, definition, value, optional = false) {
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
        const scalar = ["string", "integer", "number", "boolean"].includes(property.type);
        const row = element("fieldset");
        row.dataset.field = key;
        if (!scalar || key === "script") row.className = "wide-field";
        destination.append(row);
        if (property.description) row.title = property.description;
        if (preview && !scalar) {
          const content = element("div");
          let read, edited = false;
          const markEdited = () => { edited = true; };
          content.addEventListener("input", markEdited);
          content.addEventListener("change", markEdited);
          content.addEventListener("click", e => {
            if (e.target.closest("button")) markEdited();
          });
          let ancestor = parent;
          while (ancestor && ancestors.get(ancestor) !== property) ancestor = ancestor.parentElement;
          if (ancestor) {
            const group = element("details");
            group.append(element("summary", key), content);
            row.append(group);
            group.ontoggle = () => {
              if (group.open && !read) read = field(content, property, undefined);
            };
          } else {
            row.append(element("legend", key), content);
            read = field(content, property, undefined);
          }
          entries.set(key, () => edited && read ? read() : undefined);
          return;
        }
        const legend = element("legend", key);
        if (!preview && !s.required?.includes(key)) {
          legend.append(button("Remove", () => {
            row.remove();
            add(key, undefined, true, destination);
          }));
        }
        row.append(legend);
        entries.set(key, field(row, property, v, preview));
      }
      parent.append(rows);
      const keys = Object.keys(props).filter(k => !resolve(props[k]).readOnly);
      const active = new Set([...(s.required || []), ...Object.keys(value || {})]);
      for (const k of active) if (keys.includes(k)) add(k, value?.[k], false, rows);
      const optionalScalars = keys.filter(k => !active.has(k) &&
        ["string", "integer", "number", "boolean"].includes(resolve(props[k]).type));
      const common = commonKeys.filter(k => optionalScalars.includes(k));
      for (const k of (keys.length <= 6 ? optionalScalars :
        common.length ? common.slice(0, 6) : optionalScalars.slice(0, 3))) add(k, undefined, true, rows);
      const remaining = keys.filter(k => !entries.has(k));
      if (remaining.length) {
        if (showAll || parent.closest(".field-picker")) {
          for (const k of remaining) add(k, undefined, true, rows);
        } else {
          parent.append(advanced);
          advanced.ontoggle = () => {
            if (advanced.open && !extra.childElementCount)
              for (const k of remaining) add(k, undefined, true, extra);
          };
        }
      }
      return () =>
        Object.fromEntries([...entries].map(([k, read]) => [k, read()]).filter(([, v]) => v !== undefined));
    }
    if (s.type === "array" || s.items) {
      const rows = element("div"),
        readers = new Map();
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
      }
      parent.append(
        rows,
        button("Add item", () => add(undefined)),
      );
      (value || []).forEach(add);
      return () => [...readers.values()].map((read) => read());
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
      parent.dataset.field || s.type || "JSON",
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
  return field(root, schema, initial);
}
