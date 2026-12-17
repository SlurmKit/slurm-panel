# Deployment

[简体中文](zh-CN/deployment.md)

Before deploying the panel, [enable the Slurm REST API](slurm-rest-api.md) and [verify access](slurm-rest-api.md#verify-the-api) from the network where the panel will run.

## Cloudflare Workers

[Deploy from GitHub or Wrangler](cloudflare-workers.md) to serve the web UI from Cloudflare. The browser needs HTTPS access to the Slurm API and permission to make cross-origin requests. If only the server can reach Slurm, run the Go server or Docker container in that network.

## Go HTTP server

Run `go run ./apps/server` from the repository root. The server listens on `127.0.0.1:8765` by default. Use `--bind` and `--port` to change the listener, and `--endpoint` to prefill the Slurm REST endpoint. Run `go run ./apps/server --help` for the full list of options.

The server uses a connection ID per browser tab and supports upstream URLs with a gateway path prefix. It stores connection IDs and upstream addresses in memory. Requests carry the JWT when forwarding to Slurm.

Serve the panel over HTTPS for remote access. Use HTTPS or a protected local tunnel for the upstream connection. Configure reverse proxies to preserve the browser's `Host` header, including any non-default port. Use `--public-origin` to pin the panel URL. When setting it, provide at least one permitted cluster via `--allow-endpoint`, or use `--endpoint` to prefill and allow a single cluster. Repeat `--allow-endpoint` for multiple clusters.

## Docker Compose

The repository's [Compose file](../compose.yaml) uses the published image and exposes it on [http://127.0.0.1:8765](http://127.0.0.1:8765).

```bash
docker compose up -d
```

Set `PANEL_BIND_IP` to a specific interface address or to `0.0.0.0` to publish on all IPv4 interfaces. Run `docker compose down` to stop and remove the container. To test the current checkout, build the image and select it in Compose:

```bash
docker build -t slurm-panel:local .
PANEL_IMAGE=slurm-panel:local docker compose up -d
```

## Portainer

Create a stack under **Stacks**, or update an existing stack in the **Editor**. This example uses the [v0.4.0](https://github.com/SlurmKit/slurm-panel/releases/tag/v0.4.0) Linux/amd64 image and publishes port 8765 on the host.

```yaml
services:
  slurm-panel:
    image: ghcr.io/slurmkit/slurm-panel:0.4.0
    platform: linux/amd64
    ports:
      - "8765:8765"
    restart: always
```

Open the panel at the server's IP address or domain name and enter a Slurm endpoint reachable from the container. If your v0.1.3 stack used `--public-origin` to enable remote access, that workaround is optional after upgrading. Keep the option when you want to pin the panel URL.

For the existing Harbor mirror, replace `ghcr.io/` with `harbor.visodom.com/ghcr/` and keep the same tag. To pin the image by digest, use the full image reference from the release notes.

## Offline installation

Download the image archive and matching `.sha256` file from the same [GitHub release](https://github.com/SlurmKit/slurm-panel/releases). Place both in one directory. The following commands use v0.4.0.

```bash
sha256sum -c slurm-panel-v0.4.0-linux-amd64.tar.gz.sha256
docker load -i slurm-panel-v0.4.0-linux-amd64.tar.gz
docker run --rm -p 127.0.0.1:8765:8765 ghcr.io/slurmkit/slurm-panel:0.4.0
```

## Static hosting and embedding

Serve `packages/ui/` as the site root for standalone static hosting. In this mode the browser connects directly to Slurm, so the endpoint must allow cross-origin requests from the panel. Your static host controls permitted iframe parents through its `frame-ancestors` policy.

An iframe can prefill the endpoint and landing page. Users enter their JWT in the panel.

```html
<iframe
  title="Slurm account management"
  src="https://panel.example.com/?endpoint=https%3A%2F%2Fslurm.example.com&amp;version=auto&amp;page=accounts&amp;embed=1"
  width="100%"
  height="800"
></iframe>
```

The HTTP server permits same-origin embedding by default. To authorize additional parents, pass a `--frame-origin` for each one. The parent's CSP also needs to permit the panel.

```bash
go run ./apps/server --endpoint https://slurm.example.com \
  --public-origin https://panel.example.com \
  --frame-origin https://portal.example.com
```

Proxy `panel.example.com` to local port 8765. See the [link parameters](usage.md#link-parameters) for additional options.
