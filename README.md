# Slurm Panel

输入 slurmrestd 的 API endpoint 和 Slurm JWT，在浏览器管理 Slurm 集群。界面支持简体中文和 English，可在导航区切换语言及浅色、暗色或跟随系统主题，包含作业队列、节点、分区、账户、用户与关联，以及预留、服务质量、作业历史和集群诊断。

## 启动

需要 Python 3.9+ 和现代浏览器。应用无需安装第三方 Python 或 npm 包。

```bash
python3 server.py
```

在同一台电脑打开 **http://127.0.0.1:8765**，填写集群 API 地址、粘贴 JWT，点击「连接集群」。在「连接集群」按钮下方点击「复制命令」，在具备 Slurm 身份的终端执行所选命令。默认有效期为 24 小时（`scontrol token lifespan=86400`）；选择「长期（无限期）」时复制 `scontrol token lifespan=infinite`。输入框支持裸 JWT 或完整的 `SLURM_JWT=...`。生产环境请使用 HTTPS 上游或受保护的本机隧道。

本机服务按标签页的连接 ID 转发 Slurm 请求。每次连接都使用页面填写的地址，支持网关路径前缀。刷新时会重新验证令牌。服务端在内存中保存连接 ID 和地址，令牌只随当前请求转发。可用 `--endpoint` 预填地址。

Python 服务默认监听 `127.0.0.1:8765`。通过 `--bind` 选择监听接口，`--port` 设置端口，例如 `python3 server.py --bind 0.0.0.0 --port 8765`。反向代理应保留原始 Host。需要固定外部来源时可设置 `--public-origin`，并通过 `--allow-endpoint` 或 `--endpoint` 指定集群。

### Portainer 部署或升级

[v0.1.4](https://github.com/SlurmKit/slurm-panel/releases/tag/v0.1.4) 支持通过服务器 IP 或域名打开面板。以下 Stack 使用已核验的内部 Harbor 代理镜像，在宿主机所有网络接口上发布端口 8765。

```yaml
services:
  slurm-panel:
    image: harbor.visodom.com/ghcr/slurmkit/slurm-panel:0.1.4@sha256:3a2c3c68cb85b1337578659189049d9fca5cb3e5b36945dce1b2dd0abae2763d
    platform: linux/amd64
    ports:
      - "8765:8765"
    restart: always
```

在 Portainer 的 **Stacks** 中创建 Stack 并部署。已有 v0.1.3 的用户可在原 Stack 的 **Editor** 中更新镜像和端口映射，点击 **Update the stack**。打开 `http://服务器IP:8765`，在网页中填写容器可访问的 Slurm REST API 地址和令牌。

如果旧 Stack 为解决 `Local access only` 设置了 `--public-origin`，升级后可移除该参数，按不同 IP 或域名访问。需要固定入口时可继续使用。反向代理应转发浏览器原始 Host，包括非默认端口。

### Docker Compose 与离线启动

仓库中的 [compose.yaml](compose.yaml) 使用 GHCR 镜像，默认仅在本机发布端口。在仓库目录运行：

```bash
docker compose up -d
```

打开 http://127.0.0.1:8765。使用 `PANEL_BIND_IP=0.0.0.0 docker compose up -d` 可在所有 IPv4 接口发布端口，也可将该值改为宿主机的内网 IP。停止并移除容器可运行 `docker compose down`。

离线部署时，从 [GitHub Release](https://github.com/SlurmKit/slurm-panel/releases/tag/v0.1.4) 下载 Linux/amd64 镜像压缩包和同名校验文件，放入同一目录后运行：

```bash
sha256sum -c slurm-panel-v0.1.4-linux-amd64.tar.gz.sha256
docker load -i slurm-panel-v0.1.4-linux-amd64.tar.gz
docker run --rm -p 127.0.0.1:8765:8765 ghcr.io/slurmkit/slurm-panel:0.1.4
```

### API 版本

连接页默认自动探测，填写地址和 JWT 后可以点「探测」查看版本与令牌有效期，也可以直接连接。面板先检查 JWT 格式及时间声明，再用目标服务的只读接口验证访问权。若服务只公开匿名可读的接口，面板会提示无法确认令牌。面板会从服务端 `/openapi/v3` 发现可用版本并按版本号排序，常用页面为每项操作选择最新可用实现。需要固定版本时展开连接表单末尾的「高级选项」，填写 `v0.0.44` 或 `0.0.44`，所有资源页面均使用该版本。若服务端不提供指定版本，连接页会列出实际可选版本。

### 链接与 iframe

链接参数 `endpoint` 优先于浏览器记住的地址与启动预设；支持完整 URL 和路径前缀。`version` 可指定版本，`page` 支持 jobs、nodes、partitions、accounts、users、associations、reservations、licenses、shares、history、qos、clusters、instances、tres、wckeys、controller、database、hostlists。`embed=1` 隐藏面包屑导航。JWT 在面板内输入。连接页会在用户点击连接后打开指定页面。

```html
<iframe
  title="Slurm 账户管理"
  src="https://panel.example.com/?endpoint=https%3A%2F%2Fslurm.example.com&amp;version=auto&amp;page=accounts&amp;embed=1"
  width="100%"
  height="800"
>
</iframe>
```

嵌入面板时，可指定面板和父平台的 origin：

```bash
python3 server.py --endpoint https://slurm.example.com \
  --public-origin https://panel.example.com \
  --frame-origin https://portal.example.com
```

将 `panel.example.com` 转发到本机 8765 端口。多个父平台可重复指定 `--frame-origin`。默认允许同源嵌入；父平台自身的 CSP 也需要允许该面板域名。采用静态部署时，在托管服务器上设置对应的 frame-ancestors。

### 不同集群的能力差异

面板从所选 endpoint 获取 OpenAPI。版本、账户、节点、分区名称均从服务端读取。仅提供控制器接口的集群会显示调度相关页面；仅提供记账接口的实例会显示账户管理。具体写操作还受 JWT 权限限制。旧服务若未声明可写的 MaxJobs 字段，面板会省略该快捷操作。各页面从所选版本的服务描述中加载操作和字段。

### 资源管理

| 页面                                               | 常用操作                                                                   |
| -------------------------------------------------- | -------------------------------------------------------------------------- |
| 作业队列与作业历史                                 | 提交脚本、申请分配、查状态、改参数、取消或重排作业、查看资源和历史记录     |
| 计算节点与分区                                     | 查询、创建动态节点、修改节点、配置分区                                     |
| 账户管理                                           | 在账户、用户与关联三个标签页管理成员、属性和策略；在具体关联行调整 MaxJobs |
| 预留、许可证与公平共享                             | 创建或更新预留，查看许可用量和份额                                         |
| 服务质量、集群、节点实例、可跟踪资源、工作负载标识 | 浏览记录，按集群支持的能力修改或删除策略和对象                             |
| 调度控制器与记账服务                               | 检查连通性、查看统计与配置、确认后应用配置或重载控制器                     |
| 节点列表工具                                       | 展开节点范围或将多个节点名压缩为范围                                       |

账户管理按集群、父子账户和成员展示关联树；关联接口不可用时显示账户列表。常用请求字段直接填写，展开「高级」即可填写其余参数。字段由当前操作的 OpenAPI 定义决定，展开或收起不会改变待提交内容。

在「计算节点」中点击节点行的「维护下线」，填写原因并确认即可停止分配新作业。对下线维护或故障节点可点击「恢复上线」。按钮按当前 API 支持的状态操作显示。

在「作业队列」点击某行的「编辑」，可直接修改名称、分区、时限、账户、QoS 和备注。表单按集群支持的字段回填当前值，保存时仅提交改动。展开「高级」即可填写低频字段。

例如在作业队列点击「提交作业」，填写脚本和作业名称，按需选择分区等字段；在「账户管理 → 账户关联」选择用户并调整限额。写操作先显示目标集群和修改内容，结果可在页面内展开。重排和重载也需要确认。集群返回的错误会直接显示在操作窗口中。

连接成功后，当前标签页在 sessionStorage 临时保留地址、令牌、版本和所在页面。同一标签页刷新时会重新认证并恢复页面，无需勾选长期保存。打开「连接设置」后可以继续使用当前会话，点击「返回工作区」回到原页面。新连接验证成功后才切换，点击「断开连接」会清除当前会话。连接页可独立勾选「记住集群地址」和「记住此地址的令牌」。连接成功后保存到当前浏览器的本地存储。仅保存令牌时会同时保存其适用地址用于匹配，地址输入框仍使用启动预设或手动填写。取消勾选即清除相应保存记录。

## 验证范围

在 Slurm 26.05.4 的真实 REST 服务上验证了登录、作业、节点、分区、关联和控制器 ping。该服务发布 4 个 API 版本，共 264 个版本化操作，其中 v0.0.45 有 74 个。这个数字包含同一操作的不同版本。生产集群验收使用只读请求。

已从资源页面在浏览器逐项执行上述 264 个版本化操作并在模拟服务核对方法与路径。针对模拟 REST 服务，已验证 POST 修改限额并回读、取消确认对话框、DELETE 取消作业，以及表单的参数和请求体转发。生产服务上的写操作依赖令牌权限，未逐个执行。

已通过 Chrome 验证自动探测、固定 v0.0.44、未知版本提示以及跨源 iframe 预填。模拟服务验收覆盖 264 个操作的方法、路由、路径及查询参数，并验证通过表单创建、编辑、删除账户及列表回读。

旧版兼容测试使用 SchedMD 的 Slurm 22.05.10 官方 [控制器 OpenAPI](https://github.com/SchedMD/slurm/blob/slurm-22-05-10-1/src/plugins/openapi/v0.0.38/openapi.json) 和 [记账 OpenAPI](https://github.com/SchedMD/slurm/blob/slurm-22-05-10-1/src/plugins/openapi/dbv0.0.38/openapi.json)。在模拟服务上分别加载两种插件规范，验证 v0.0.38 路径拼接、网关前缀、独立导航和分区字段显示。

侧栏直接列出资源与运维页面。资源页直接展示操作按钮；只有筛选参数较多的表单才折叠低频条件。
