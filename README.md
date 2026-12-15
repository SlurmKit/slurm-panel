# Slurm Panel

[简体中文](README.zh-CN.md)

Slurm Panel is a desktop and browser dashboard for [Slurm Workload Manager](https://slurm.schedmd.com/). Connect to an existing cluster through `slurmrestd` to manage jobs, nodes, partitions, and accounting resources. Both versions use the same dashboard, with English by default and Simplified Chinese available from the sidebar.

## Get started

### Desktop app

Run Slurm Panel in a dedicated window on Windows x64, macOS (Apple Silicon or Intel), or Linux (amd64 or arm64). Desktop builds are supported by the current source for v0.2.0. See the [desktop guide](docs/desktop.md) for platform requirements, source builds, and packaging. Published downloads, when available, appear on the [Releases page](https://github.com/SlurmKit/slurm-panel/releases). To try the desktop app from a checkout, install Go 1.26 or later and the system WebView listed in the guide, then run `go run -tags purego ./apps/desktop` from the repository root.

### Browser app

To run the published container image, start Docker and run the following from the repository root. Compose currently defaults to the published `0.1.4` image.

```bash
docker compose up -d
```

To run the current source instead, install Go 1.26 or later and run:

```bash
go run ./apps/server
```

Open [http://127.0.0.1:8765](http://127.0.0.1:8765) in a modern browser. The [deployment guide](docs/deployment.md) covers building an image from source, Portainer, offline deployment, and reverse proxies.

### Connect to Slurm

1. Enter the URL of a reachable Slurm REST API, including any gateway path prefix.
2. Paste your Slurm JWT. The form accepts either the token itself or the full `SLURM_JWT=...` assignment. If your cluster permits user-generated tokens, run `scontrol token lifespan=86400` in your Slurm environment to request a token valid for 24 hours.
3. Select **Connect to cluster**. Slurm Panel discovers the available API versions and operations from OpenAPI. Your cluster's API and Slurm permissions determine what you can see and change.

## What you can manage

- **Jobs and allocations** — submit, edit, cancel, or requeue jobs, request allocations, and review job history.
- **Nodes and partitions** — inspect nodes, create dynamic nodes, drain or resume nodes, and configure partitions.
- **Accounts and scheduling policy** — browse account hierarchies, manage users and associations, edit limits, and review QoS, reservations, licenses, and fair share.
- **Cluster operations** — check controller and accounting service connectivity, inspect configuration and statistics, and reload the controller where permitted.

## Documentation

| Guide | Topics |
| --- | --- |
| [Desktop](docs/desktop.md) | System WebView requirements, installation, and packaging |
| [Deployment](docs/deployment.md) | Containers, offline images, reverse proxies, and embedding |
| [Usage](docs/usage.md) | Credentials, API versions, resource operations, and link parameters |
| [Architecture](docs/architecture.md) | Shared dashboard, Go backend, and Wails integration |

The dashboard lives in `packages/ui/`. The browser and desktop entry points are `apps/server/` and `apps/desktop/`, with shared request handling in `internal/panel/`. Report bugs or request features through [GitHub Issues](https://github.com/SlurmKit/slurm-panel/issues).

## License

Slurm Panel is distributed under the GNU General Public License, version 2 or any later version, with an OpenSSL linking exception. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
