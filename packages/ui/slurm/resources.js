export const pages = {
  home: ["Home"],
  jobs: ["Job queue", "JOB QUEUE", "slurm", "jobs"],
  nodes: ["Compute nodes", "COMPUTE NODES", "slurm", "nodes"],
  partitions: ["Partitions", "PARTITIONS", "slurm", "partitions"],
  accounts: ["Accounts", "", "slurmdb", "accounts"],
  users: ["Users", "", "slurmdb", "users"],
  associations: ["Associations", "ACCOUNT LIMITS", "slurmdb", "associations"],
  reservations: ["Reservations"],
  licenses: ["Licenses"],
  shares: ["Fair share"],
  history: ["Job history"],
  qos: ["Quality of service"],
  clusters: ["Cluster management"],
  instances: ["Node instances"],
  tres: ["Trackable resources"],
  wckeys: ["Workload keys"],
  controller: ["Controller"],
  database: ["Accounting service"],
  hostlists: ["Hostlist tools"],
};
const resourceActions = {
  "GET slurm/jobs": ["jobs", "Search jobs"],
  "DELETE slurm/jobs": ["jobs", "Cancel matching jobs"],
  "GET slurm/job/{}": ["jobs", "View job"],
  "POST slurm/job/{}": ["jobs", "Update job"],
  "DELETE slurm/job/{}": ["jobs", "Cancel job by ID"],
  "POST slurm/job/submit": ["jobs", "Submit job"],
  "POST slurm/job/allocate": ["jobs", "Allocate resources"],
  "GET slurm/jobs/state": ["jobs", "Check job states"],
  "POST slurm/jobs/requeue": ["jobs", "Requeue jobs"],
  "GET slurm/job/{}/requeue": ["jobs", "Requeue job"],
  "GET slurm/resources/{}": ["jobs", "View allocated resources"],
  "GET slurm/nodes": ["nodes", "Search nodes"],
  "POST slurm/nodes": ["nodes", "Update nodes"],
  "GET slurm/node/{}": ["nodes", "View node"],
  "POST slurm/node/{}": ["nodes", "Update node"],
  "DELETE slurm/node/{}": ["nodes", "Delete node"],
  "POST slurm/new/node": ["nodes", "Create dynamic node"],
  "GET slurm/partitions": ["partitions", "Search partitions"],
  "POST slurm/partitions": ["partitions", "Save partitions"],
  "GET slurm/partition/{}": ["partitions", "View partition"],
  "DELETE slurm/partition/{}": ["partitions", "Delete partition"],
  "GET slurm/reservations": ["reservations", "Search reservations"],
  "POST slurm/reservations": ["reservations", "Save reservations"],
  "POST slurm/reservation": ["reservations", "Create or update reservation"],
  "GET slurm/reservation/{}": ["reservations", "View reservation"],
  "DELETE slurm/reservation/{}": ["reservations", "Delete reservation"],
  "GET slurm/licenses": ["licenses", "View licenses"],
  "GET slurm/shares": ["shares", "View fair-share allocations"],
  "GET slurm/ping": ["controller", "Check controller"],
  "GET slurm/diag": ["controller", "Scheduler statistics"],
  "GET slurm/conf": ["controller", "Controller configuration"],
  "GET slurm/reconfigure": ["controller", "Reload controller configuration"],
  "GET slurmdb/accounts": ["accounts", "Search accounts"],
  "POST slurmdb/accounts": ["accounts", "Save accounts"],
  "GET slurmdb/account/{}": ["accounts", "View account"],
  "DELETE slurmdb/account/{}": ["accounts", "Delete account"],
  "POST slurmdb/accounts_association": ["accounts", "Create account with associations"],
  "GET slurmdb/users": ["users", "Search users"],
  "POST slurmdb/users": ["users", "Save users"],
  "GET slurmdb/user/{}": ["users", "View user"],
  "DELETE slurmdb/user/{}": ["users", "Delete user"],
  "POST slurmdb/users_association": ["users", "Create user with associations"],
  "GET slurmdb/associations": ["associations", "Search associations"],
  "POST slurmdb/associations": ["associations", "Save associations"],
  "DELETE slurmdb/associations": ["associations", "Remove matching associations"],
  "GET slurmdb/association": ["associations", "View association"],
  "DELETE slurmdb/association": ["associations", "Remove association"],
  "GET slurmdb/qos": ["qos", "Search QoS policies"],
  "POST slurmdb/qos": ["qos", "Save QoS policies"],
  "GET slurmdb/qos/{}": ["qos", "View QoS policy"],
  "DELETE slurmdb/qos/{}": ["qos", "Delete QoS policy"],
  "GET slurmdb/clusters": ["clusters", "Search clusters"],
  "POST slurmdb/clusters": ["clusters", "Save clusters"],
  "GET slurmdb/cluster/{}": ["clusters", "View cluster"],
  "DELETE slurmdb/cluster/{}": ["clusters", "Delete cluster"],
  "GET slurmdb/jobs": ["history", "Search job history"],
  "POST slurmdb/jobs": ["history", "Update job records"],
  "GET slurmdb/job/{}": ["history", "View job record"],
  "POST slurmdb/job/{}": ["history", "Update job record"],
  "GET slurmdb/instances": ["instances", "Search node instances"],
  "GET slurmdb/instance": ["instances", "View node instance"],
  "GET slurmdb/tres": ["tres", "Search trackable resources"],
  "POST slurmdb/tres": ["tres", "Save trackable resources"],
  "GET slurmdb/wckeys": ["wckeys", "Search workload keys"],
  "POST slurmdb/wckeys": ["wckeys", "Save workload keys"],
  "GET slurmdb/wckey/{}": ["wckeys", "View workload key"],
  "DELETE slurmdb/wckey/{}": ["wckeys", "Delete workload key"],
  "GET slurmdb/diag": ["database", "Accounting statistics"],
  "GET slurmdb/ping": ["database", "Check accounting service"],
  "GET slurmdb/conf": ["database", "Daemon configuration"],
  "GET slurmdb/config": ["database", "View accounting configuration"],
  "POST slurmdb/config": ["database", "Apply accounting configuration"],
  "POST util/hostnames": ["hostlists", "Expand hostlist"],
  "POST util/hostlist": ["hostlists", "Compress hostnames"],
};
export function describe(op) {
  const key =
    op.method +
    " " +
    op.path
      .replace("/" + op.version + "/", "/")
      .replace(/^\/|\/$/g, "")
      .replace(/\{[^}]+\}/g, "{}");
  const entry = resourceActions[key];
  if (entry)
    return {
      page: entry[0],
      title: entry[1],
      confirm: op.method !== "GET" || /reconfigure|requeue/.test(key),
    };
  const group = op.path.split("/")[1];
  return {
    page:
      group === "slurmdb"
        ? "database"
        : group === "util"
          ? "hostlists"
          : "controller",
    title: op.op.summary || op.op.operationId,
    confirm: true,
  };
}
