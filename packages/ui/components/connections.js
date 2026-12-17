import { normalize } from "../slurm/client.js";

const prefix = "slurm-panel.profile.";
const validId = /^[a-f0-9]{24}$/;

function newId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), byte =>
    byte.toString(16).padStart(2, "0")).join("");
}

export function profiles() {
  const result = [];
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue;
      try {
        const profile = JSON.parse(localStorage.getItem(key));
        if (validId.test(profile.cluster) && validId.test(profile.key) &&
            key === prefix + profile.key && normalize(profile.endpoint) === profile.endpoint &&
            typeof profile.token === "string" && typeof profile.name === "string")
          result.push(profile);
      } catch {
        continue;
      }
    }
  } catch {
    return [];
  }
  return result.sort((left, right) => right.updated - left.updated);
}

export function saveProfile(profile) {
  if (!profile.rememberAddress && !profile.token) {
    localStorage.removeItem(prefix + profile.key);
    return;
  }
  localStorage.setItem(prefix + profile.key, JSON.stringify({...profile, updated: Date.now()}));
}

export function identify(endpoint, token, active) {
  const matches = profiles().filter(profile => profile.endpoint === endpoint);
  const saved = matches.find(profile => profile.token === token);
  if (saved) return saved;
  const previous = active?.endpoint === endpoint ? active : null;
  return {
    cluster: previous?.cluster || matches[0]?.cluster || newId(),
    key: previous?.token === token ? previous.key : newId(),
  };
}

export function migrateProfile() {
  const addressKey = "slurm-panel.address";
  const tokenKey = "slurm-panel.credential";
  try {
    const address = localStorage.getItem(addressKey);
    const saved = JSON.parse(localStorage.getItem(tokenKey));
    const endpoints = new Set([saved?.endpoint, address].filter(Boolean));
    for (const endpoint of endpoints) {
      const url = normalize(endpoint);
      const token = endpoint === saved?.endpoint && typeof saved.token === "string" ? saved.token : "";
      if (profiles().some(item => item.endpoint === url && item.token === token)) continue;
      saveProfile({...identify(url, token), endpoint: url, token, name: "", version: "",
        rememberAddress: endpoint === address});
    }
    localStorage.removeItem(addressKey);
    localStorage.removeItem(tokenKey);
  } catch {
    return;
  }
}

export function routeHash(profile, page, detail) {
  const base = `#/clusters/${profile.cluster}/keys/${profile.key}/${page}`;
  return detail ? `${base}/${detail.resource}/${encodeURIComponent(detail.id)}` : base;
}

export function readRoute(hash, pages) {
  const parts = hash.split("/");
  if (![6, 8].includes(parts.length) || parts[0] !== "#" ||
      parts[1] !== "clusters" || parts[3] !== "keys" ||
      !validId.test(parts[2]) || !validId.test(parts[4]) || !Object.hasOwn(pages, parts[5])) return null;
  const route = {cluster: parts[2], key: parts[4], page: parts[5]};
  if (parts.length === 8) {
    try {
      route.id = decodeURIComponent(parts[7]);
    } catch {
      return null;
    }
    if (!route.id || !["job", "node", "partition", "reservation", "cluster", "qos", "account", "user"].includes(parts[6])) return null;
    route.resource = parts[6];
  }
  return route;
}

export function sameProfile(left, right) {
  return Boolean(left?.key && left.key === right?.key && left.cluster === right.cluster);
}
