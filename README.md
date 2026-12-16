# <img src="packages/ui/icon.png" width="36" height="36" align="middle" alt="" /> Slurm Panel

[![Build](https://github.com/SlurmKit/slurm-panel/actions/workflows/image.yml/badge.svg?branch=main&event=push)](https://github.com/SlurmKit/slurm-panel/actions/workflows/image.yml)

Slurm Panel is a modern desktop and web dashboard for [Slurm Workload Manager](https://slurm.schedmd.com/). It reads your cluster’s OpenAPI schema and turns `slurmrestd` operations into filterable tables, resource details, and forms with built-in validation.

[Features](#features) · [Demo](#demo) · [Quickstart](#quickstart) · [Documentation](#documentation) · [简体中文](README.zh-CN.md)

## Downloads · v0.2.2

| Platform | Packages and images |
| --- | --- |
| Windows | [x64 (.exe)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.2.2/slurm-panel-desktop-v0.2.2-windows-amd64.exe) |
| macOS | [Apple Silicon (.zip)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.2.2/slurm-panel-desktop-v0.2.2-macos-arm64.zip) · [Intel (.zip)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.2.2/slurm-panel-desktop-v0.2.2-macos-amd64.zip) |
| Linux | [amd64 (.deb)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.2.2/slurm-panel-desktop-v0.2.2-linux-amd64.deb) · [arm64 (.deb)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.2.2/slurm-panel-desktop-v0.2.2-linux-arm64.deb) |
| Docker (Linux amd64) | `docker pull ghcr.io/slurmkit/slurm-panel:0.2.2` |

[Release notes and SHA-256 checksums](https://github.com/SlurmKit/slurm-panel/releases/tag/v0.2.2) · [All releases](https://github.com/SlurmKit/slurm-panel/releases)

| Web · Cluster overview | Desktop · Job submission |
| :---: | :---: |
| [![Cluster overview in a browser with job, node, and partition counts](docs/images/web-home.png)](docs/images/web-home.png) | [![Job submission in a dark desktop window with script, working directory, and environment fields](docs/images/desktop-submit.png)](docs/images/desktop-submit.png) |

## Features

- **REST API coverage across versions.** Slurm Panel discovers the APIs your cluster supports, selects the newest available version of each operation by default, and adapts controls to detected permissions. On the Slurm 26.05.6 test cluster, it covers all **264 operations** advertised across `v0.0.42` through `v0.0.45`, counting each version separately.
- **Forms tailored to Slurm tasks.** Required fields stay visible while advanced options expand on demand. Before submitting a batch job, the panel checks working directory and environment requirements for the job type. When creating a reservation, it checks timing, resources, and access rules and flags missing inputs.
- **A responsive cluster dashboard.** Open the job queue, nodes, or partitions from the home page. Use filters and customizable columns to find a resource, then open its details to inspect its state. Resize the sidebar on desktop or use the navigation drawer on smaller screens.

## Demo

Connect to the cluster, select **Compute nodes** on the home page, and search for `compute-0`. Open **Node details** to check the core count and CPU load.

![Connecting to Slurm, searching for a compute node, and inspecting its details](docs/images/node-tour.gif)

## Quickstart

You need a reachable Slurm REST API and a Slurm JWT. The available operations depend on the cluster's OpenAPI schema and your Slurm permissions.

### Desktop

Install the package for your platform and open **Slurm Panel**. See the [desktop guide](docs/desktop.md) for system requirements, WebView dependencies, and build instructions.

### Web

Run the web dashboard locally with Docker.

```sh
docker run -d -p 127.0.0.1:8765:8765 ghcr.io/slurmkit/slurm-panel:0.2.2
```

Open <http://127.0.0.1:8765>. See the [deployment guide](docs/deployment.md) for Docker Compose, offline installation, source builds, and reverse proxy configuration.

### Connect to Slurm

Enter your Slurm REST API URL, including any gateway path prefix, and paste your JWT. If your cluster allows users to issue tokens, run `scontrol token lifespan=86400` in your Slurm environment to request a token valid for 24 hours. The form also accepts a full `SLURM_JWT=...` assignment. Select **Connect to cluster** to discover the available resources and API versions.

## Documentation

| Guide | Covers |
| --- | --- |
| [Desktop](docs/desktop.md) | Installation, system WebViews, and packaging |
| [Deployment](docs/deployment.md) | Containers, offline images, reverse proxies, and embedding |
| [Usage](docs/usage.md) | Credentials, API versions, resource operations, and link parameters |
| [Architecture](docs/architecture.md) | Shared dashboard, Go backend, and Wails integration |

## Contributing

The dashboard lives in `packages/ui/`. The web and desktop entry points share request handling in `internal/panel/`. Run the Go tests before opening a pull request:

```sh
go test ./internal/panel
```

Report bugs and request features in [GitHub Issues](https://github.com/SlurmKit/slurm-panel/issues). Include your Slurm version, platform, and steps to reproduce the issue. Remove JWTs from logs and examples.

## License

Slurm Panel is distributed under the GNU General Public License, version 2 or any later version, with an OpenSSL linking exception. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
