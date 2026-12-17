// A GRES count may be followed by socket, device or shared-resource details
// containing commas, e.g. gpu:a100:2(IDX:0,3) or mps:75(25/100,50/100).
function parse(value, tres = false) {
  const groups = new Map();
  if (typeof value !== "string" || !value) return groups;
  for (let item of value.replace(/\([^()]*\)/g, "").split(",")) {
    item = item.trim();
    if (tres) {
      if (!item.startsWith("gres/") || !item.includes("=")) continue;
      item = item.slice(5).replace("=", ":");
    }
    const parts = item.split(":");
    const match = /^(\d+)([kmgtp]?)$/i.exec(parts.pop());
    if (!match) continue;
    const power = match[2] ? "KMGTP".indexOf(match[2].toUpperCase()) + 1 : 0;
    const count = Number(match[1]) * 1024 ** power;
    const noConsume = parts.at(-1)?.toLowerCase() === "no_consume";
    if (noConsume) parts.pop();
    if (!Number.isSafeInteger(count) || !parts.length || parts.length > 2 ||
        parts.some(part => !part || /[\s()=]/.test(part))) continue;
    const [name, type = ""] = parts;
    const group = groups.get(name) || {total: 0, types: new Map(), noConsume: false};
    group.noConsume ||= noConsume;
    // gres/gpu=4 is a roll-up of gres/gpu:a100=2,gres/gpu:h100=2.
    if (tres && !type) {
      group.reported = count;
    } else {
      group.total += count;
      group.types.set(type, (group.types.get(type) || 0) + count);
    }
    groups.set(name, group);
  }
  return groups;
}

function resources(gres, tres) {
  const groups = parse(gres);
  if (!tres) return groups;
  for (const [name, fallback] of parse(tres, true)) {
    const group = groups.get(name);
    if (!group) {
      // When the type breakdown is partial, keep any untyped remainder.
      if (fallback.reported != null && fallback.reported !== fallback.total) {
        if (fallback.reported < fallback.total) {
          fallback.types.clear();
          fallback.total = 0;
        }
        fallback.types.set("", fallback.reported - fallback.total);
        fallback.total = fallback.reported;
      }
      groups.set(name, fallback);
    } else if (group.types.size === 1 && group.types.has("") && fallback.total === group.total &&
        fallback.types.size && (fallback.reported == null || fallback.reported === group.total)) {
      group.reported = group.total;
      group.types = fallback.types;
    }
  }
  return groups;
}

function add(map, name, total, used, noConsume) {
  const row = map.get(name) || {name, total: 0, allocated: 0, nodes: 0, noConsume: false};
  row.nodes++;
  row.total += total;
  row.noConsume ||= noConsume;
  // A partial allocation sum would make missing data look like free capacity.
  row.allocated = row.allocated == null || used == null || noConsume ? null : row.allocated + used;
  map.set(name, row);
  return row;
}

export function summarizeGres(nodes) {
  const groups = new Map();
  // Nodes often share the same configuration and device layouts. Limit reuse
  // to this snapshot, with a bound for clusters reporting distinct TRES per node.
  const cache = new Map();
  function read(gres, tres) {
    const direct = typeof gres === "string" ? gres : "";
    const tracked = typeof tres === "string" && tres.includes("gres/") ? tres : "";
    const key = direct + "\0" + tracked;
    if (cache.has(key)) return cache.get(key);
    const result = resources(direct, tracked);
    if (cache.size < 256) cache.set(key, result);
    return result;
  }
  for (const node of nodes) {
    const configured = read(node.gres, node.tres);
    if (!configured.size) continue;
    const used = read(node.gres_used, node.tres_used);
    for (const [name, {total, types, noConsume}] of configured) {
      if (!total) continue;
      const usage = used.get(name);
      const partial = types.size > 1 && usage && usage.reported == null && !usage.types.has("") &&
        [...types.keys()].some(type => !usage.types.has(type));
      const allocated = partial ? null : usage?.total;
      const row = add(groups, name, total, allocated, noConsume);
      row.types ??= new Map();
      for (const [type, count] of types) {
        if (!count) continue;
        // An untyped allocation cannot be split between multiple models.
        let byType = type ? usage?.types.get(type) : null;
        if (types.size === 1 || allocated === 0) byType = allocated;
        add(row.types, type, count, byType, noConsume);
      }
    }
  }
  const byName = (a, b) => a.name.localeCompare(b.name, "en", {numeric: true});
  return [...groups.values()].sort(byName).map(row => ({
    ...row, types: [...row.types.values()].sort(byName),
  }));
}
