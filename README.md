# Slurm Panel

[![Build](https://github.com/SlurmKit/slurm-panel/actions/workflows/image.yml/badge.svg?branch=main&event=push)](https://github.com/SlurmKit/slurm-panel/actions/workflows/image.yml)

A desktop and web dashboard for [Slurm Workload Manager](https://slurm.schedmd.com/). Connect to an existing `slurmrestd` endpoint to manage jobs, nodes, partitions, and accounting resources.

[Quickstart](#quickstart) · [Documentation](#documentation) · [Releases](https://github.com/SlurmKit/slurm-panel/releases) · [简体中文](README.zh-CN.md)

| Light theme | Dark theme |
| :---: | :---: |
| [![Slurm Panel home in the light theme](docs/images/home-light.png)](docs/images/home-light.png) | [![Slurm Panel home in the dark theme](docs/images/home-dark.png)](docs/images/home-dark.png) |

## Quickstart

You need a reachable Slurm REST API and a Slurm JWT. The available operations depend on the cluster's OpenAPI schema and your Slurm permissions.

### Web

To run the published container image, run this command from a checkout of the repository:

```sh
docker compose up -d
```

Open <http://127.0.0.1:8765>. To run the current source locally with Go 1.26 or later, use `go run ./apps/server`. See the [deployment guide](docs/deployment.md) for source images, Portainer, and reverse proxies.

### Desktop

The Wails desktop app supports Windows, macOS, and Linux. Download the package for your platform from [GitHub Releases](https://github.com/SlurmKit/slurm-panel/releases/latest). The [desktop guide](docs/desktop.md) lists the supported architectures and system WebView requirements. With Go 1.26 or later and the appropriate system WebView, run this command from the repository root:

```sh
go run -tags purego ./apps/desktop
```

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
