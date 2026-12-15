# Architecture

The application layout follows the separation used by [MetaCubeXD](https://github.com/MetaCubeX/metacubexd). Runnable hosts belong under `apps/` and the dashboard they share lives under `packages/ui/`.

## Shared dashboard

`packages/ui/` can be served as-is. The browser loads `index.html` and native JavaScript modules. `app.js` owns view state, navigation, and browser preferences. `components/` contains the schema-driven form editor. English is the source language in the UI, and `i18n/locales/zh-CN.js` supplies Simplified Chinese translations. Missing translations fall back to English. An existing `slurm-panel.language` preference takes precedence over the default.

`slurm/client.js` owns the HTTP transport for both deployment modes. When the host's `/settings` enables forwarding, the client obtains a connection ID from `/connections` and sends requests through `/api/`. Otherwise, it sends requests directly to the configured Slurm endpoint. `slurm/openapi.js` reads the advertised versioned API operations, and `slurm/resources.js` assigns operations to dashboard pages.

## Go backend

`internal/panel/` implements the shared HTTP handler. It embeds the dashboard, provides `/settings` and `/connections`, and forwards approved `/api/` requests to Slurm. Each instance owns its connection cache. The handler forwards the JWT with each upstream request and keeps only the connection ID and endpoint in the cache.

`apps/server/` exposes this handler over HTTP for browsers and containers. Use `go run ./apps/server` from a source checkout. The container builds a standalone binary with the dashboard embedded.

## Wails desktop host

`apps/desktop/` opens a Wails window and registers the same Go handler with Wails' asset server. The window uses the embedded dashboard and sends its Slurm requests to the in-process handler. The desktop host does not open a TCP listener. Windows uses WebView2, macOS uses WKWebView, and the standard Linux build uses GTK 4 and WebKitGTK 6.0.

The packaging script builds Windows installers, macOS application archives, and Linux Debian packages. The CI workflow verifies the backend and builds the packages for supported platforms before publishing tagged releases.
