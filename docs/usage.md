# Usage

[简体中文](zh-CN/usage.md)

## Connections and credentials

Enter a full Slurm REST URL, including any gateway path prefix. The connection form can copy a command to create a Slurm JWT. The default token lifetime is 24 hours. Selecting **Long-term (no expiry)** copies `scontrol token lifespan=infinite`.

The panel checks the JWT format and time claims, then uses read-only cluster operations to verify access. If the endpoint only exposes anonymously readable operations, the panel reports that it could not verify the token.

The active browser tab keeps its endpoint, JWT, API version, and current page in session storage. Reloading revalidates the token before restoring the session. A new connection replaces the active one after verification. Use **Disconnect** to clear the current session.

The connection form can separately remember the address and the token in local browser storage after a successful login. Clearing a checkbox removes the corresponding saved data. When only a token is saved, the panel retains its associated address for matching but uses the launch preset or manually entered address in the form.

## API versions

The panel discovers supported versions through `/openapi/v3`. Select **Detect** to check the versions and token expiry before connecting. In automatic mode, resource pages use the newest available version for each operation. To pin a version, open **Advanced options** and enter a value such as `v0.0.44` or `0.0.44`. The panel lists the advertised versions if the requested version is unavailable.

Navigation and form fields reflect the operations and schemas exposed by the controller and accounting services. The MaxJobs shortcut appears when the API advertises a writable field for that limit.

## Resource operations

- In **Job queue**, select **Submit job** to provide a script, job name, and options such as the partition. For an existing job, the editor loads the supported values and sends only the changes.
- In **Compute nodes**, select **Drain** and provide a reason. The interface offers the resume action when the node supports it.
- In **Accounts**, browse the account tree by cluster and parent account, then use an association row to edit its limits. If the association API is unavailable, the panel shows the account list.
- Before a write operation, review the target cluster and proposed changes in the confirmation dialog. The operation dialog also shows the result or error returned by the cluster.
- Use **Hostlist tools** to expand node ranges or compress node names into a range expression.

## Link parameters

| Parameter | Purpose |
| --- | --- |
| `endpoint` | API address. Overrides the stored address and launch preset. |
| `version` | `auto` or an explicit API version. |
| `page` | Resource page to open after connecting. |
| `embed` | Set to `1` to hide the breadcrumb. |

Supported pages are `jobs`, `nodes`, `partitions`, `accounts`, `users`, `associations`, `reservations`, `licenses`, `shares`, `history`, `qos`, `clusters`, `instances`, `tres`, `wckeys`, `controller`, `database`, and `hostlists`.

## Compatibility testing

- Read-only checks against a Slurm 26.05.4 service covered login, job, node, partition, and association queries, and controller ping. That service exposed 264 versioned operations across four API versions, including 74 operations in `v0.0.45`.
- A mock service verified request methods, routes, and parameters for those 264 operations. It also covered account lifecycle operations, job cancellation, association limit updates with readback, and request bodies. Browser checks covered automatic discovery, version pinning, unknown versions, and cross-origin iframe presets.
- The Slurm 22.05.10 [controller schema](https://github.com/SchedMD/slurm/blob/slurm-22-05-10-1/src/plugins/openapi/v0.0.38/openapi.json) and [accounting schema](https://github.com/SchedMD/slurm/blob/slurm-22-05-10-1/src/plugins/openapi/dbv0.0.38/openapi.json) were used to check `v0.0.38` route construction, gateway prefixes, navigation with one available service, and partition fields against a mock service.
