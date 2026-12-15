# 桌面应用

[English](../desktop.md)

Wails 桌面版在独立窗口中运行 Slurm Panel。它连接已有的 Slurm REST API，并与 Web 版共用 Go 后端和双语界面。

## 安装

从对应的 [GitHub Release](https://github.com/SlurmKit/slurm-panel/releases) 下载平台安装包及 SHA-256 校验文件。

| 平台 | 软件包 | 运行条件 |
| --- | --- | --- |
| Windows x64 | `.exe` 安装程序 | 需要 WebView2。缺失时安装程序会联网下载安装。离线机器可预先安装 Microsoft WebView2 Evergreen 独立安装包。 |
| macOS Intel 和 Apple Silicon | 含 `Slurm Panel.app` 的 `.zip` | macOS 12 或更高版本。解压后可将应用移到「应用程序」。构建使用临时签名，按 Gatekeeper 的标准流程分发仍需开发者签名和公证。 |
| Debian 13 及兼容的 Linux 发行版，amd64 或 arm64 | `.deb` | 使用系统 GTK 4 和 WebKitGTK 6.0，通过 `sudo apt install ./slurm-panel-desktop-<版本>-linux-<架构>.deb` 安装。 |

启动 **Slurm Panel** 后，填写 Slurm REST 地址和 JWT，再点击「连接集群」。连接选项见[使用指南](usage.md)。

## 从源码运行与打包

安装 Go 1.26 或更高版本，并准备系统 WebView。在仓库根目录运行：

```bash
go run -tags purego ./apps/desktop
```

可在命令后添加 `--endpoint https://slurm.example.com` 预填集群地址。使用 GTK 3 和 WebKitGTK 4.1 的 Linux 发行版可在源码构建时使用 `-tags purego,gtk3`。

打包脚本还需要相应的平台工具。Linux 使用 `dpkg-deb`，Windows 使用 NSIS，macOS 使用 macOS 命令行工具。从 Linux 交叉打包 macOS 应用时，需要 `rcodesign` 和 Python 3。可指定目标平台与架构，省略时使用当前系统的默认值。

```bash
scripts/package-desktop.sh linux amd64
```

安装包和校验文件输出到 `dist/`。GitHub Actions 会构建所有受支持的发布目标。[浏览器部署](deployment.md)使用独立的服务程序，客户端只需要浏览器。
