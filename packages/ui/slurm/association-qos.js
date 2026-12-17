// Association IDs are cluster-local. Older parsers may report zero for every ID.
export function sameAssociation(a, b) {
  return ['cluster', 'account', 'user', 'partition'].every(key => (a[key] || '') === (b[key] || '')) &&
    (!a.id || !b.id || a.id === b.id);
}

export function parentAssociation(row, rows) {
  const account = row.user ? row.account : row.parent_account;
  if (!account) return;
  const parents = rows.filter(item => item.cluster === row.cluster && item.account === account &&
    !item.user && !item.partition && !sameAssociation(item, row));
  if (parents.length === 1) return parents[0];
}

export function sameQos(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
  const names = new Set(right);
  return left.every(name => names.delete(name));
}

// Only classify association-local rules. A merged raw list may contain ancestor deltas.
export function localRules(values) {
  if (!Array.isArray(values) || values.some(name => typeof name !== 'string' || !/^[+-]?[^+\s,|-][^\s,|]*$/.test(name))) return;
  if (!values.length) return { inherited: true };
  const added = [], excluded = [], fixed = [];
  for (const name of values) {
    if (name.startsWith('+')) added.push(name.slice(1));
    else if (name.startsWith('-')) excluded.push(name.slice(1));
    else fixed.push(name);
  }
  if (new Set([...added, ...excluded, ...fixed]).size !== values.length) return;
  if (fixed.length) return fixed.length === values.length ? { fixed } : undefined;
  return { added, excluded };
}

export function parseRawLine(row, line) {
  const fields = line.trim().split('|');
  const expected = [row.cluster, String(row.id), row.account, row.user || '', row.partition || ''];
  if (fields.length !== 6 || !expected.every((value, i) => value === fields[i])) return;
  return localRules(fields[5] ? fields[5].split(',') : []);
}

export function rawQuery(op, row) {
  const names = op.params.filter(p => p.in === 'query').map(p => p.name);
  const raw = names.find(name => /^(Include the raw QOS or delta_qos|with_raw_qos|raw_qos)$/i.test(name));
  const local = names.find(name => /^(Exclude limits from parents|without_parent_limits|wopl)$/i.test(name));
  if (!raw || !local) return;
  const query = new URLSearchParams();
  for (const key of ['cluster', 'id', 'account', 'user']) {
    if (row[key] && names.includes(key)) query.set(key, row[key]);
  }
  query.set(raw, 'true');
  query.set(local, 'true');
  return op.path + '?' + query;
}

export async function readRules(op, row, read) {
  if (Object.hasOwn(row, 'raw_qos')) return localRules(row.raw_qos);
  const path = rawQuery(op, row);
  if (!path) return;
  const result = await read(path);
  if (result.warnings?.length) return;
  const matches = result.associations?.filter(item => sameAssociation(item, row));
  if (matches?.length !== 1) return;
  const record = matches[0];
  // Some parsers silently drop signed entries, even returning [] for an exclusion.
  // Only a dedicated raw field or intact signed rules provide usable evidence.
  if (Object.hasOwn(record, 'raw_qos')) return localRules(record.raw_qos);
  const rules = localRules(record.qos);
  if (rules?.added) return rules;
}

export function commands(row) {
  if (!Number.isSafeInteger(row.id) || row.id <= 0 || !row.cluster || !row.account ||
      ![row.cluster, row.account, row.user, row.partition].every(value => !value || /^[\w.@-]+$/.test(value))) return;
  const scope = `cluster=${row.cluster} id=${row.id}`;
  const inspect = `sacctmgr -nP show assoc WithRawQOSLevel WOPLimits where ${scope} format=Cluster,ID,Account,User,Partition,QOS`;
  const target = row.user ? `user where ${scope} name=${row.user} account=${row.account}` : `account where ${scope} name=${row.account}`;
  const partition = row.partition ? ` partition=${row.partition}` : '';
  return { inspect, restore: `sacctmgr modify ${target}${partition} set QOS=''` };
}
