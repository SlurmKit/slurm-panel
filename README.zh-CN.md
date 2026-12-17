# <img src="packages/ui/icon.png" width="36" height="36" align="middle" alt="" /> Slurm Panel

[![构建状态](https://github.com/SlurmKit/slurm-panel/actions/workflows/image.yml/badge.svg?branch=main&event=push)](https://github.com/SlurmKit/slurm-panel/actions/workflows/image.yml)

Slurm Panel 是面向 [Slurm Workload Manager](https://slurm.schedmd.com/) 的现代化桌面和 Web 管理面板。它读取集群的 OpenAPI 定义，将 `slurmrestd` 接口转化为可筛选的资源列表、详情页和带校验的操作表单。

[核心特性](#核心特性) · [操作演示](#操作演示) · [快速开始](#快速开始) · [文档](#文档) · [English](README.md)

## 下载 · v0.2.4

| 平台 | 安装包与镜像 |
| --- | --- |
| Windows | [x64 (.exe)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.2.4/slurm-panel-desktop-v0.2.4-windows-amd64.exe) |
| macOS | [Apple Silicon (.zip)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.2.4/slurm-panel-desktop-v0.2.4-macos-arm64.zip) · [Intel (.zip)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.2.4/slurm-panel-desktop-v0.2.4-macos-amd64.zip) |
| Linux | [amd64 (.deb)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.2.4/slurm-panel-desktop-v0.2.4-linux-amd64.deb) · [arm64 (.deb)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.2.4/slurm-panel-desktop-v0.2.4-linux-arm64.deb) |
| Docker (Linux amd64) | `docker pull ghcr.io/slurmkit/slurm-panel:0.2.4` |

[发布说明与 SHA-256 校验文件](https://github.com/SlurmKit/slurm-panel/releases/tag/v0.2.4) · [所有版本](https://github.com/SlurmKit/slurm-panel/releases)

| Web 版 · 集群首页 | 桌面版 · 提交作业 |
| :---: | :---: |
| [![浏览器中的集群首页，显示作业、节点和分区概览](docs/images/web-home-zh-CN.png)](docs/images/web-home-zh-CN.png) | [![深色桌面窗口中的作业提交表单，显示脚本、工作目录和环境变量](docs/images/desktop-submit-zh-CN.png)](docs/images/desktop-submit-zh-CN.png) |

## 核心特性

- **跨版本 REST API 覆盖**。面板自动发现集群支持的 API，默认逐项选择最新可用版本，并根据用户权限调整操作入口。在 Slurm 26.05.6 测试集群上，面板覆盖了 `v0.0.42` 至 `v0.0.45` 公开的全部 **264 个操作**（按版本分别计数）。
- **针对 Slurm 任务设计的表单**。必填项直接显示，高级参数按需展开。提交批处理作业前，面板会根据作业类型检查工作目录和环境变量。创建预留时，面板会检查时间、资源和访问范围，并提示需要补充的内容。
- **响应式集群面板**。从首页进入作业队列、计算节点或分区列表，用筛选条件和自定义列定位资源，再从详情页查看状态。桌面端可拖动调整侧栏宽度，窄屏下通过抽屉菜单切换页面。

## 操作演示

连接集群后，在首页选择 **计算节点**，搜索 `compute-0`，再打开 **节点详情** 查看核心数和 CPU 负载。

![连接 Slurm 集群、搜索计算节点并查看节点详情的操作演示](docs/images/node-tour-zh-CN.gif)

## 快速开始

准备可访问的 Slurm REST API 和 Slurm JWT。可执行的操作取决于集群公开的 OpenAPI 定义和你的 Slurm 权限。

### 桌面版

下载并安装上方对应平台的软件包，打开 **Slurm Panel**。系统要求、WebView 依赖和源码构建步骤见[桌面指南](docs/zh-CN/desktop.md)。

### Web 版

使用 Docker 在本机启动 Web 版。

```sh
docker run -d -p 127.0.0.1:8765:8765 ghcr.io/slurmkit/slurm-panel:0.2.4
```

打开 <http://127.0.0.1:8765>。Docker Compose 部署、离线安装、源码构建和反向代理配置见[部署指南](docs/zh-CN/deployment.md)。

### 连接集群

填写 Slurm REST API 地址（如经过网关，请包含路径前缀），然后粘贴 JWT。如果集群允许用户自行生成令牌，可在 Slurm 环境中运行 `scontrol token lifespan=86400`，申请有效期为 24 小时的令牌。表单也接受完整的 `SLURM_JWT=...`。选择「连接集群」后，面板会发现可用资源和 API 版本。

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
