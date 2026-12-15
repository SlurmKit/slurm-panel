# Architecture

The application layout follows the separation used by [MetaCubeXD](https://github.com/MetaCubeX/metacubexd). Runnable hosts belong under `apps/` and the dashboard they share lives under `packages/ui/`.

## Shared dashboard

`packages/ui/` can be served as-is. The browser loads `index.html` and native JavaScript modules. `app.js` owns view state, navigation, and browser preferences. `components/` contains the schema-driven form editor. English is the source language in the UI, and `i18n/locales/zh-CN.js` supplies Simplified Chinese translations. Missing translations fall back to English. An existing `slurm-panel.language` preference takes precedence over the default.

`slurm/client.js` owns the HTTP transport for both deployment modes. When the host's `/settings` enables forwarding, the client obtains a connection ID from `/connections` and sends requests through `/api/`. Otherwise, it sends requests directly to the configured Slurm endpoint. `slurm/openapi.js` reads the advertised versioned API operations, and `slurm/resources.js` assigns operations to dashboard pages.

## HTTP server

`apps/server/panel.py` serves the shared dashboard and implements the connection and forwarding endpoints. `server.py` launches it from a checkout. The Docker image contains both the dashboard and the server and uses the same entry point.

## Future desktop host

A desktop application can live under `apps/desktop/` and load the same `packages/ui/` assets. The first packaging step is to choose a desktop runtime and decide how it should run the loopback HTTP service or provide an equivalent local transport. Window lifecycle, installers, and native credential storage belong in that host. The dashboard continues to connect to an existing Slurm deployment.
