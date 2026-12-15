# Desktop application

[简体中文](zh-CN/desktop.md)

The Wails application opens Slurm Panel in a dedicated window. It connects to an existing Slurm REST API and shares the same Go backend and bilingual dashboard as the Web version.

## Install

Download the package for your platform and its SHA-256 checksum from the corresponding [GitHub release](https://github.com/SlurmKit/slurm-panel/releases).

| Platform | Package | Runtime |
| --- | --- | --- |
| Windows x64 | `.exe` setup | WebView2. Setup downloads the Evergreen runtime if it is missing. For an offline machine, preinstall Microsoft's Evergreen Standalone Installer. |
| macOS Intel and Apple Silicon | `.zip` containing `Slurm Panel.app` | macOS 12 or later. Extract the archive before moving the app into Applications. The build is ad hoc signed and requires distribution signing and notarization for standard Gatekeeper installation. |
| Debian 13 and compatible Linux distributions, amd64 or arm64 | `.deb` | GTK 4 and WebKitGTK 6.0 from the system. Install using `sudo apt install ./slurm-panel-desktop-<version>-linux-<arch>.deb`. |

Launch **Slurm Panel**, enter the Slurm REST endpoint and JWT, then select **Connect to cluster**. See [Usage](usage.md) for connection settings and language preferences.

## Run and package from source

Install Go 1.26 or later and the system WebView for your platform. From the repository root:

```bash
go run -tags purego ./apps/desktop
```

To prefill an endpoint, append `--endpoint https://slurm.example.com`. For Linux distributions with GTK 3 and WebKitGTK 4.1, a source build can use `-tags purego,gtk3`.

The packaging script also requires `dpkg-deb` for Linux, NSIS for Windows, or the macOS command-line tools for macOS. Cross-packaging a macOS app from Linux uses `rcodesign` and Python 3 instead. Pass the target operating system and architecture, or omit both for the host defaults:

```bash
scripts/package-desktop.sh linux amd64
```

The script writes the package and its checksum to `dist/`. GitHub Actions builds packages for all supported release targets. The [browser deployment](deployment.md) uses a separate server binary and requires only a browser at the client.
