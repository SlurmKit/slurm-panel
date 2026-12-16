# <img src="packages/ui/icon.png" width="36" height="36" align="middle" alt="" /> Slurm Panel

[![Build](https://github.com/SlurmKit/slurm-panel/actions/workflows/image.yml/badge.svg?branch=main&event=push)](https://github.com/SlurmKit/slurm-panel/actions/workflows/image.yml)

A desktop and web dashboard for [Slurm Workload Manager](https://slurm.schedmd.com/). Connect to an existing `slurmrestd` endpoint to manage jobs, nodes, partitions, and accounting resources.

[Quickstart](#quickstart) · [Documentation](#documentation) · [简体中文](README.zh-CN.md)

## Downloads · v0.2.0

| Platform | Packages and images |
| --- | --- |
| Windows | [x64 (.exe)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.2.0/slurm-panel-desktop-v0.2.0-windows-amd64.exe) |
| macOS | [Apple Silicon (.zip)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.2.0/slurm-panel-desktop-v0.2.0-macos-arm64.zip) · [Intel (.zip)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.2.0/slurm-panel-desktop-v0.2.0-macos-amd64.zip) |
| Linux | [amd64 (.deb)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.2.0/slurm-panel-desktop-v0.2.0-linux-amd64.deb) · [arm64 (.deb)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.2.0/slurm-panel-desktop-v0.2.0-linux-arm64.deb) |
| Offline Docker image | [Linux amd64 (.tar.gz)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.2.0/slurm-panel-v0.2.0-linux-amd64.tar.gz) |

[Release notes and SHA-256 checksums](https://github.com/SlurmKit/slurm-panel/releases/tag/v0.2.0) · [All releases](https://github.com/SlurmKit/slurm-panel/releases)

![Slurm Panel home with job, node and partition counts and quick actions](docs/images/home-light.png)

## Quickstart

You need a reachable Slurm REST API and a Slurm JWT. The available operations depend on the cluster's OpenAPI schema and your Slurm permissions.

### Desktop

Install the package for your platform and open **Slurm Panel**. See the [desktop guide](docs/desktop.md) for system requirements, WebView dependencies, and build instructions.

### Web

Run `docker compose up -d` from the repository root, then open <http://127.0.0.1:8765>. See the [deployment guide](docs/deployment.md) for offline installation, source builds, and reverse proxy configuration.

### Connect to Slurm

Enter your Slurm REST API URL, including any gateway path prefix, and paste your JWT. If your cluster allows users to issue tokens, run `scontrol token lifespan=86400` in your Slurm environment to request a token valid for 24 hours. The form also accepts a full `SLURM_JWT=...` assignment. Select **Connect to cluster** to discover the available resources and API versions.

## Features

- **Jobs** · Submit, edit, cancel, and requeue jobs. Request allocations and inspect job history.
- **Nodes and partitions** · View node state, create dynamic nodes, drain or resume nodes, and configure partitions.
- **Accounting and policy** · Browse accounts and users, edit association limits, and inspect QoS, reservations, licenses, and fair share.
- **Cluster operations** · Check controller and accounting services, inspect statistics and configuration, and reload the controller when permitted.

The dashboard defaults to English. Open **Settings** to switch to **简体中文** or choose a light, dark, or system theme.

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
