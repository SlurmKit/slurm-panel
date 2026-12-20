# <img src="packages/ui/icon.svg" width="36" height="36" align="middle" alt="" /> Slurm Panel

[![Build](https://github.com/SlurmKit/slurm-panel/actions/workflows/image.yml/badge.svg?branch=main&event=push)](https://github.com/SlurmKit/slurm-panel/actions/workflows/image.yml)

Slurm Panel is a modern desktop and web dashboard for [Slurm Workload Manager](https://slurm.schedmd.com/). It reads your cluster’s OpenAPI schema and turns `slurmrestd` operations into filterable tables, resource details, and forms with built-in validation.

[**Try the live demo**](https://slurm-panel-demo.vktest.workers.dev/demo) · [Features](#features) · [Walkthrough](#demo) · [Quickstart](#quickstart) · [Documentation](#documentation) · [简体中文](README.zh-CN.md)

## Downloads · v0.5.1

| Platform | Packages and images |
| --- | --- |
| Windows | [x64 (.exe)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.5.1/slurm-panel-desktop-v0.5.1-windows-amd64.exe) |
| macOS | [Apple Silicon (.zip)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.5.1/slurm-panel-desktop-v0.5.1-macos-arm64.zip) · [Intel (.zip)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.5.1/slurm-panel-desktop-v0.5.1-macos-amd64.zip) |
| Linux | [amd64 (.deb)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.5.1/slurm-panel-desktop-v0.5.1-linux-amd64.deb) · [arm64 (.deb)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.5.1/slurm-panel-desktop-v0.5.1-linux-arm64.deb) |
| Docker (Linux amd64) | `docker pull ghcr.io/slurmkit/slurm-panel:0.5.1` |
| Cloudflare Workers | [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/SlurmKit/slurm-panel) · [Deployment guide](docs/cloudflare-workers.md) |

[Release notes and SHA-256 checksums](https://github.com/SlurmKit/slurm-panel/releases/tag/v0.5.1) · [All releases](https://github.com/SlurmKit/slurm-panel/releases)

**Development preview** · View GPU, NPU and FPGA allocations alongside MPS shares. Expand **GPU** for a breakdown by model.

[![Slurm Panel in a browser showing job and node counts, partitions and resource allocations by model](docs/images/web-home.png)](docs/images/web-home.png)

[Light overview](docs/images/home-light.png) · [Dark overview](docs/images/home-dark.png) · [Job submission for 64 H100 nodes](docs/images/desktop-submit.png)

## Features

- **REST API coverage across versions.** Slurm Panel discovers the APIs your cluster supports, selects the newest available version of each operation by default, and adapts controls to detected permissions. On the Slurm 26.05.6 test cluster, it covers all **264 operations** advertised across `v0.0.42` through `v0.0.45`, counting each version separately.
- **Guided job submission and reservations.** Fill empty fields from common `#SBATCH` directives, enter memory in GiB and choose dates in local time. Review the exact request before submitting. Common Slurm errors point back to the relevant field.
- **Job history and diagnostics.** Focus on your own jobs or [search accounting records](docs/usage.md#search-job-history) by time, user, job ID, partition, state and exit code. Compare requeued attempts and inspect the steps of a failed job.
- **A responsive dashboard.** Customize columns and filters for each connection. Open a record to see its key fields, search nested values or inspect the original JSON. The layout adapts to desktop windows and small screens.

## Demo

[Open the live demo](https://slurm-panel-demo.vktest.workers.dev/demo) and select **Connect to cluster**. Each visitor gets a separate two-hour administrator session. Expand **GPU** on the home page to compare models, or submit a job without affecting other visitors. Use sample data only.

The walkthrough below shows how to find a node range in [**Partitions**](docs/images/web-partitions.png), look up a node in [**Compute nodes**](docs/images/web-nodes.png) and check its GPU allocations.

![Connecting to Slurm, browsing partitions and inspecting GPU allocation on node h100-0033](docs/images/node-tour.gif)

## Quickstart

You need a reachable Slurm REST API and a personal Slurm JWT. If your cluster does not yet provide them, follow the [administrator guide to enabling the API](docs/slurm-rest-api.md). Available operations depend on the cluster's OpenAPI schema and your Slurm permissions.

### Desktop

Install the package for your platform and open **Slurm Panel**. See the [desktop guide](docs/desktop.md) for system requirements, WebView dependencies, and build instructions.

### Web

Run the web dashboard locally with Docker.

```sh
docker run -d -p 127.0.0.1:8765:8765 ghcr.io/slurmkit/slurm-panel:0.5.1
```

Open <http://127.0.0.1:8765>. See the [deployment guide](docs/deployment.md) for Docker Compose, offline installation, source builds, and reverse proxy configuration.

### Cloudflare Workers

[Deploy the static dashboard](docs/cloudflare-workers.md) from GitHub. Each browser connects directly to your Slurm REST API over HTTPS. The API gateway must allow the dashboard origin through CORS. For a private cluster, users need network access, such as a VPN.

### Connect to Slurm

Enter your Slurm REST API URL, including any gateway path prefix, and paste your JWT. If your cluster allows users to issue tokens, run `scontrol token lifespan=86400` in your Slurm environment to request a token valid for 24 hours. The form also accepts a full `SLURM_JWT=...` assignment. Select **Connect to cluster** to discover the available resources and API versions.

## Documentation

| Guide | Covers |
| --- | --- |
| [Desktop](docs/desktop.md) | Installation, system WebViews, and packaging |
| [Enable the Slurm REST API](docs/slurm-rest-api.md) | Configure `slurmrestd`, issue JWTs, and verify access |
| [Deployment](docs/deployment.md) | Containers, offline images, reverse proxies, and embedding |
| [Cloudflare Workers](docs/cloudflare-workers.md) | One-click deployment, Git integration, and API gateway configuration |
| [Usage](docs/usage.md) | Credentials, API versions, resource operations, and link parameters |
| [Architecture](docs/architecture.md) | Shared dashboard, Go backend, and Wails integration |

## Contributing

The dashboard lives in `packages/ui/`. The web and desktop entry points share request handling in `internal/panel/`. Run the dashboard and backend tests before opening a pull request.

```sh
node --test tests/*.test.mjs
go test ./internal/panel
```

Report bugs and request features in [GitHub Issues](https://github.com/SlurmKit/slurm-panel/issues). Include your Slurm version, platform, and steps to reproduce the issue. Remove JWTs from logs and examples.

## License

Slurm Panel is distributed under the GNU General Public License, version 2 or any later version, with an OpenSSL linking exception. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
