# Slurm Panel

[![构建状态](https://github.com/SlurmKit/slurm-panel/actions/workflows/image.yml/badge.svg?branch=main&event=push)](https://github.com/SlurmKit/slurm-panel/actions/workflows/image.yml)

Slurm Panel 是 [Slurm Workload Manager](https://slurm.schedmd.com/) 的桌面和 Web 管理面板。通过 `slurmrestd` 连接已有集群，即可管理作业、节点、分区和记账资源。

[快速开始](#快速开始) · [文档](#文档) · [发布记录](https://github.com/SlurmKit/slurm-panel/releases) · [English](README.md)

| 浅色主题 | 深色主题 |
| :---: | :---: |
| [![Slurm Panel 首页，浅色主题](docs/images/home-zh-CN-light.png)](docs/images/home-zh-CN-light.png) | [![Slurm Panel 首页，深色主题](docs/images/home-zh-CN-dark.png)](docs/images/home-zh-CN-dark.png) |

## 快速开始

准备可访问的 Slurm REST API 和 Slurm JWT。可执行的操作取决于集群公开的 OpenAPI 定义和你的 Slurm 权限。

### Web 版

在仓库根目录运行以下命令，启动已发布的容器镜像。

```sh
docker compose up -d
```

打开 <http://127.0.0.1:8765>。也可以用 Go 1.26 或更高版本运行当前源码，命令为 `go run ./apps/server`。源码镜像构建、Portainer 和反向代理的配置见[部署指南](docs/zh-CN/deployment.md)。

### 桌面版

Wails 桌面应用支持 Windows、macOS 和 Linux。从 [GitHub Releases](https://github.com/SlurmKit/slurm-panel/releases/latest) 下载对应平台的安装包。[桌面指南](docs/zh-CN/desktop.md)列出了支持的处理器架构和系统 WebView 要求。安装 Go 1.26 或更高版本及对应的 WebView 后，在仓库根目录运行以下命令。

```sh
go run -tags purego ./apps/desktop
```

### 连接集群

填写 Slurm REST API 地址（如经过网关，请包含路径前缀），然后粘贴 JWT。如果集群允许用户自行生成令牌，可在 Slurm 环境中运行 `scontrol token lifespan=86400`，申请有效期为 24 小时的令牌。表单也接受完整的 `SLURM_JWT=...`。选择「连接集群」后，面板会发现可用资源和 API 版本。

## 功能

- **作业** · 提交、编辑、取消和重新排队，申请资源分配，查看作业历史。
- **节点与分区** · 查看节点状态，创建动态节点，维护下线或恢复调度，配置分区。
- **记账与策略** · 浏览账户和用户，调整关联限额，查看 QoS、预留、许可证和公平共享份额。
- **集群运维** · 检查控制器和记账服务，查看统计和配置，并在权限允许时重载控制器。

界面默认使用英文，可在「设置」中切换到「简体中文」，并选择浅色、深色或跟随系统。

## 文档

| 指南 | 内容 |
| --- | --- |
| [桌面版](docs/zh-CN/desktop.md) | 安装、系统 WebView 和打包 |
| [部署](docs/zh-CN/deployment.md) | 容器、离线镜像、反向代理和嵌入 |
| [使用](docs/zh-CN/usage.md) | 凭据、API 版本、资源操作和链接参数 |
| [架构（英文）](docs/architecture.md) | 共享界面、Go 后端和 Wails 集成 |

## 参与贡献

界面源码位于 `packages/ui/`。Web 版和桌面版共用 `internal/panel/` 中的请求处理逻辑。提交 PR 前可运行 Go 测试。

```sh
go test ./internal/panel
```

通过 [GitHub Issues](https://github.com/SlurmKit/slurm-panel/issues) 报告问题或提出功能建议。报告问题时，请提供 Slurm 版本、运行平台和复现步骤，并从日志和示例中移除 JWT。

## 许可证

Slurm Panel 采用 GNU 通用公共许可证第 2 版或任何后续版本（GPL-2.0-or-later），并提供 OpenSSL 链接例外。完整条款见 [LICENSE](LICENSE) 和 [NOTICE](NOTICE)。
