# Slurm Panel

[简体中文](README.zh-CN.md)

Slurm Panel is a web interface for [Slurm Workload Manager](https://slurm.schedmd.com/). It connects to an existing cluster through `slurmrestd` to manage jobs, nodes, partitions, and accounting resources. The interface defaults to English. Select **简体中文** in the sidebar to switch languages.

## Quick start

You need Python 3.9 or later, a modern browser, and access to a Slurm REST API. The Python server uses only the standard library.

```bash
git clone https://github.com/SlurmKit/slurm-panel.git
cd slurm-panel
python3 server.py
```

Open [http://127.0.0.1:8765](http://127.0.0.1:8765), enter the API endpoint and a Slurm JWT, then select **Connect to cluster**. On a host where you have a Slurm identity, run `scontrol token lifespan=86400` to create a token valid for 24 hours. The connection form accepts either the JWT or the full `SLURM_JWT=...` assignment.

To use the published container image, run `docker compose up -d` from the repository root. The supplied Compose file publishes the panel on `127.0.0.1:8765` by default.

## Features

| Resources | Operations |
| --- | --- |
| Jobs and history | Submit, edit, cancel, and requeue jobs, request allocations, and view job history |
| Nodes and partitions | Inspect nodes, add dynamic nodes, drain and resume nodes, and configure partitions |
| Accounts, users, and associations | Browse account hierarchies, manage membership, and edit association limits |
| Reservations, licenses, and fair share | Manage reservations and inspect license usage and shares |
| QoS and accounting resources | Manage QoS, clusters, node instances, trackable resources, and workload keys |
| Controller and accounting service | Check connectivity and statistics, inspect configuration, and reload the controller |

Slurm Panel discovers resources and operations from the server's OpenAPI document. The operations you see depend on the cluster's API. Your Slurm permissions determine which operations you can run.

## Documentation

- [Deployment](docs/deployment.md) covers containers, Portainer, offline images, reverse proxies, and embedding.
- [Usage](docs/usage.md) covers connections, API versions, resource operations, and compatibility.
- [Architecture](docs/architecture.md) describes the shared interface, HTTP server, and future desktop integration.
- [Releases](https://github.com/SlurmKit/slurm-panel/releases) lists published images, offline archives, and checksums.
- [Issues](https://github.com/SlurmKit/slurm-panel/issues) tracks bug reports and feature requests.

## Repository layout

| Path | Purpose |
| --- | --- |
| `packages/ui/` | Static dashboard, reusable forms, translations, and Slurm API client |
| `apps/server/` | Python HTTP server that serves the dashboard and forwards requests |
| `server.py` | Command-line entry point for a source checkout |
| `docs/` | English documentation and Simplified Chinese guides |
| `Dockerfile`, `compose.yaml` | Container build and deployment |
| `.github/workflows/image.yml`, `VERSION` | Image validation and releases |

## License

Slurm Panel is distributed under the GNU General Public License, version 2 or any later version, with an OpenSSL linking exception. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
