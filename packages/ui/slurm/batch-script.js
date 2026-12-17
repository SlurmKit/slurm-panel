// Only import options with an unambiguous mapping to a visible job field.
// Never evaluate shell expressions or discard directives from the script.
const fields = new Map([
  ["-J", "name"], ["--job-name", "name"],
  ["-p", "partition"], ["--partition", "partition"],
  ["-A", "account"], ["--account", "account"],
  ["-q", "qos"], ["--qos", "qos"], ["--reservation", "reservation"],
  ["-D", "current_working_directory"], ["--chdir", "current_working_directory"],
  ["-a", "array"], ["--array", "array"],
  ["-o", "standard_output"], ["--output", "standard_output"],
  ["-e", "standard_error"], ["--error", "standard_error"],
  ["-n", "tasks"], ["--ntasks", "tasks"],
  ["-c", "cpus_per_task"], ["--cpus-per-task", "cpus_per_task"],
  ["-N", "nodes"], ["--nodes", "nodes"],
  ["-t", "time_limit"], ["--time", "time_limit"],
  ["--mem", "memory_per_node"], ["--mem-per-cpu", "memory_per_cpu"],
]);

function minutes(text) {
  const match = /^(?:(\d+)-)?(\d+)(?::(\d+))?(?::(\d+))?$/.exec(text);
  if (!match) return;
  const [, days, first, second, third] = match;
  const hasHours = days != null || third != null;
  const hours = hasHours ? Number(first) : 0;
  const mins = hasHours ? Number(second || 0) : Number(first);
  const seconds = Number((hasHours ? third : second) || 0);
  if (seconds >= 60 || (hasHours && mins >= 60)) return;
  return Number(days || 0) * 1440 + hours * 60 + mins + Math.ceil(seconds / 60);
}

function optionValue(key, value) {
  let number;
  if (key === "time_limit") number = minutes(value);
  else if (key.startsWith("memory_per_")) {
    const match = /^(\d+)([MGT]?)$/i.exec(value);
    if (!match) return;
    const unit = match[2].toUpperCase();
    number = Number(match[1]) * (unit === "T" ? 1048576 : unit === "G" ? 1024 : 1);
  } else if (["tasks", "cpus_per_task"].includes(key)) {
    if (!/^\d+$/.test(value) || Number(value) < 1) return;
    number = Number(value);
  } else {
    if (key === "nodes" && !/^\d+(?:-\d+(?::\d+)?)?(?:,\d+(?:-\d+(?::\d+)?)?)*$/.test(value)) return;
    return value;
  }
  if (Number.isSafeInteger(number)) return String(number);
}

export function batchOptions(script) {
  const options = new Map();
  const skipped = new Set();
  const ambiguous = new Set();
  for (const line of script.split(/\r?\n/)) {
    if (!/^\s*(?:#|$)/.test(line)) break;
    const directive = /^#SBATCH\s+(.+)$/.exec(line.trimEnd());
    if (!directive) continue;
    const text = directive[1].trim();
    if (/^hetjob\b/i.test(text)) return { options: new Map(), skipped: ["hetjob"] };
    const match = /^(?:(--[\w-]+)(?:=|\s+)|(-[a-zA-Z])\s*)("[^"]+"|'[^']+'|[^\s"'\\]+)(?:\s+#.*)?$/.exec(text);
    if (!match) {
      // More than one switch, a missing value or complex quoting needs manual review.
      const switches = [...text.matchAll(/(?:^|\s)(--[\w-]+|-[a-zA-Z])/g)].map(match => match[1]);
      for (const flag of switches.length ? switches : ["#SBATCH"]) {
        skipped.add(flag);
        ambiguous.add(fields.get(flag));
      }
      continue;
    }
    const flag = match[1] || match[2];
    const key = fields.get(flag);
    const value = match[3].replace(/^(["'])(.*)\1$/, "$2");
    const parsed = key && value && optionValue(key, value);
    if (parsed == null || !value || /[\\$\x60]/.test(value) || (options.has(key) && options.get(key).value !== parsed)) {
      skipped.add(flag);
      ambiguous.add(key);
    } else options.set(key, {flag, value: parsed});
  }
  if ((options.has("memory_per_node") || ambiguous.has("memory_per_node")) &&
      (options.has("memory_per_cpu") || ambiguous.has("memory_per_cpu"))) {
    for (const key of ["memory_per_node", "memory_per_cpu"]) {
      ambiguous.add(key);
    }
  }
  for (const key of ambiguous) {
    if (options.has(key)) skipped.add(options.get(key).flag);
    options.delete(key);
  }
  return { options, skipped: [...skipped] };
}
