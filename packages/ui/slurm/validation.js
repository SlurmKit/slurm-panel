import { t } from "../i18n/index.js";

// Slurm's OpenAPI descriptions omit several constraints enforced by the plugins.
export function resourcePath(op) {
  return op.path.replace(`/${op.version}/`, "/").replace(/^\/|\/$/g, "");
}

const requiredAtRoot = {
  "slurm/reservation": ["name"],
  "slurm/reservations": ["reservations"],
  "slurm/nodes": ["name"],
  "slurm/jobs/requeue": ["jobs"],
  "slurmdb/jobs": ["job_id_list", "job_rec"],
  "slurmdb/accounts_association": ["association_condition"],
};

export function requiredInputs(resource, container) {
  if (!container) return requiredAtRoot[resource] || [];
  if (resource === "slurmdb/config" && container === "clusters") return ["name"];
  if (["slurm/reservations", "slurm/partitions", "slurmdb/clusters"].includes(resource) &&
      resource.endsWith("/" + container)) return ["name"];
  if (["slurm/job/submit", "slurm/job/allocate"].includes(resource) && ["job", "jobs", "hetjob"].includes(container))
    return jobRequirements({}, resource === "slurm/job/submit");
  return [];
}

export function jobRequirements(job, submit) {
  if (job.flags?.includes("EXTERNAL_JOB") || job.container?.trim()) return [];
  const fields = [];
  if (!job.container_id?.trim()) fields.push("current_working_directory");
  if (submit) fields.push("environment");
  return fields;
}

function invalid(field, message, index) {
  const error = Error((index == null ? "" : "#" + (index + 1) + " · ") + t(message));
  error.field = field;
  error.component = index;
  throw error;
}

function numeric(value) {
  if (value?.infinite) return Infinity;
  if (value?.set === false) return undefined;
  return typeof value === "number" ? value : value?.number;
}

function validateJobs(body, submit) {
  const components = submit ? body.jobs : body.hetjob;
  if (Boolean(body.job) === Boolean(components) || components?.length === 0)
    throw Error(t("Choose either a single job or a nonempty list of job components."));
  if (components?.length > 128) throw Error(t("A heterogeneous job can have at most 128 components."));
  if (submit && !body.script?.trim()) delete body.script;
  const jobs = components || [body.job];
  for (const [index, job] of jobs.entries()) {
    const fail = (field, message) => invalid(field, message, components ? index : undefined);
    const external = job.flags?.includes("EXTERNAL_JOB");
    if (!job.script?.trim()) delete job.script;
    if (submit && index === 0 && body.script && job.script) {
      if (body.script !== job.script) throw Error(t("The batch script conflicts with the first job script. Provide only one script."));
      delete job.script;
    }
    const script = (index === 0 && body.script) || job.script;
    if (external && script) fail("script", "Remove the script for an external job.");
    if (submit && !index && !external && !script) fail("script", "Enter a batch script.");
    if (submit && !external && job.x11?.length) fail("x11", "Batch scripts cannot use X11 forwarding.");
    const required = jobRequirements(job, submit);
    if (!job.current_working_directory?.trim()) {
      if (required.includes("current_working_directory"))
        fail("current_working_directory", "Enter a working directory accessible on the compute node.");
      delete job.current_working_directory;
    }
    if (!job.environment?.some(value => value.trim())) {
      if (required.includes("environment")) fail("environment", "Enter at least one environment variable (NAME=value).");
      delete job.environment;
    } else if (job.environment.some(value => !/^[^=\s]+=/.test(value))) {
      fail("environment", "Use NAME=value for each environment variable.");
    }
    if (numeric(job.memory_per_node) != null && numeric(job.memory_per_cpu) != null)
      fail("memory_per_cpu", "Choose memory per node or per CPU.");
    if (numeric(job.time_minimum) > numeric(job.time_limit))
      fail("time_minimum", "Minimum run time cannot exceed the time limit.");
    if (numeric(job.minimum_nodes) > numeric(job.maximum_nodes))
      fail("maximum_nodes", "The maximum node count must be at least the minimum.");
  }
}

export const jobFilters = ["jobs", "user_name", "account", "job_name", "job_state", "partition", "nodes", "qos", "reservation", "wckey"];

function hasValue(value) {
  return Array.isArray(value) ? value.some(hasValue) : Boolean(value?.trim());
}

function validateReservation(item, names) {
  if (Object.keys(item).length === 1) throw Error(t("No changes to save"));
  // A missing list (loading or inaccessible) cannot distinguish creates from updates.
  if (!names || names.has(item.name.toLowerCase())) return;
  const start = numeric(item.start_time);
  const end = numeric(item.end_time);
  const minutes = numeric(item.duration);
  if (start == null || (end == null && minutes == null))
    invalid(start == null ? "start_time" : "duration", "Enter a start time and either an end time or a duration.");
  if (end <= start || minutes === 0 || (end != null && minutes != null && start + minutes * 60 !== end))
    invalid(minutes === 0 ? "duration" : "end_time", "Check the end time against the start time and duration in minutes.");
  if (!item.partition?.trim() && !numeric(item.node_count) && !numeric(item.core_count) &&
      !item.node_list?.length && !item.tres?.length && !item.licenses?.length && !item.burst_buffer?.trim())
    invalid("partition", "Specify a partition, nodes, cores, TRES, licenses or a burst buffer.");
  if (!item.users?.length && !item.groups?.length && !item.accounts?.length && !item.qos?.length && !item.allowed_partitions?.length)
    invalid("users", "Specify who can use this reservation.");
  if (item.users?.length && item.groups?.length) invalid("groups", "Choose either users or groups.");
  if (item.flags?.includes("FORCE_START") &&
      !item.flags.some(flag => ["HOURLY", "DAILY", "WEEKLY", "WEEKDAY", "WEEKEND", "REOCCURRING"].includes(flag)))
    throw Error(t("FORCE_START requires a recurring reservation."));
  if (item.flags?.includes("PART_NODES") && (!item.partition?.trim() || item.node_list?.join().toUpperCase() !== "ALL"))
    throw Error(t("PART_NODES requires a partition and node_list set to ALL."));
}

export function validateRequest(op, query, body, reservationNames) {
  const resource = resourcePath(op);
  if (resource === "slurm/job/{job_id}/requeue" || resource === "slurm/jobs/requeue") {
    const enabled = flag => query.get(flag) === "true" || body?.flags?.includes(flag);
    if (enabled("SpecialExit") && !enabled("Hold")) throw Error(t("SpecialExit requires Hold."));
  }
  if (op.method === "DELETE" && resource === "slurm/jobs" && !jobFilters.some(key => hasValue(body?.[key])))
    throw Error(t("Enter a job ID or a job filter before canceling jobs."));
  if (op.method === "DELETE" && ["slurmdb/association", "slurmdb/associations"].includes(resource) &&
      !["account", "user", "cluster", "id", "partition", "parent_account", "qos", "default_qos"].some(key => hasValue(query.get(key))))
    throw Error(t("Specify a filter to select the associations to remove."));
  if (op.method !== "POST") return;
  if (resource === "slurm/job/submit" || resource === "slurm/job/allocate")
    validateJobs(body, resource === "slurm/job/submit");
  if (resource === "slurm/new/node") {
    const state = body.node_conf.match(/(?:^|\s)State\s*=\s*["']?([^\s"']+)/i)?.[1];
    if (!/(?:^|\s)NodeName\s*=\s*["']?[^\s"']/i.test(body.node_conf) ||
        !state?.split("+").some(flag => /^(FUTURE|CLOUD|EXTERNAL)$/i.test(flag)))
      throw Error(t("Specify NodeName and set State to CLOUD, FUTURE or EXTERNAL."));
  }
  if (resource === "slurm/reservation") validateReservation(body, reservationNames);
  if (resource === "slurm/reservations") {
    for (const [index, item] of body.reservations.entries()) {
      try {
        validateReservation(item, reservationNames);
      } catch (error) {
        error.message = item.name + " · " + error.message;
        error.component = index;
        throw error;
      }
    }
  }
  if (resource === "slurmdb/users_association") {
    const { association_condition: condition, user } = body;
    if (!condition.accounts?.some(value => value.trim()) && !condition.wckeys?.some(value => value.trim()) &&
        !user.defaultaccount?.trim() && !user.defaultwckey?.trim())
      throw Error(t("Specify an account or workload key in the association or user defaults."));
  }
  if (["slurmdb/qos", "slurmdb/config"].includes(resource) && body.qos?.some(row => !row.name?.trim() && !row.id))
    throw Error(t("Enter a name for each new QoS policy or an ID for an existing policy."));
  if ((resource === "slurmdb/jobs" && !Object.keys(body.job_rec).length) ||
      (resource === "slurm/nodes" && Object.keys(body).length === 1) ||
      (["slurmdb/config", "slurmdb/job/{job_id}"].includes(resource) && !Object.keys(body).length))
    throw Error(t("No changes to save"));
}
