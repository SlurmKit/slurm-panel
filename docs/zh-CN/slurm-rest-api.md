# 为集群启用 Slurm REST API

[English](../slurm-rest-api.md)

本指南面向已有 Slurm 集群的管理员，介绍如何启用 `slurmrestd`，让用户用各自的 JWT 连接 Slurm Panel。示例适用于 Linux、systemd 和 Slurm 24.05 及以上版本。API 先只监听 `127.0.0.1:6820`，面板的 Web 服务默认使用另一个端口 `8765`。

- **已有 `slurmrestd`**，可直接用普通用户的令牌[验证 API](#验证-api)。
- **Slurm 已支持 JWT**，保留现有密钥和签发策略，在 REST 主机上[配置 slurmrestd](#配置-slurmrestd)。
- **首次启用**，从下方开始。可以先接入控制器，再按需接入记账服务。

## 检查集群

在已配置好的 Slurm 客户端上确认控制器响应正常，记下服务账户、状态目录和认证方式。

```bash
scontrol ping
scontrol show config | grep -E '^[[:space:]]*(SlurmUser|StateSaveLocation|AuthType|AuthAltTypes|AccountingStorageType)[[:space:]]*='
```

使用与现有集群**构建版本和来源一致**的软件包。部分系统安装后会自动启动服务，请在安装前限制外部对 6820 端口的访问。

| 主机 | 所需组件 |
| --- | --- |
| 控制器（`slurmctld`） | `auth/jwt` 插件和签名密钥 |
| 记账主机（`slurmdbd`，可选） | `auth/jwt` 插件和与控制器相同的密钥，用于验证记账请求 |
| REST 主机，可与控制器共用 | `slurmrestd`、JWT 和 OpenAPI 插件、集群的 `slurm.conf`，以及到相应服务的网络连接 |
| 登录节点 | `scontrol` 和用户原有的 Slurm 认证环境 |

[SchedMD 提供的安装包](https://slurm.schedmd.com/rest_quickstart.html)名为 `slurm-smd-slurmrestd`（DEB）或 `slurm-slurmrestd`（RPM）。如果使用 Debian 13 发行版自带的包，在控制器和记账主机上安装 [slurm-wlm-jwt-plugin](https://packages.debian.org/trixie/slurm-wlm-jwt-plugin)，在 REST 主机上安装 [slurmrestd](https://packages.debian.org/trixie/slurmrestd)、`slurm-wlm-basic-plugins` 和 `slurm-wlm-jwt-plugin`。

## 启用 JWT 认证

先备份相关配置文件，并在维护窗口安排服务重启。示例使用 [Slurm 内置的 HS256 签名机制](https://slurm.schedmd.com/jwt.html)。持有签名密钥的人可以冒充集群用户。密钥仅供签名和验证服务使用，切勿发送给用户、填入面板或写入代码仓库和日志。

**在控制器上**，将下面的 `slurm` 和目录替换为实际的 `SlurmUser` 和已有的 `StateSaveLocation`。只在首次创建密钥时执行一次。GNU `dd` 会拒绝覆盖现有文件。使用示例账户时，应输出 `slurm 400 32 bytes`。

```bash
sudo -u slurm bash -eu <<'EOF'
umask 077
key=/var/spool/slurm/statesave/jwt_hs256.key
dd if=/dev/urandom of="$key" bs=32 count=1 conv=excl status=none
chmod 0400 "$key"
stat -c '%U %a %s bytes' "$key"
EOF
```

高可用集群的所有控制器应通过受保护的共享状态目录读取同一份密钥。使用 `slurmdbd` 时，通过站点的密钥管理系统把同一份密钥下发到记账主机，文件权限设为 `0400`，属主设为记账服务账户。独立的 REST 主机无需持有密钥。

在 `slurm.conf` 中添加下列配置。启用记账时，在 [slurmdbd.conf](https://slurm.schedmd.com/slurmdbd.conf.html) 中也添加相应配置。两个配置文件通常位于 `/etc/slurm/`，密钥路径填写各自主机上的实际绝对路径。保留原有 `AuthType`。如果已有 `AuthAltTypes` 或 `AuthAltParameters`，请合并配置，保留 `disable_token_creation` 等站点策略。

```ini
AuthAltTypes=auth/jwt
AuthAltParameters=jwt_key=/var/spool/slurm/statesave/jwt_hs256.key
```

**重启前先确定令牌签发策略。** 上述配置允许用户自行申请个人令牌。如需关闭自助签发，仅在 `slurm.conf` 的 [AuthAltParameters](https://slurm.schedmd.com/slurm.conf.html#OPT_AuthAltParameters) 现有值末尾追加 `,disable_token_creation`。此时可由 `SlurmUser` 为获准用户执行 `scontrol token username=alice lifespan=900`，再通过安全渠道将令牌交给本人。

将更新后的 `slurm.conf` 同步到 Slurm 客户端和 REST 主机。`slurmdbd.conf` 只保留在记账主机上。高可用集群请遵循站点的切换流程。单控制器集群按以下顺序重启服务。

1. 若修改了记账配置，在记账主机上执行 `sudo systemctl restart slurmdbd`。
2. 在控制器上执行 `sudo systemctl restart slurmctld`。
3. 执行 `scontrol ping`，确认主控制器状态为 `UP` 后再继续。

## 配置 slurmrestd

在 REST 主机上为服务使用独立的低权限账户和用户组，避开 root、`SlurmUser` 及其主组。先执行 `id slurmrestd` 检查。若软件包未创建账户，可执行 `sudo useradd --system --user-group --no-create-home --shell /usr/sbin/nologin slurmrestd`。确保该账户能读取 `slurm.conf`。

检查已安装的服务单元，并用服务账户列出可用插件。`daemon` 让这些进程使用 JWT 认证。请勿将 `SLURM_JWT=daemon` 写入用户的 Shell 启动文件。

```bash
systemctl cat slurmrestd
sudo -u slurmrestd env SLURM_JWT=daemon slurmrestd -a list
sudo -u slurmrestd env SLURM_JWT=daemon slurmrestd -s list
sudo -u slurmrestd env SLURM_JWT=daemon slurmrestd -d list
```

输出中应有 `rest_auth/jwt`、`openapi/slurmctld` 和至少一个带版本号的解析器。启用记账时还应有 `openapi/slurmdbd`。

执行 `sudo systemctl edit slurmrestd`。首次配置且只需控制器接口时，添加以下内容。

```ini
[Service]
User=slurmrestd
Group=slurmrestd
Environment=SLURM_JWT=daemon
Environment=SLURMRESTD_LISTEN=127.0.0.1:6820
Environment="SLURMRESTD_OPTIONS=-a rest_auth/jwt -s slurmctld"
```

- 如需**记账接口**，请确认集群配置了 `AccountingStorageType=accounting_storage/slurmdbd` 且记账服务已就绪。将 `-s slurmctld` 替换为 `-s slurmctld,slurmdbd`，即可同时提供两类 [REST 接口](https://slurm.schedmd.com/slurmrestd.html)。
- 检查 `systemctl cat` 列出的**环境文件**（`EnvironmentFile`），常见路径为 `/etc/default/slurmrestd` 或 `/etc/sysconfig/slurmrestd`。这些文件中的同名变量会覆盖 `Environment=`，请统一启动选项和监听地址。
- 核对**启动命令中的监听地址**。[上游服务单元](https://github.com/SchedMD/slurm/blob/slurm-26-05-6-1/etc/slurmrestd.service.in)使用 `SLURMRESTD_LISTEN`。部分发行版（如 Debian 13 的 24.11.5）将 `0.0.0.0:6820` 和 Unix 套接字直接写入 `ExecStart`。本例只监听本机，**仅当 `ExecStart` 已指定监听地址时**，在同一段 `[Service]` 下追加以下两行。请核对二进制路径，保留站点必需的启动参数，并先确认旧套接字没有其他客户端依赖。

```ini
ExecStart=
ExecStart=/usr/sbin/slurmrestd $SLURMRESTD_OPTIONS
```

保存配置后，启动服务并检查监听地址。

```bash
sudo systemctl daemon-reload
sudo systemctl restart slurmrestd
systemctl is-active slurmrestd
sudo ss -ltnp 'sport = :6820'
```

服务状态应为 `active`，**Local Address:Port** 列应只有 `127.0.0.1:6820`。对端地址列出现通配符是正常的。若本地地址为 `0.0.0.0`、`[::]` 或 `*`，先停止新服务并修正监听地址。完成下方验证后，可执行 `sudo systemctl enable slurmrestd` 设置开机启动。

## 验证 API

**在登录节点上**，以普通用户身份在私密终端中[申请一枚有效期为 15 分钟的令牌](https://slurm.schedmd.com/scontrol.html#OPT_token)。若站点禁用了自助签发，请按站点流程获取个人令牌。请勿分发共用的管理员令牌。

```bash
unset SLURM_JWT
scontrol token lifespan=900
```

快速检查可以直接[连接 Slurm Panel](#连接-slurm-panel)，点击「测试连接」。如需单独验证 API，请**在 REST 主机上**将下方整段命令粘贴到 Bash 中执行，需要 `curl` 7.55 及以上版本、`jq` 和 GNU `sort`。

使用隧道或 HTTPS 网关时，请先修改 `base`。看到提示后粘贴 JWT 或完整的 `SLURM_JWT=…`，输入不会回显。命令会自动查找可用的 ping 接口，只发送 GET 请求。令牌通过标准输入传给 curl，避免出现在进程参数里。

```bash
(
  set +x
  set -euo pipefail
  base=http://127.0.0.1:6820
  service=slurm
  unset token
  curl_args=(-q -sS --max-time 15 --noproxy '127.0.0.1,localhost,::1')
  read -rs -p 'Slurm JWT: ' token
  printf '\n'
  token=${token#SLURM_JWT=}
  : "${token:?Missing token}"
  slurm_get() {
    printf 'X-SLURM-USER-TOKEN: %s\n' "$token" |
      curl "${curl_args[@]}" -f -H @- -H 'Accept: application/json' "$base$1"
  }
  route=$(slurm_get /openapi/v3 |
    jq -r --arg svc "$service" '.paths | keys[] | select(test("^/" + $svc + "/v[0-9.]+/ping/?$"))' |
    sort -V | tail -n 1)
  : "${route:?No ping route in OpenAPI}"
  printf 'GET %s\n' "$route"
  slurm_get "$route" | jq -e '
    ((.errors // []) | length == 0) and
    any(.pings[]?; .responding == true or .pinged == "UP")'
  curl "${curl_args[@]}" -o /dev/null -w 'Anonymous HTTP %{http_code}\n' "$base$route"
)
```

正常情况下会依次显示类似 `/slurm/v0.0.45/ping/` 的路径、`true` 和 `Anonymous HTTP 401` 或 `403`。具体版本由集群决定。验证记账服务时，将 `service=slurm` 改成 `service=slurmdb` 再运行一次。仅靠允许匿名访问的 ping 接口无法判断令牌是否有效。面板需要至少一个受保护的只读接口，`/openapi/v3` 也可以。

## 连接 Slurm Panel

打开「连接管理」，在「集群地址」中填写 API 基础地址，粘贴自己的令牌。「固定 API 版本」留空，选择「测试连接」，核对身份后再连接。网关地址应保留路径前缀，例如 `https://hpc.example.org/cluster-a`。面板会自动追加 `/openapi/v3` 和带版本号的接口路径。

| 发起请求的位置 | 集群地址 |
| --- | --- |
| 桌面版或 Go Web 服务与 REST 服务在同一台主机 | `http://127.0.0.1:6820` |
| 桌面版或 Go Web 服务与下方隧道在同一台主机 | `http://127.0.0.1:16820` |
| Docker 容器或远端 Web 服务器 | 填写容器或服务器可访问的 HTTPS 网关地址。容器中的 `127.0.0.1` 指向容器自身。 |
| 静态站点 | 填写浏览器可访问的 HTTPS 地址。上游需处理 CORS 预检，允许面板来源、所需的请求方法以及 `Content-Type` 和 `X-SLURM-USER-TOKEN` 请求头。 |

临时使用 SSH 隧道时，替换用户名和 REST 主机名，保持终端开启。

```bash
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:16820:127.0.0.1:6820 admin@api-host
```

如果 [Kubernetes 或 K3s](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_port-forward/) 中已有对应的 Service，可使用端口转发。按实际情况替换命名空间、服务名和端口。两种隧道任选一种即可。

```bash
kubectl -n slurm port-forward --address 127.0.0.1 service/slurm-restapi 16820:6820
```

多人访问时，参考 [SchedMD 的安全建议](https://slurm.schedmd.com/rest.html)和[面板部署指南](deployment.md)，使用证书可信、限制访问范围的 HTTPS 网关。按需保留 `/openapi/v3`、`/slurm/`、`/slurmdb/` 和 `/util/` 路径。面板通过 `X-SLURM-USER-TOKEN` 发送令牌，不单独发送用户名请求头。请透传每位用户的令牌，避免重定向、记录凭据或给所有请求注入同一用户身份。

## 常见问题

| 现象 | 排查方法 |
| --- | --- |
| 服务启动失败或连接被拒绝 | 查看 `systemctl status slurmrestd` 和 `sudo journalctl -u slurmrestd -n 50 --no-pager`。检查插件是否缺失、配置文件是否可读、服务账户权限是否过高、监听地址是否重复。 |
| HTTP 401，或 HTTP 500 且提示协议认证错误 | 重新签发短期 JWT。检查主机时钟、令牌请求头、`SLURM_JWT=daemon`，以及控制器和记账主机的密钥是否一致。 |
| HTTP 403 | 检查用户的 Slurm 权限和网关策略。若提示集群地址未获允许，检查面板的 `--allow-endpoint` 配置。 |
| HTTP 404 或未找到 ping 接口 | 核对网关前缀和 `/openapi/v3`，去掉基础地址中多余的 `/slurm/v…` 或 `/openapi/v3` 后缀。 |
| ping 检查输出 `false` | 执行 `scontrol ping`，检查 REST 主机到目标服务的网络连接，并查看对应服务日志中的 Slurm 错误。 |
| 连接成功但看不到记账页面 | 检查 `slurmdbd` 插件、记账服务的 JWT 配置、`/slurmdb/` 路由和用户记账权限。 |
| 本机验证正常，面板连接失败 | 从实际发起请求的网络环境重新验证。检查隧道、DNS、证书信任、容器网络或浏览器跨域配置。 |

分享诊断信息前请移除凭据。如需回退，先停止新增的监听服务，恢复本次修改的配置文件和 systemd 覆盖项，重新加载 systemd，再按站点维护流程重启受影响的服务。最后用 `scontrol ping` 确认集群状态。
