# 部署到 Cloudflare Workers

[English](../cloudflare-workers.md) · [其他部署方式](deployment.md)

[![部署到 Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/SlurmKit/slurm-panel)

Cloudflare 通过[静态资源服务](https://developers.cloudflare.com/workers/static-assets/)托管面板。浏览器携带用户自己的 JWT 直接请求 Slurm API。这个部署方式不运行 Go 转发服务，Worker 也不保存集群凭据或连接记录。

部署前请确认用户的浏览器能通过 HTTPS 访问 Slurm API，且管理员能在 API 网关配置 CORS。对于内网地址，用户仍需连接集群内网或 VPN。如果只有服务器能访问集群，建议在该网络内运行 [Docker 或 Go 服务](deployment.md)。

## 从 GitHub 部署

根据仓库归属选择以下任一方式。

- **创建自己的副本**。点击上方 **Deploy to Cloudflare**，授权 Git 服务，核对目标仓库、Worker 名称和 Cloudflare 账号，确认后部署。[一键部署按钮](https://developers.cloudflare.com/workers/platform/deploy-buttons/)会在你的 Git 账号中创建仓库副本。后续升级时，需要将上游更新同步到该副本。
- **关联已有仓库**。在 **Workers & Pages** 中点击 **Create application**，选择 **GitHub** 和对应仓库。如果列表中没有该仓库，请检查 Cloudflare GitHub App 对它的访问权限。按下表填写部署设置。

| Workers Builds 设置 | 填写内容 |
| --- | --- |
| Worker 名称 | `slurm-panel`，与 [wrangler.jsonc](../../wrangler.jsonc) 中的 `name` 一致 |
| 生产分支 | `main` |
| 根目录 | 仓库根目录 |
| 构建命令 | 留空，Wrangler 会在部署时构建站点 |
| 部署命令 | `npx wrangler deploy` |

点击 **Save and Deploy**，记下生成的 HTTPS 站点地址，例如 `https://slurm-panel.example.workers.dev`。使用 [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) 后，推送到已关联的生产分支会自动部署。由于网页会处理用户输入的 Slurm 令牌，请限制该分支的写入权限。

## 使用 Wrangler 部署

准备好 Node.js 24 和 npm，在仓库根目录运行以下命令。第一条命令会启动本地预览，使用 Ctrl+C 结束预览后继续。

```sh
npx wrangler dev --local
npx wrangler deploy --dry-run
npx wrangler login
npx wrangler deploy
```

部署前请核对账号和 Worker 名称。如果当前账号中已有其他应用占用该名称，先修改 `wrangler.jsonc` 中的 `name`。使用命令行手动部署时，更新本地代码后重新执行部署命令即可升级。

[构建脚本](../../scripts/build-workers.mjs)会重新生成 `dist/workers/`，其中包含界面文件、[响应头配置](../../deploy/cloudflare/_headers)和静态的 `/settings` 响应。版本号取自 `VERSION`，`forwarding` 固定为 `false`。Wrangler 通过 `npx` 调用固定版本的 [esbuild](https://esbuild.github.io/)，将面板模块合并为一个入口脚本。首次构建需要访问 npm 软件源，无需安装 Go，也不需要配置 Worker 密钥或 Slurm 令牌。

## 在线演示

[在线演示](https://slurm-panel-demo.vktest.workers.dev/demo)由独立的 Worker 提供。每次访问都会创建一个有效期为两小时的独立管理员会话，随后跳转到公共面板的[连接确认页](usage.md#预填连接信息)。面板会从网址的 `#` 片段中读取令牌，清除地址栏中的连接信息，再显示预填的表单。点击「连接集群」即可进入首页。

部署面板不会同时部署演示服务。打开首页 `/` 也不会申请演示会话。为了兼容旧书签，面板通过[静态跳转规则](../../deploy/cloudflare/_redirects)将 `/demo`、`/demo/` 和 `/demo.html` 转到公共演示服务。如果自建站点不需要这些入口，部署前可清空该文件中的规则。

## 配置 API 网关

仅允许面板的确切来源，包括协议、域名和非默认端口，末尾不带路径或哈希片段。以下命令可以在不发送 JWT 的情况下检查跨域预检。请替换两个示例域名，如果使用网关路径前缀，请一并补上。

```sh
curl -i -X OPTIONS 'https://slurm.example.com/openapi/v3' \
  -H 'Origin: https://slurm-panel.example.workers.dev' \
  -H 'Access-Control-Request-Method: GET' \
  -H 'Access-Control-Request-Headers: x-slurm-user-token'
```

网关应先校验来源，对允许的预检请求在进入 Slurm 鉴权前直接返回成功状态，例如 `204`。只读网关可参考以下 [CORS 响应头](https://developer.mozilla.org/zh-CN/docs/Web/HTTP/Guides/CORS)。

```http
Access-Control-Allow-Origin: https://slurm-panel.example.workers.dev
Access-Control-Allow-Methods: GET
Access-Control-Allow-Headers: X-SLURM-USER-TOKEN, Content-Type
Vary: Origin
```

根据网关允许的操作，按需增加 `POST`、`DELETE` 等方法。实际请求的响应也要返回允许的来源，包括错误响应。API 仍需执行身份验证和逐项授权，仅配置 CORS 无法保证只读访问。

## 验证部署

1. 访问面板域名下的 `/settings`，确认版本号和 `"forwarding":false`。打开 `/#/settings` 可进入界面设置页。
2. 进入「连接」，填写 API 地址和个人 JWT。只在可信站点输入凭据，避免将令牌放入仓库、Worker 配置或查询参数。如需从可信门户打开面板，请参阅[预填连接信息](usage.md#预填连接信息)。
3. 打开「首页」和「作业队列」。在浏览器开发者工具的网络面板中，确认 Slurm 请求发往 API 域名并返回集群数据。

[workers.dev 地址](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)默认公开。如需限制面板访问，可为站点配置 Cloudflare Access，并检查所有已启用的部署地址。Slurm API 的访问权限需要单独保护。

## 排查连接问题

| 现象 | 检查方法 |
| --- | --- |
| 浏览器提示网络权限不足，网关没有收到请求 | Chrome 可能会请求访问[局域网或本机服务](https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access)的权限。确认面板可信后，打开该站点的[网站设置](https://support.google.com/chrome/answer/114662?hl=zh-Hans)，允许所需的网络访问并刷新页面。 |
| `OPTIONS` 返回 `401` 或 `403` | 核对面板来源、允许的方法和请求头，在 JWT 校验前处理已获准的预检请求。 |
| 一次匿名 `GET /openapi/v3` 返回 `401`，但面板连接成功 | 这是正常现象。登录时面板还会匿名请求一次，确认接口是否要求身份验证。 |
| **携带** `X-SLURM-USER-TOKEN` 的请求返回 `401` | 检查令牌是否过期、所选集群是否正确、网关是否转发令牌请求头。反馈问题时请隐去令牌。 |
