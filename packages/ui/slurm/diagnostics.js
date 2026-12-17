import { t } from "../i18n/index.js";
import { isPermissionDenied } from "./client.js";

// Keep the original code beside the explanation. A scheduling pass reports one reason at a time.
const reasons = {
  Priority: "Higher-priority jobs are ahead in this partition or reservation.",
  Resources: "Waiting for the requested resources to become available.",
  BeginTime: "Waiting for the earliest start time.",
  Dependency: "Waiting for a dependency on another job.",
  DependencyNeverSatisfied: "A dependency can no longer be met. Check the upstream job and dependency type.",
  JobArrayTaskLimit: "This array has reached its limit on simultaneous tasks.",
  JobHeldAdmin: "An administrator has placed this job on hold.",
  JobHeldUser: "A user or account coordinator has placed this job on hold.",
  Licenses: "Waiting for the requested licenses.",
  BadConstraints: "No eligible configuration meets the requested constraints.",
  InvalidAccount: "Check the job account and its access to the selected partition.",
  AccountNotAllowed: "This account cannot use the selected partition.",
  InvalidQOS: "Check the QoS name and the policies allowed for this account.",
  QOSNotAllowed: "The selected association or partition does not allow this QoS.",
  ReqNodeNotAvail: "A required node is unavailable. Check its state and reservations.",
  PartitionDown: "The requested partition is down.",
  PartitionInactive: "The requested partition is inactive.",
  PartitionTimeLimit: "The requested time exceeds the partition limit.",
  PartitionNodeLimit: "Check the partition’s node limits and the state of the requested nodes.",
  PartitionCpuLimit: "Check the requested CPU count against the partition’s nodes and per-node limit.",
  PartitionConfig: "Check the requested resources against the partition limits.",
  Reservation: "Waiting for the reservation to become available.",
  ReservationDeleted: "The requested reservation no longer exists.",
  QOSMaxJobsPerUserLimit: "This user has reached the running job limit for this QoS.",
  QOSMaxSubmitJobPerUserLimit: "This user has reached the submission limit for this QoS.",
  QOSMaxWallDurationPerJobLimit: "The requested time exceeds the per-job limit for this QoS.",
};

export function reasonHint(code) {
  if (!code || code === "None") return "";
  if (Object.hasOwn(reasons, code)) return t(reasons[code]);
  if (/^QOSGrp/i.test(code)) return t("The QoS has reached a shared resource or usage limit.");
  if (/^QOSMax/i.test(code)) return t("Check the job request and current usage against the QoS limits.");
  if (/^AssocGrp/i.test(code)) return t("The association has reached a shared resource or usage limit.");
  if (/^AssocMax/i.test(code)) return t("Check the job request and current usage against the association limits.");
  return "";
}

const requestHints = [
  [/current working directory/i, "current_working_directory", "Enter a working directory accessible on the compute node."],
  [/without (?:an? )?environment|environment (?:variables? )?(?:is )?(?:required|not set)/i, "environment", "Enter at least one environment variable (NAME=value)."],
  [/invalid account or account\/partition|invalid account specified/i, "account", reasons.InvalidAccount],
  [/invalid qos/i, "qos", reasons.InvalidQOS],
  [/invalid partition|partition not available|partition name required|no partition specified/i, "partition", "Choose a partition that is available to this account."],
  [/requested (?:time limit|job time limit)|invalid time limit|time limit.*partition/i, "time_limit", "Check the time limit against the partition and QoS limits."],
  [/invalid job array/i, "array", "Check the array index range and concurrency limit."],
  [/invalid node name|required node not available/i, "required_nodes", reasons.ReqNodeNotAvail],
  [/requested node configuration is not available/i, "nodes", "Check the node count, CPUs, memory and features against the partition."],
  [/memory required by task is not available/i, "memory_per_node", "Check the memory requested per node or per CPU."],
  [/reservation overlaps/i, "start_time", "The reservation overlaps another one. Check the time window and selected nodes."],
  [/access denied to requested reservation|requested reservation is invalid/i, "reservation", "Check the reservation name and access rules."],
];

export function requestHint(error) {
  if (!Array.isArray(error.result?.errors) || error.status === 401 || isPermissionDenied(error)) return;
  for (const entry of error.result.errors) {
    const message = typeof entry === "string" ? entry : [entry?.error, entry?.description].join(" ");
    const match = requestHints.find(([pattern]) => pattern.test(message));
    if (match) return { field: match[1], message: t(match[2]) };
  }
}

// Some list endpoints use a warning to report the same empty result as the table.
export function warningMessages(warnings, empty = false) {
  if (!Array.isArray(warnings)) return [];
  const messages = new Set();
  for (const entry of warnings) {
    const text = typeof entry === "string" ? entry : entry?.description || entry?.warning || entry?.source;
    if (!text) continue;
    if (empty && /^(?:Zero [\w ]+ to dump|slurmdb_\w+_get\(\) found nothing)\.?$/i.test(text.trim())) continue;
    messages.add(text);
  }
  return [...messages];
}
