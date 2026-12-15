# Slurm Panel

[English](README.md)

Slurm Panel 是 [Slurm Workload Manager](https://slurm.schedmd.com/) 的桌面和浏览器管理面板。通过 `slurmrestd` 连接现有集群，可管理作业、节点、分区和记账资源。两个版本使用同一套界面，默认显示英文，可在侧栏切换为简体中文。

## 快速开始

### 桌面版

在 Windows x64、macOS（Apple 芯片或 Intel）或 Linux（amd64 或 arm64）上，Slurm Panel 可在独立窗口中运行。当前源码支持构建 v0.2.0 桌面版。[桌面指南](docs/zh-CN/desktop.md)介绍各平台的运行条件、源码构建和打包方式。正式发布后可在 [GitHub Releases](https://github.com/SlurmKit/slurm-panel/releases) 下载。从源码试用时，安装 Go 1.26 或更高版本及指南所列的系统 WebView，再在仓库根目录运行 `go run -tags purego ./apps/desktop`。

### 浏览器版

使用已发布的容器镜像时，启动 Docker 并在仓库根目录运行以下命令。Compose 当前默认使用已发布的 `0.1.4` 镜像。

```bash
docker compose up -d
```

如需运行当前源码，安装 Go 1.26 或更高版本，并执行以下命令。

```bash
go run ./apps/server
```

在现代浏览器中打开 [http://127.0.0.1:8765](http://127.0.0.1:8765)。从源码构建镜像、通过 Portainer 部署、离线部署和反向代理的说明见[部署指南](docs/zh-CN/deployment.md)。

### 连接 Slurm 集群

1. 填写可访问的 Slurm REST API 地址。如果集群通过网关提供服务，请包含网关路径前缀。
2. 粘贴 Slurm JWT。表单接受令牌本身或完整的 `SLURM_JWT=...`。如果集群允许用户自行生成令牌，可在 Slurm 环境中运行 `scontrol token lifespan=86400`，申请有效期为 24 小时的令牌。
3. 选择「连接集群」。面板通过 OpenAPI 发现可用的 API 版本和操作。界面显示的资源及允许执行的操作取决于集群公开的 API 和你的 Slurm 权限。

## 管理功能

- **作业与资源分配**：提交、编辑、取消或重新排队，申请资源分配，查看作业历史。
- **节点与分区**：查看节点、创建动态节点、维护下线或恢复调度，以及配置分区。
- **账户与调度策略**：浏览账户层级，管理用户和关联，调整限额，查看 QoS、预留、许可证和公平共享份额。
- **集群运维**：检查控制器及记账服务的连通性，查看配置和统计信息，并在权限允许时重载控制器。

## 文档

| 指南 | 内容 |
| --- | --- |
| [桌面版](docs/zh-CN/desktop.md) | 系统 WebView、安装与打包 |
| [部署](docs/zh-CN/deployment.md) | 容器、离线镜像、反向代理和嵌入 |
| [使用](docs/zh-CN/usage.md) | 凭据、API 版本、资源操作和链接参数 |
| [架构（英文）](docs/architecture.md) | 共享界面、Go 后端与 Wails 集成 |

共享界面位于 `packages/ui/`。浏览器版与桌面版入口分别位于 `apps/server/` 和 `apps/desktop/`，共用 `internal/panel/` 中的请求处理逻辑。可通过 [GitHub Issues](https://github.com/SlurmKit/slurm-panel/issues) 报告缺陷或提出功能建议。

## 许可证

Slurm Panel 采用 GNU 通用公共许可证第 2 版或任何后续版本（GPL-2.0-or-later），并提供 OpenSSL 链接例外。完整条款见 [LICENSE](LICENSE) 和 [NOTICE](NOTICE)。
