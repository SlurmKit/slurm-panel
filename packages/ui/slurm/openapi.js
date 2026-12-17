export function resolveSchema(schema, document) {
  if (!schema?.$ref) return schema || {};
  return (
    schema.$ref
      .slice(2)
      .split("/")
      .reduce((obj, k) => obj?.[k], document) || schema
  );
}

function compareVersion(a, b) {
  const parts = (s) => s.slice(1).split(".").map(Number);
  const x = parts(a),
    y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++)
    if (x[i] !== y[i]) return (y[i] || 0) - (x[i] || 0);
  return 0;
}
const bodyOnlyWrites = new Set(["qos", "clusters", "wckeys", "users_association"]);

export function catalog(doc) {
  return Object.entries(doc.paths || {})
    .flatMap(([path, item]) => {
      return Object.entries(item).flatMap(([key, op]) => {
        if (!["get", "post", "put", "patch", "delete"].includes(key)) return [];
        // Older plugin specs use relative paths and a versioned servers[].url.
        const servers = op.servers ?? item.servers ?? doc.servers ?? [];
        const serverPath = servers.length
          ? new URL(servers[0].url, "http://localhost").pathname
          : "";
        const pattern = /^\/(?:slurm|slurmdb|util)\/(v[\d.]+)\//;
        const route = pattern.test(path)
          ? path
          : serverPath.replace(/\/$/, "") + path;
        const version = route.match(pattern)?.[1];
        if (!version) return [];
        // These slurmdbd endpoints advertise search filters on POST but reject queries alongside JSON.
        const resource = route.match(/^\/slurmdb\/v[\d.]+\/([^/]+)\/?$/)?.[1];
        const bodyOnly = key === "post" && op.requestBody && bodyOnlyWrites.has(resource);
        const params = new Map();
        for (const entry of [
          ...(item.parameters || []),
          ...(op.parameters || []),
        ]) {
          const p = resolveSchema(entry, doc);
          if (bodyOnly && p.in === "query") continue;
          params.set(p.in + "." + p.name, p);
        }
        return [
          {
            path: route,
            method: key.toUpperCase(),
            version,
            op,
            params: [...params.values()],
          },
        ];
      });
    })
    .sort(
      (a, b) =>
        compareVersion(a.version, b.version) || a.path.localeCompare(b.path),
    );
}
