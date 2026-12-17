// Only page lists participate. Details, permission checks and actions always go
// straight to Slurm, including GET actions such as requeue and reconfigure.
export function createListReader(read) {
  const snapshots = new WeakMap();

  async function list(target, op, mode, signal, query = {}) {
    let cache = snapshots.get(target);
    if (!cache) snapshots.set(target, cache = new Map());
    const previous = cache.get(op.path);
    const key = query.key ?? op.path;
    const saved = previous?.key === key ? previous : null;
    const age = saved ? Date.now() - saved.time : Infinity;
    if (mode === "initial" && age >= 0 && age < 5000) return saved.result;

    let path = query.path || op.path;
    const stamp = saved?.result.last_update;
    const time = stamp?.set === true ? stamp.number : stamp;
    const conditional = mode !== "manual" && age < 60000 && Number.isSafeInteger(time) && time > 0 &&
      /^\/slurm\/v[\d.]+\/(jobs|nodes|partitions|reservations)\/?$/.test(path) &&
      op.params.some(p => p.in === "query" && p.name === "update_time");
    if (conditional) path += "?update_time=" + time;
    try {
      let result = await read(target, path, signal);
      // Some controller versions return 200 and a warning for unchanged jobs.
      // An empty queue on its own is a real update and must clear the table.
      if (conditional && (result === null || (result.jobs?.length === 0 &&
          result.warnings?.some(w => /^No job changes since update_time/i.test(w.description || w))))) {
        result = saved.result;
      }
      if (!signal?.aborted && result) cache.set(op.path, {key, result, time: Date.now()});
      return result;
    } catch (error) {
      if (!signal?.aborted) cache.delete(op.path);
      throw error;
    }
  }
  return {list, clear: target => snapshots.delete(target)};
}

// The small state endpoint returns "state" instead of "job_state". Older
// versions may not implement this endpoint or may expose a different schema.
export async function jobCounts(read, states, queue, signal) {
  if (states) {
    try {
      const result = await read(states);
      if (Array.isArray(result.jobs) && result.jobs.every(row => Array.isArray(row.state))) {
        return {jobs: result.jobs.map(row => ({job_state: row.state}))};
      }
    } catch (error) {
      if (signal.aborted || error.status === 401) throw error;
    }
  }
  return read(queue);
}
