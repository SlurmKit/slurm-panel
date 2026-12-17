# Enable the Slurm REST API

[简体中文](zh-CN/slurm-rest-api.md)

This guide connects Slurm Panel to a working Slurm cluster using `slurmrestd` and per-user JWTs. The example uses Linux, systemd and Slurm 24.05 or later. It starts with a listener on `127.0.0.1:6820`. The panel's web server runs separately on port `8765` by default.

- **Already running `slurmrestd`?** [Verify the API](#verify-the-api) with an ordinary user's token.
- **Slurm already accepts JWTs?** Keep the existing keys and issuance policy. [Configure slurmrestd](#configure-slurmrestd) on the REST host.
- **First installation?** Follow the steps below. You can start with the controller alone and add accounting later.

## Check the cluster

On a configured Slurm client, confirm the controller responds and note the service account, state directory and authentication settings.

```bash
scontrol ping
scontrol show config | grep -E '^[[:space:]]*(SlurmUser|StateSaveLocation|AuthType|AuthAltTypes|AccountingStorageType)[[:space:]]*='
```

Use packages from the **same Slurm build and repository** as your cluster. Block external access to port 6820 before installation, since package managers may start services automatically.

| Host | What it needs |
| --- | --- |
| Controller (`slurmctld`) | `auth/jwt` and access to the signing key |
| Accounting host (`slurmdbd`, optional) | `auth/jwt` and the same signing key for accounting requests |
| REST host, possibly the controller | `slurmrestd`, JWT and OpenAPI plugins, the cluster's `slurm.conf`, and network access to the configured daemons |
| Login host | `scontrol` and the user's usual Slurm authentication |

[SchedMD's packages](https://slurm.schedmd.com/rest_quickstart.html) include `slurm-smd-slurmrestd` (DEB) or `slurm-slurmrestd` (RPM). With Debian 13's own packages, install [slurm-wlm-jwt-plugin](https://packages.debian.org/trixie/slurm-wlm-jwt-plugin) on the controller and accounting host. On the REST host install [slurmrestd](https://packages.debian.org/trixie/slurmrestd), `slurm-wlm-basic-plugins` and `slurm-wlm-jwt-plugin`.

## Enable JWT authentication

Back up the affected configuration files and plan daemon restarts for a maintenance window. This example uses [Slurm's built-in HS256 signing](https://slurm.schedmd.com/jwt.html). Anyone with the signing key can impersonate cluster users. Keep it off client machines and out of the panel, repositories and logs.

**On the controller**, substitute the actual `SlurmUser` and existing `StateSaveLocation` below. Run this once for a new key. GNU `dd` refuses to overwrite an existing file. Expect `slurm 400 32 bytes` with the example account.

```bash
sudo -u slurm bash -eu <<'EOF'
umask 077
key=/var/spool/slurm/statesave/jwt_hs256.key
dd if=/dev/urandom of="$key" bs=32 count=1 conv=excl status=none
chmod 0400 "$key"
stat -c '%U %a %s bytes' "$key"
EOF
```

Make the same key available to all HA controllers through their protected shared state directory. If using `slurmdbd`, use your secret management system to provision the same bytes on its host, readable by its daemon account with mode `0400`. A separate REST host needs no copy of the key.

Add these settings to `slurm.conf` and, for accounting, [slurmdbd.conf](https://slurm.schedmd.com/slurmdbd.conf.html). Both files are commonly under `/etc/slurm/`. Use the absolute key path on each host. Keep `AuthType` unchanged. Merge existing `AuthAltTypes` and `AuthAltParameters` entries, preserving site policies such as `disable_token_creation`.

```ini
AuthAltTypes=auth/jwt
AuthAltParameters=jwt_key=/var/spool/slurm/statesave/jwt_hs256.key
```

**Decide who can issue tokens before restarting.** This configuration allows users to request their own tokens. To disable self-service, append `,disable_token_creation` to the existing [AuthAltParameters](https://slurm.schedmd.com/slurm.conf.html#OPT_AuthAltParameters) value in `slurm.conf` only. Under that policy, `SlurmUser` can run `scontrol token username=alice lifespan=900` for an approved user and deliver the result privately.

Distribute the updated `slurm.conf` to Slurm clients and the REST host. Keep `slurmdbd.conf` private to the accounting host. Follow the site's failover procedure for HA clusters. For a single controller, restart services in this order.

1. If you changed the accounting configuration, run `sudo systemctl restart slurmdbd` on the accounting host.
2. Run `sudo systemctl restart slurmctld` on the controller.
3. Confirm `scontrol ping` reports the primary controller as `UP` before continuing.

## Configure slurmrestd

On the REST host, use a dedicated unprivileged service account and group, distinct from root and `SlurmUser`. Check `id slurmrestd`. If the package did not create the account, run `sudo useradd --system --user-group --no-create-home --shell /usr/sbin/nologin slurmrestd`. The account must be able to read `slurm.conf`.

Check the installed unit and list plugins as the service account. The `daemon` value selects JWT authentication for these processes. Keep it out of users' shell profiles.

```bash
systemctl cat slurmrestd
sudo -u slurmrestd env SLURM_JWT=daemon slurmrestd -a list
sudo -u slurmrestd env SLURM_JWT=daemon slurmrestd -s list
sudo -u slurmrestd env SLURM_JWT=daemon slurmrestd -d list
```

Look for `rest_auth/jwt`, `openapi/slurmctld` and at least one versioned data parser. For accounting also check for `openapi/slurmdbd`.

Run `sudo systemctl edit slurmrestd`. For a new controller-only service, add this drop-in.

```ini
[Service]
User=slurmrestd
Group=slurmrestd
Environment=SLURM_JWT=daemon
Environment=SLURMRESTD_LISTEN=127.0.0.1:6820
Environment="SLURMRESTD_OPTIONS=-a rest_auth/jwt -s slurmctld"
```

- To enable **accounting**, check that `AccountingStorageType=accounting_storage/slurmdbd` and the database daemon is ready. Replace `-s slurmctld` with `-s slurmctld,slurmdbd` to enable both sets of [REST operations](https://slurm.schedmd.com/slurmrestd.html).
- **Environment files** — Check the `EnvironmentFile` paths from `systemctl cat`, typically `/etc/default/slurmrestd` or `/etc/sysconfig/slurmrestd`. Values there override `Environment=`. Reconcile any existing options and listeners.
- **Hard-coded sockets** — [Upstream units](https://github.com/SchedMD/slurm/blob/slurm-26-05-6-1/etc/slurmrestd.service.in) use `SLURMRESTD_LISTEN`. Some packages, including Debian 13's 24.11.5 unit, put `0.0.0.0:6820` and a Unix socket directly in `ExecStart`. For this loopback-only example, add the two lines below to the same `[Service]` section **only if `ExecStart` contains sockets**. Match the installed binary path and retain required site flags. Check for clients using the old sockets before removing them.

```ini
ExecStart=
ExecStart=/usr/sbin/slurmrestd $SLURMRESTD_OPTIONS
```

Save the drop-in, start the service and inspect its listening address.

```bash
sudo systemctl daemon-reload
sudo systemctl restart slurmrestd
systemctl is-active slurmrestd
sudo ss -ltnp 'sport = :6820'
```

Expect `active` and only `127.0.0.1:6820` in the **Local Address:Port** column. A wildcard in the peer column is normal. If the local address is `0.0.0.0`, `[::]` or `*`, stop the new service and correct the listener. Once verification succeeds, run `sudo systemctl enable slurmrestd` to start it at boot.

## Verify the API

**On a login host**, [request a 15-minute token](https://slurm.schedmd.com/scontrol.html#OPT_token) as an ordinary user in a private terminal. If self-service is disabled, obtain a personal token through your site's issuance procedure. Never distribute a shared administrator token.

```bash
unset SLURM_JWT
scontrol token lifespan=900
```

For a quick check, [connect Slurm Panel](#connect-slurm-panel) and select **Test connection**. To check the API independently, run the block below **on the REST host** using Bash, `curl` 7.55+, `jq` and GNU `sort`.

Adjust `base` for a tunnel or HTTPS gateway. At the hidden prompt paste the JWT or the full `SLURM_JWT=…` line. The block discovers a supported ping route and sends only GET requests. It passes the token through standard input to keep it out of command arguments.

```bash
(
  set +x
  set -euo pipefail
  base=http://127.0.0.1:6820
  service=slurm
  unset token
  curl_args=(-q -sS --max-time 15 --noproxy '127.0.0.1,localhost,::1')
  read -rs -p 'Slurm JWT: ' token
  printf '\n'
  token=${token#SLURM_JWT=}
  : "${token:?Missing token}"
  slurm_get() {
    printf 'X-SLURM-USER-TOKEN: %s\n' "$token" |
      curl "${curl_args[@]}" -f -H @- -H 'Accept: application/json' "$base$1"
  }
  route=$(slurm_get /openapi/v3 |
    jq -r --arg svc "$service" '.paths | keys[] | select(test("^/" + $svc + "/v[0-9.]+/ping/?$"))' |
    sort -V | tail -n 1)
  : "${route:?No ping route in OpenAPI}"
  printf 'GET %s\n' "$route"
  slurm_get "$route" | jq -e '
    ((.errors // []) | length == 0) and
    any(.pings[]?; .responding == true or .pinged == "UP")'
  curl "${curl_args[@]}" -o /dev/null -w 'Anonymous HTTP %{http_code}\n' "$base$route"
)
```

Expect a path such as `/slurm/v0.0.45/ping/`, then `true` and `Anonymous HTTP 401` or `403`. The version depends on your cluster. For accounting, repeat with `service=slurmdb`. A public ping alone cannot prove that a token works. Slurm Panel needs at least one protected read, which can be `/openapi/v3`.

## Connect Slurm Panel

In **Connections**, enter the base URL in **API endpoint** and paste your own token. Leave **Pin API version** blank for automatic detection. Select **Test connection** and check the identity before connecting. Keep any gateway prefix, for example `https://hpc.example.org/cluster-a`. The panel appends `/openapi/v3` and the versioned paths.

| Where the request originates | API base URL |
| --- | --- |
| Desktop or Go web server on the REST host | `http://127.0.0.1:6820` |
| Desktop or Go web server on the machine running a tunnel below | `http://127.0.0.1:16820` |
| Docker or remote web server | An HTTPS gateway reachable from that container or server. Loopback inside the container points to the container itself. |
| Static site | A browser-accessible HTTPS endpoint. Allow CORS preflight for the panel's origin, required methods, `Content-Type` and `X-SLURM-USER-TOKEN`. |

For a temporary SSH tunnel, replace the account and API host and keep the terminal open.

```bash
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:16820:127.0.0.1:6820 admin@api-host
```

For an existing [Kubernetes or K3s Service](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_port-forward/), substitute the namespace, Service name and port. Use one tunnel at a time.

```bash
kubectl -n slurm port-forward --address 127.0.0.1 service/slurm-restapi 16820:6820
```

For shared access, follow [SchedMD's security guidance](https://slurm.schedmd.com/rest.html) and the [panel deployment guide](deployment.md). Use a restricted HTTPS gateway with a trusted certificate. Route `/openapi/v3`, `/slurm/`, `/slurmdb/` and `/util/` as applicable. Slurm Panel sends `X-SLURM-USER-TOKEN` without a separate username header. Preserve each user's token and avoid redirects, logging credentials or injecting a fixed user identity.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Service fails or connection refused | Check `systemctl status slurmrestd` and `sudo journalctl -u slurmrestd -n 50 --no-pager`. Look for missing plugins, unreadable configuration, privileged accounts or duplicate listeners. |
| HTTP 401 or HTTP 500 with a protocol authentication error | Issue a fresh JWT. Check clock synchronization, the forwarded token header, `SLURM_JWT=daemon` and matching keys on the controller and accounting host. |
| HTTP 403 | Check the user's Slurm permissions and gateway policy. For “Cluster endpoint is not allowed”, check the panel's `--allow-endpoint` setting. |
| HTTP 404 or no ping route | Check the gateway prefix and `/openapi/v3`. Remove any extra `/slurm/v…` or `/openapi/v3` suffix from the base URL. |
| The ping check prints `false` | Check `scontrol ping` and connectivity from the REST host to the selected daemon. Inspect its logs for Slurm errors. |
| Connection succeeds but accounting pages are missing | Check the `slurmdbd` plugin, its JWT configuration, the `/slurmdb/` routes and the user's accounting permissions. |
| Local check works but the panel cannot connect | Repeat the check from the panel's network environment. Check the tunnel, DNS, certificate trust, container networking or browser CORS. |

Redact credentials before sharing diagnostics. To roll back, stop the newly added listener, restore the files and drop-in you changed, reload systemd and restart only affected daemons using your site's maintenance procedure. Verify `scontrol ping` again.
