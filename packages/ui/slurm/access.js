import { describe } from "./resources.js";
import { isPermissionDenied } from "./client.js";

function resourcePath(op) {
  return op.path.replace(`/${op.version}/`, "/").replace(/\/$/, "").replace(/\{[^}]+\}/g, "{}");
}

// OpenAPI describes the installation. Resolve access separately for each login.
export async function inspectAccess(operations, username, request) {
  const denied = new Set();
  async function read(resource) {
    const op = operations.find(item => item.method === "GET" &&
      resourcePath(item) === resource);
    if (!op) return;
    try {
      return await request(op.path.replace(/\{[^}]+\}/, () => encodeURIComponent(username)));
    } catch (error) {
      if (error.status === 401) throw error;
      if (!resource.includes("{}") && isPermissionDenied(error)) denied.add(resource);
    }
  }

  const [result] = await Promise.all([
    username && ![".", ".."].includes(username) && read("/slurmdb/user/{}"),
    read("/slurmdb/diag"),
    read("/slurmdb/wckeys"),
  ]);
  const user = Array.isArray(result?.users) && result.users.find(item => item?.name === username);
  const levels = [user?.administrator_level].flat().map(value => String(value).toLowerCase());
  let role = "";
  if (levels.includes("administrator")) role = "Administrator";
  else if (levels.includes("operator")) role = "Operator";
  else if (user?.coordinators?.length) role = "Coordinator";
  else if (levels.includes("none")) role = "Standard user";

  // The controller service user may have no accounting user record.
  if (username && !role) {
    const config = await read("/slurm/conf");
    if (config?.slurm_conf?.SlurmUser === username) role = "Administrator";
  }
  return { username, role, denied };
}

export function visibleOperation(op, access) {
  const { page, confirm } = describe(op);
  if (page === "wckeys" && access.denied.has("/slurmdb/wckeys")) return false;
  if (op.method === "GET" && access.denied.has(resourcePath(op)))
    return false;
  if (access.role !== "Standard user") return true;
  // Avoid downloading the full accounting export as a login probe.
  if (resourcePath(op) === "/slurmdb/config") return false;
  if (!confirm || page === "hostlists") return true;
  return page === "jobs" && /\/job\//.test(op.path);
}
