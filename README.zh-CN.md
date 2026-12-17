# <img src="packages/ui/icon.svg" width="36" height="36" align="middle" alt="" /> Slurm Panel

[![构建状态](https://github.com/SlurmKit/slurm-panel/actions/workflows/image.yml/badge.svg?branch=main&event=push)](https://github.com/SlurmKit/slurm-panel/actions/workflows/image.yml)

Slurm Panel 是面向 [Slurm Workload Manager](https://slurm.schedmd.com/) 的现代化桌面和 Web 管理面板。它读取集群的 OpenAPI 定义，将 `slurmrestd` 接口转化为可筛选的资源列表、详情页和带校验的操作表单。

[**在线体验**](https://slurm-panel-demo.vktest.workers.dev/demo) · [核心特性](#核心特性) · [操作演示](#操作演示) · [快速开始](#快速开始) · [文档](#文档) · [English](README.md)

## 下载 · v0.4.0

| 平台 | 安装包与镜像 |
| --- | --- |
| Windows | [x64 (.exe)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.4.0/slurm-panel-desktop-v0.4.0-windows-amd64.exe) |
| macOS | [Apple Silicon (.zip)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.4.0/slurm-panel-desktop-v0.4.0-macos-arm64.zip) · [Intel (.zip)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.4.0/slurm-panel-desktop-v0.4.0-macos-amd64.zip) |
| Linux | [amd64 (.deb)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.4.0/slurm-panel-desktop-v0.4.0-linux-amd64.deb) · [arm64 (.deb)](https://github.com/SlurmKit/slurm-panel/releases/download/v0.4.0/slurm-panel-desktop-v0.4.0-linux-arm64.deb) |
| Docker (Linux amd64) | `docker pull ghcr.io/slurmkit/slurm-panel:0.4.0` |
| Cloudflare Workers | [![部署到 Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/SlurmKit/slurm-panel) · [部署指南](docs/zh-CN/cloudflare-workers.md) |

[发布说明与 SHA-256 校验文件](https://github.com/SlurmKit/slurm-panel/releases/tag/v0.4.0) · [所有版本](https://github.com/SlurmKit/slurm-panel/releases)

**开发版预览** · 首页展示 GPU、NPU、FPGA 和 MPS 共享配额的分配情况。展开 **GPU** 可按型号查看余量。

[![浏览器中的 Slurm Panel 首页，展示作业、计算节点、分区和各型号资源的分配情况](docs/images/web-home-zh-CN.png)](docs/images/web-home-zh-CN.png)

[浅色首页](docs/images/home-zh-CN-light.png) · [深色首页](docs/images/home-zh-CN-dark.png) · [申请 64 个 H100 节点的作业提交表单](docs/images/desktop-submit-zh-CN.png)

## 核心特性

- **跨版本 REST API 覆盖**。面板自动发现集群支持的 API，默认逐项选择最新可用版本，并根据用户权限调整操作入口。在 Slurm 26.05.6 测试集群上，面板覆盖了 `v0.0.42` 至 `v0.0.45` 公开的全部 **264 个操作**（按版本分别计数）。
- **作业提交与资源预留**。从常用 `#SBATCH` 指令填入空白字段，用 GiB 填写内存，按本地时间选择日期。提交前可以核对实际请求，常见 Slurm 错误会定位到对应字段。
- **作业追踪与诊断**。一键只看自己的作业，或按时间、用户、作业 ID、分区、状态和退出码[查询历史作业](docs/zh-CN/usage.md#查询历史作业)。对比重新排队前后的记录，查看失败作业的执行步骤。
- **响应式集群面板**。每个连接分别记住显示列和筛选条件。详情页先展示关键信息，也可以搜索嵌套字段或查看原始 JSON。布局适配桌面窗口与窄屏设备。

## 操作演示

[打开在线演示](https://slurm-panel-demo.vktest.workers.dev/demo)，点击 **连接集群** 即可进入首页。每位访客都有独立的两小时管理员会话，可以展开 **GPU** 对比不同型号的用量，也可以试着提交作业，操作不会影响其他访客。请只使用示例数据。

下方演示了如何在[**分区**](docs/images/web-partitions-zh-CN.png)中查看节点范围，在[**计算节点**](docs/images/web-nodes-zh-CN.png)中搜索节点，再打开 **节点详情** 查看已分配的 GPU 编号。

![连接 Slurm 集群、浏览分区并查看 h100-0033 节点的 GPU 分配情况](docs/images/node-tour-zh-CN.gif)

## 快速开始

连接前请准备好 Slurm REST API 地址和个人 JWT。集群管理员可参考[启用 Slurm REST API](docs/zh-CN/slurm-rest-api.md)完成配置。可执行的操作取决于集群公开的 OpenAPI 定义和你的 Slurm 权限。

### 桌面版

下载并安装上方对应平台的软件包，打开 **Slurm Panel**。系统要求、WebView 依赖和源码构建步骤见[桌面指南](docs/zh-CN/desktop.md)。

### Web 版

使用 Docker 在本机启动 Web 版。

```sh
docker run -d -p 127.0.0.1:8765:8765 ghcr.io/slurmkit/slurm-panel:0.4.0
```

打开 <http://127.0.0.1:8765>。Docker Compose 部署、离线安装、源码构建和反向代理配置见[部署指南](docs/zh-CN/deployment.md)。

### Cloudflare Workers

可直接从 GitHub [部署静态面板](docs/zh-CN/cloudflare-workers.md)。浏览器通过 HTTPS 直连 Slurm REST API，API 网关需要通过 CORS 允许面板来源。访问内网集群时，用户需要先连接内网或 VPN。

### 连接集群

填写 Slurm REST API 地址（如经过网关，请包含路径前缀），然后粘贴 JWT。如果集群允许用户自行生成令牌，可在 Slurm 环境中运行 `scontrol token lifespan=86400`，申请有效期为 24 小时的令牌。表单也接受完整的 `SLURM_JWT=...`。选择「连接集群」后，面板会发现可用资源和 API 版本。

## 文档

| 指南 | 内容 |
| --- | --- |
| [桌面版](docs/zh-CN/desktop.md) | 安装、系统 WebView 和打包 |
| [启用 Slurm REST API](docs/zh-CN/slurm-rest-api.md) | 配置 `slurmrestd`、签发 JWT 和验证访问权限 |
| [部署](docs/zh-CN/deployment.md) | 容器、离线镜像、反向代理和嵌入 |
| [Cloudflare Workers](docs/zh-CN/cloudflare-workers.md) | 一键部署、关联 GitHub 和配置 API 网关 |
| [使用](docs/zh-CN/usage.md) | 凭据、API 版本、资源操作和链接参数 |
| [架构（英文）](docs/architecture.md) | 共享界面、Go 后端和 Wails 集成 |

## 参与贡献

界面源码位于 `packages/ui/`。Web 版和桌面版共用 `internal/panel/` 中的请求处理逻辑。提交 PR 前可运行界面和后端测试。

```sh
node --test tests/*.test.mjs
go test ./internal/panel
```

通过 [GitHub Issues](https://github.com/SlurmKit/slurm-panel/issues) 报告问题或提出功能建议。报告问题时，请提供 Slurm 版本、运行平台和复现步骤，并从日志和示例中移除 JWT。

## 许可证

Slurm Panel 采用 GNU 通用公共许可证第 2 版或任何后续版本（GPL-2.0-or-later），并提供 OpenSSL 链接例外。完整条款见 [LICENSE](LICENSE) 和 [NOTICE](NOTICE)。
