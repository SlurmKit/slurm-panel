# Usage

[简体中文](zh-CN/usage.md)

## Home

On **Home**, choose **Connect to cluster** to get started. After connecting, select a summary card to open the queue, nodes, or partitions. **Refresh** updates the counts. Quick actions depend on the operations available to your identity.

Below **Quick actions**, **Generic resources (GRES)** shows allocations and configured totals across the nodes you can see. Model details start collapsed. Select a resource such as **GPU** to compare models. Refreshing the data keeps your selection open.

Use the sliders button beside **Generic resources (GRES)** to choose which resource groups appear on Home. Check several groups, select **Only** beside one group, or use **Show all** to reset. For long lists, search by resource or model name. Searching for `h100` finds the GPU group and keeps its totals across all models. The panel remembers hidden groups for each connection and shows new groups by default.

**Unallocated** is the difference between configured and allocated counts. Node state, reservations and scheduling rules can still limit what a job can use. A dash indicates an unknown or inapplicable count, including resources configured with [`no_consume`](https://slurm.schedmd.com/gres.html).

Select the gear in the lower-left corner to open Settings (`#/settings`) and change the theme and language. The panel remembers both on this device.

**Refresh** keeps the current data visible while the icon spins. Lists retain their filters, sort order and scroll position. Under **Settings → Data refresh**, change the default interval of 5 seconds or set it to `0` for manual refresh only. Short intervals increase cluster load.

Under **Settings → Appearance and language → Layout size**, drag the slider to choose **Small**, **Medium** (default) or **Large**. Use the − and + buttons or the arrow keys to move one step at a time. The panel remembers your choice on this device. If you previously enabled **Compact layout**, the panel starts in **Small**.

On wide screens, select the double arrow to collapse the sidebar to icons. Hover over the icons or use Tab to see the labels without moving the page. Move the pointer away or press Esc to close the menu. Select the double arrow again to keep the sidebar open.

Drag the sidebar divider to resize it. Double-click to reset. With the divider focused, use the arrow keys to resize or Enter to reset.

Enable **Deep translation** to display Slurm API field names in the interface language. Hover over a translated field to see its original key. This option is off by default and uses a local dictionary.

## Connections and credentials

Ask your administrator for the API base URL or see [Enable the Slurm REST API](slurm-rest-api.md). Include any gateway path prefix in the URL.

**Generate an access token** and **Advanced options** start expanded. You can collapse either section. If your cluster allows users to issue tokens, copy the command, run it on the cluster and paste the JWT into **Access token**. The panel's suggested command requests 24 hours by default. Selecting **Long-term (no expiry)** changes the command to `scontrol token lifespan=infinite`. Choose the shortest lifetime that fits your task and site policy.

The panel checks the JWT format and time claims, then uses read-only cluster operations to verify access. If the endpoint only exposes anonymously readable operations, the panel reports that it could not verify the token.

The token field accepts a JWT or the complete `SLURM_JWT=...` assignment. It displays a mask and avoids the browser's password sign-in flow. **Remember token** controls whether Slurm Panel saves the token on this device. This setting does not change entries already saved by your browser.

The connection test shows the username and role when available. The panel checks access again on each login. Standard users can submit jobs and see edit and cancel actions on their own job rows. The panel hides administrative controls and unavailable accounting queries. Slurm authorizes each request.

Select the profile icon in the lower-left corner to open **Connections** (`#/profiles`). Hover over the icon or focus it with the keyboard to see the current identity and cluster. The first visit opens the connection form. Saved connections appear grouped by cluster.

Choose **Add connection** to use another identity on the same cluster or a different endpoint. Enable **Remember endpoint** or **Remember token** to save the connection locally after verification. Choose **Switch user** to reconnect. If you saved only the endpoint, enter the token when prompted.

Use the shield icon to check permissions and the pencil to edit a connection. **Forget** removes the saved record from this device. **Disconnect** ends the active session.

Workspace links use `#/clusters/<cluster-id>/keys/<key-id>/<page>`. The IDs are random and local to the browser profile. A bookmarked link can reopen a saved connection after verification. An address-only record requires you to enter a token. The URL never includes the JWT.

Opening the home page automatically signs in with the last account used, or the only saved account, when its token is remembered. Disconnecting pauses automatic sign-in until the next manual login.

## API versions

The panel discovers supported versions through `/openapi/v3`. Select **Test connection** to check the versions and token expiry before connecting. In automatic mode, resource pages use the newest available version for each operation. To pin a version, enter a value such as `v0.0.44` or `0.0.44` under **Advanced options**. The panel lists the advertised versions if the requested version is unavailable.

Navigation and form fields reflect the operations and schemas exposed by the controller and accounting services. The MaxJobs shortcut appears when the API advertises a writable field for that limit.

## Submit a batch job

1. Open **Job queue → Submit job**. Choose a single job or a heterogeneous job. Switching modes keeps the current drafts separate until you close the form.
2. Paste your script. For a single job, **Fill empty fields** imports recognized [`#SBATCH` directives](https://slurm.schedmd.com/sbatch.html) before the first command, including partition, account, time, memory, array indices and output paths. Use one option per line. Review unsupported or conflicting options manually. The panel keeps the script intact and never evaluates shell expressions. For a heterogeneous job, enter the options for each component.
3. For a standard submission, enter a working directory accessible on the compute node and one environment variable per line in `NAME=value` format. Check the example `PATH` against your cluster before using it. Choose memory per node or per CPU. Times and sizes must convert to whole minutes and MiB.
4. Review the cluster, identity and settings. Expand **Request body** to inspect the JSON. The confirmation includes scripts and environment values, so check for secrets before sharing it. After a successful submission, **View job** opens the job ID returned by Slurm when job lookup is available.

## Inspect jobs and resources

- **Job queue** starts with **Auto-refresh** on. Turn it off to pause updates for this connection. **Refresh** still loads the latest queue once. A global refresh interval of `0` temporarily disables the switch without changing your preference.
- In **Job queue** or **Job history**, turn on **Only my jobs**. A **User** filter chip shows your Slurm username. The queue counts update and history keeps the selected time range. Remove the chip or turn the switch off to restore the previous user selection. Other filters stay in effect. The panel remembers each page's setting separately for each connection.
- Open **Job details** for a pending job to see its [Slurm reason code](https://slurm.schedmd.com/job_reason_codes.html) and an explanation when available. Compare requested and allocated resources side by side.
- Open **Job history** to [search accounting records](#search-job-history) by time, user, job ID or outcome.
- Filter **Compute nodes** to recalculate CPU and memory totals for the matching nodes. CPU allocation uses effective CPUs when every matching node reports the value. Otherwise the label shows total CPUs. Node details distinguish scheduler allocations from OS free memory.
- Expand **All fields** to search a record by API key, displayed name or value. Use **Show empty fields** to include unset values or **JSON** to inspect the original record.

## Search job history

**Job history** loads once when you open it. **Auto-refresh** starts paused on each visit. Turn it on to use the interval in **Settings → Data refresh**. Changing filters keeps your choice. Pause it to stop background requests or use **Refresh** to update the results once. A zero interval or a custom range that has already ended allows manual refresh only.

On clusters that support time filters, a new connection starts with **Last 48 hours**. The panel remembers your range and query for each connection. **Cluster default** uses the accounting service's own time window, which can return a large result.

1. Open **Search job history** before widening the time range. Choose a preset or set both endpoints in local time. A relative window moves on refresh.
2. For example, to investigate failed jobs, choose **Last 7 days**, enter a user or partition and select **Failed** and **Out of memory**. For a known job, enter a job ID or an array task such as `123_4`. Separate multiple values with commas. Values in one field are alternatives. Different fields must all match.
3. Select **Apply**. The panel sends supported filters to Slurm and checks the returned records, including exit codes. The search box and column filters narrow the current result further. Remove a query chip to drop a condition, or use **Clear query** to keep the time range and remove the query filters. **API parameters** opens the full query form.
4. Open a row to inspect its steps, timing and exit status. If a job was requeued, **Job record** selects the matching submission. Switch between records to compare attempts.

The panel reuses a list for up to five seconds when you return to it within the same connection. Manual refresh always requests fresh data. If your search takes longer than a second, **Refresh** changes to **Cancel** (× on narrow screens). Cancel the search to try a shorter interval or a specific job ID.

## Edit a partition

1. In **Partitions**, select **Edit partition** on a row or its details page. The name is fixed. Use **New partition** to create a different partition.
2. Compare **Current value** with **New value**. To restrict `dev` to one QoS, enter `normal` in **Allowed QoS**. A blank input keeps the current value. **Clear** explicitly sends an empty value, and **Undo** discards just that field’s change.
3. Select **Save changes** and check the raw API paths and JSON values. For a record that includes the cluster name, the complete change list is

   ```text
   partitions[0].name = "dev"
   partitions[0].cluster = "cluster"
   partitions[0].qos.allowed = "normal"
   ```

Only listed fields are sent. The preview distinguishes `""`, `[]` and `null` in every language. The cluster name is omitted when the record supplies none. The [Slurm 26.05 handler](https://github.com/SchedMD/slurm/blob/slurm-26-05-6-1/src/slurmrestd/plugins/openapi/slurmctld/partitions.c#L47-L139) identifies partitions by name on the connected controller and may warn that it ignores `cluster`. Check the connection before confirming.

Slurm uses the same endpoint for creation and editing. When the list endpoint is available, the panel rechecks names and edited values after confirmation. If a conflict is detected, reopen the partition to review its latest settings.

## Resource operations

- In **Reservations**, enter a name, the start time, an end time or duration, resources and access rules. Use the displayed local time zone or switch to Unix seconds. Commas within a host range such as `node[01-03,05]` stay together. **Edit** on an existing reservation locks its name and sends only the fields you supply.
- When editing an existing job, the editor loads supported values and sends only the changes. In **Compute nodes**, select **Drain** and provide a reason. The interface offers the resume action when the node supports it.
- In **Accounts**, browse the account tree by cluster and parent account, then use an association row to edit its limits. If the association API is unavailable, the panel shows the account list.
- Before a write operation, review the target cluster and proposed changes in the confirmation dialog. The operation dialog also shows the result or error returned by the cluster.
- Use **Hostlist tools** to expand node ranges or compress node names into a range expression.

## Link parameters

| Parameter | Purpose |
| --- | --- |
| `endpoint` | Prefills the API address. The panel removes this parameter after a successful login. |
| `version` | `auto` or an explicit API version. |
| `page` | Resource page to open after connecting. |
| `embed` | Set to `1` to hide the breadcrumb. |

Supported pages are `jobs`, `nodes`, `partitions`, `accounts`, `users`, `associations`, `reservations`, `licenses`, `shares`, `history`, `qos`, `clusters`, `instances`, `tres`, `wckeys`, `controller`, `database`, and `hostlists`.

### Prefill a connection

A trusted portal can put a short-lived personal JWT in the [URL fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment). Replace `YOUR_JWT` at runtime. Percent-encode the endpoint, including any gateway path prefix.

```text
https://panel.example.com/?page=jobs#endpoint=https%3A%2F%2Fslurm.example.com&jwt=YOUR_JWT
https://panel.example.com/?endpoint=https%3A%2F%2Fslurm.example.com#jwt=YOUR_JWT
```

The first form keeps both values out of the request for the page. With `#jwt=YOUR_JWT` alone, check the server's preset or enter the cluster address. The panel removes the fragment, masks the token and skips automatic sign-in. **Remember token** starts off. Verify the endpoint before testing or connecting. Editing a prefilled endpoint clears its token.

Anyone with the original link can use the token until it expires. Avoid sharing, logging or bookmarking it. Use a trusted HTTPS panel and a short lifetime. The panel ignores `?jwt=` and `?token=` because [query strings can appear in logs](https://owasp.org/www-community/vulnerabilities/Information_exposure_through_query_strings_in_url). For repeat access, bookmark the workspace after connecting.

## Editing QoS policies

Search for a policy under **Quality of service** and select **Edit** on its row. Check the name and ID, then change the priority or expand the job limits, resource limits or preemption section. Review the changes and confirm to refresh the list with the current filters. Use **New QoS** to create a policy. Each row offers **View**, **Edit** and **Delete** when permitted. Details open on a separate page. Returning to the list preserves filters. Deletion requires confirmation.

## Association QoS inheritance

In **Accounts → Associations**, open **Edit** or **QoS details**. Effective QoS lists the policies currently allowed. Default QoS identifies the policy used when a job omits QoS. Editing the allowed list sets a fixed list, even if it matches the parent today.

Some Slurm REST parsers discard signs or return an empty list for an exclusion. When the source is unknown, expand **Check local rules with sacctmgr**. Run the displayed command on the cluster and paste its single output line. `WithRawQOSLevel WOPLimits` isolates local rules. A blank QoS field indicates inheritance, `+` and `-` mark additions and exclusions, and an unsigned list is fixed.

**Restore inheritance** previews the parent policies when the parent is visible and allows the current default. Direct updates require a writable `inherit_qos` boolean and verifiable local rules. On the tested v0.0.42–45 endpoints, run the displayed `sacctmgr` command, confirm the target, repeat the local check and select **Recheck association**. Verification checks the local rule, effective policies and default QoS.

## Compatibility testing

- Slurm 26.05.6 checks covered details and history queries on `v0.0.42` through `v0.0.45` with administrator and standard-user connections. The browser tests intercepted submissions and reservation changes before they reached the cluster.
- Read-only checks against a Slurm 26.05.4 service covered login, job, node, partition, and association queries, and controller ping. That service exposed 264 versioned operations across four API versions, including 74 operations in `v0.0.45`.
- A mock service verified request methods, routes, and parameters for those 264 operations. It also covered account lifecycle operations, job cancellation, association limit updates with readback, and request bodies. Browser checks covered automatic discovery, version pinning, unknown versions, and cross-origin iframe presets.
- The Slurm 22.05.10 [controller schema](https://github.com/SchedMD/slurm/blob/slurm-22-05-10-1/src/plugins/openapi/v0.0.38/openapi.json) and [accounting schema](https://github.com/SchedMD/slurm/blob/slurm-22-05-10-1/src/plugins/openapi/dbv0.0.38/openapi.json) were used to check `v0.0.38` route construction, gateway prefixes, navigation with one available service, and partition fields against a mock service.
