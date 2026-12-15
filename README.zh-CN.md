# Slurm Panel

[English](README.md)

Slurm Panel 是面向 [Slurm Workload Manager](https://slurm.schedmd.com/) 的 Web 管理界面。它通过 `slurmrestd` 查询和管理作业、计算节点、分区及记账资源。项目提供 Web 版和 Wails 桌面版。界面默认使用英语，可切换为简体中文并记住选择。主题支持浅色、深色和跟随系统。

## 快速开始

从源码运行需要 Go 1.26 或更高版本。Web 版需要现代浏览器。两种版本均需要可访问的 Slurm REST API 和有效的 Slurm JWT。

```bash
git clone https://github.com/SlurmKit/slurm-panel.git
cd slurm-panel
go run ./apps/server
```

打开 [http://127.0.0.1:8765](http://127.0.0.1:8765)，填写 API 地址和 JWT，然后选择「连接集群」。可在具备 Slurm 身份的终端运行 `scontrol token lifespan=86400` 生成有效期为 24 小时的令牌。面板支持直接粘贴 JWT 或完整的 `SLURM_JWT=...`。

使用已发布的容器镜像时，在仓库根目录运行 `docker compose up -d`。Compose 默认将面板发布到 `127.0.0.1:8765`。

桌面版的安装和源码运行方式见[桌面指南](docs/zh-CN/desktop.md)。

## 管理功能

| 资源 | 支持的操作 |
| --- | --- |
| 作业与历史记录 | 提交和编辑作业、请求资源分配、取消或重排作业、查询历史记录 |
| 计算节点与分区 | 查询节点、创建动态节点、维护下线与恢复上线、配置分区 |
| 账户、用户与关联 | 浏览账户层级、管理成员和策略、调整关联限额 |
| 预留、许可证与公平共享 | 管理预留、查看许可证用量和公平共享份额 |
| QoS 与其他记账资源 | 管理服务质量、集群、节点实例、可跟踪资源和工作负载标识 |
| 调度控制器与记账服务 | 检查连通性、查看配置和统计、应用配置或重载控制器 |

面板从服务端 OpenAPI 发现可用版本、资源和操作。实际可见功能取决于集群公开的 API，写操作受 JWT 对应的 Slurm 权限控制。

## 文档

- [桌面安装与构建](docs/zh-CN/desktop.md)涵盖 Windows、macOS 和 Linux。
- [部署指南](docs/zh-CN/deployment.md)涵盖容器、Portainer、离线安装、反向代理和 iframe。
- [使用指南](docs/zh-CN/usage.md)涵盖 API 版本、令牌、资源操作和兼容性验证。
- [发布记录](https://github.com/SlurmKit/slurm-panel/releases)提供桌面安装包、容器镜像、离线包和校验文件。
- [问题跟踪](https://github.com/SlurmKit/slurm-panel/issues)用于报告缺陷和提交功能建议。

## 仓库结构

| 路径 | 用途 |
| --- | --- |
| `apps/server/` | 用于浏览器和容器部署的 Go HTTP 服务 |
| `apps/desktop/` | Wails 桌面应用和安装包配置 |
| `internal/panel/` | Web 与桌面端共用的资源服务和 Slurm 请求转发 |
| `packages/ui/` | 共享界面、表单、语言目录和 Slurm API 客户端 |
| `docs/` | 部署、使用与兼容性文档 |
| `Dockerfile`、`compose.yaml` | 镜像构建与部署配置 |
| `.github/workflows/image.yml` | 构建校验、桌面打包和发布流程 |
| `VERSION` | 发布版本号 |

共享界面可独立静态托管。Web 版和 Wails 桌面端共用 Go 请求转发服务，桌面端通过 Wails 资源服务处理请求。详见[架构文档（英文）](docs/architecture.md)。

## 许可证

本项目采用 GNU 通用公共许可证第 2 版或任何后续版本（GPL-2.0-or-later），并提供与 Slurm 相同用途的 OpenSSL 链接例外。完整条款见 [LICENSE](LICENSE) 和 [NOTICE](NOTICE)。
