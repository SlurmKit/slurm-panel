# 部署指南

[English](../deployment.md)

部署面板前，请先[启用 Slurm REST API](slurm-rest-api.md)，再从面板所在的网络环境[验证 API](slurm-rest-api.md#验证-api)。

## Cloudflare Workers

通过 [GitHub 或 Wrangler 部署](cloudflare-workers.md)，由 Cloudflare 托管静态面板。浏览器需要能通过 HTTPS 访问 Slurm API，且网关允许跨域请求。如果只有服务端能访问集群，可在该网络中运行 Go 服务或 Docker 容器。

## Go HTTP 服务

从仓库根目录运行 `go run ./apps/server`。服务默认监听 `127.0.0.1:8765`。通过 `--bind` 和 `--port` 可以调整监听地址与端口，通过 `--endpoint` 可以预填 Slurm REST API 地址。完整选项见 `go run ./apps/server --help`。

服务按照浏览器标签页的连接 ID 转发请求，支持包含网关路径前缀的上游地址。服务端在内存中保存连接 ID 与上游地址，JWT 随各次请求转发。

公开部署时，应以 HTTPS 提供面板，并使用 HTTPS 上游或受保护的本机隧道。反向代理需要保留浏览器发送的 `Host`，包括非默认端口。可用 `--public-origin` 固定面板入口。指定该参数时，需通过 `--allow-endpoint` 或 `--endpoint` 设置允许的集群，`--allow-endpoint` 可重复使用。

## Docker Compose

在仓库根目录启动 [compose.yaml](../../compose.yaml) 中配置的 GHCR 镜像：

```bash
docker compose up -d
```

默认访问 [http://127.0.0.1:8765](http://127.0.0.1:8765)。设置 `PANEL_BIND_IP` 可发布到指定内网地址，设置为 `0.0.0.0` 可发布到所有 IPv4 接口。使用 `docker compose down` 停止并移除容器。运行以下命令可构建并启动当前检出的源码。

```bash
docker build -t slurm-panel:local .
PANEL_IMAGE=slurm-panel:local docker compose up -d
```

## Portainer

在 **Stacks** 中新建 Stack，或在现有 Stack 的 **Editor** 中更新 Compose 配置。以下示例使用 [v0.4.0](https://github.com/SlurmKit/slurm-panel/releases/tag/v0.4.0) 的 Linux/amd64 镜像并对外发布 8765 端口。

```yaml
services:
  slurm-panel:
    image: ghcr.io/slurmkit/slurm-panel:0.4.0
    platform: linux/amd64
    ports:
      - "8765:8765"
    restart: always
```

部署后通过服务器 IP 或域名访问面板，并填写容器能够访问的 Slurm REST API 地址。从 v0.1.3 升级时，旧 Stack 中为允许远程访问而设置的 `--public-origin` 可移除。需要固定面板入口时可继续使用该参数。

使用原 Harbor 代理的环境可将镜像路径前缀 `ghcr.io/` 改为 `harbor.visodom.com/ghcr/`，沿用示例中的标签。如需按摘要锁定镜像，请使用发布说明中的完整镜像引用。

## 离线安装

从相应的 [GitHub Release](https://github.com/SlurmKit/slurm-panel/releases) 下载同一版本的镜像压缩包和 `.sha256` 文件，放在同一目录。以下以 v0.4.0 为例。

```bash
sha256sum -c slurm-panel-v0.4.0-linux-amd64.tar.gz.sha256
docker load -i slurm-panel-v0.4.0-linux-amd64.tar.gz
docker run --rm -p 127.0.0.1:8765:8765 ghcr.io/slurmkit/slurm-panel:0.4.0
```

## 静态托管与嵌入

HTTP 服务和容器均直接提供 `packages/ui/` 中的文件。静态托管时，将 `packages/ui/` 作为站点目录。静态模式由浏览器直接请求 Slurm REST API，上游需允许来自面板站点的跨域请求。静态站点的 iframe 访问范围由托管服务的 CSP `frame-ancestors` 配置决定。

嵌入时可在链接中预填 API 地址和目标页面。JWT 由用户在面板中输入。

```html
<iframe
  title="Slurm 账户管理"
  src="https://panel.example.com/?endpoint=https%3A%2F%2Fslurm.example.com&amp;version=auto&amp;page=accounts&amp;embed=1"
  width="100%"
  height="800"
></iframe>
```

使用 HTTP 服务时，默认允许同源嵌入。通过 `--frame-origin` 可添加允许的父页面来源，该参数可重复使用。父站点的 CSP 也需允许嵌入面板。

```bash
go run ./apps/server --endpoint https://slurm.example.com \
  --public-origin https://panel.example.com \
  --frame-origin https://portal.example.com
```

将 `panel.example.com` 反向代理到本机 8765 端口。所有链接参数见[使用指南](usage.md#链接参数)。
