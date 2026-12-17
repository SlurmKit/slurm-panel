# Deploy to Cloudflare Workers

[简体中文](zh-CN/cloudflare-workers.md) · [Other deployment options](deployment.md)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/SlurmKit/slurm-panel)

Cloudflare serves the dashboard as [static assets](https://developers.cloudflare.com/workers/static-assets/). Each browser sends requests and its personal JWT directly to the Slurm API. The Worker has no Go forwarding server, cluster credentials or connection registry.

Before deploying, confirm that users can reach the Slurm API over HTTPS and that you can configure CORS on the API gateway. For an internal endpoint, users still need access through the cluster network or a VPN. If only a server can reach the cluster, run [Docker or the Go server](deployment.md) there instead.

## Deploy from GitHub

Choose one of the following paths.

- **Create your own copy.** Select **Deploy to Cloudflare** above and authorize the Git provider. Review the destination repository, Worker name and Cloudflare account, then deploy. The [button creates a copy](https://developers.cloudflare.com/workers/platform/deploy-buttons/) in your Git account. Pull upstream updates into that copy when you want to upgrade.
- **Connect an existing repository.** In **Workers & Pages**, select **Create application**, choose **GitHub**, and select your repository. Grant the Cloudflare GitHub App access to that repository if it is missing from the list. Use the settings below.

| Workers Builds setting | Value |
| --- | --- |
| Worker name | `slurm-panel`, matching `name` in [wrangler.jsonc](../wrangler.jsonc) |
| Production branch | `main` |
| Root directory | Repository root |
| Build command | Leave empty. Wrangler builds the site during deployment. |
| Deploy command | `npx wrangler deploy` |

Select **Save and Deploy** and copy the resulting HTTPS origin, such as `https://slurm-panel.example.workers.dev`. With [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/), pushes to the connected production branch deploy automatically. Restrict who can push to that branch because the deployed code handles users' Slurm tokens.

## Deploy with Wrangler

From the repository root with Node.js 24 and npm installed, run the following commands. The first starts a local preview. Stop it with Ctrl+C before continuing.

```sh
npx wrangler dev --local
npx wrangler deploy --dry-run
npx wrangler login
npx wrangler deploy
```

Check the account and Worker name before deploying. If that name is already in use by another application, change `name` in `wrangler.jsonc`. For a manual deployment, repeat the deploy command after updating your checkout.

[The build script](../scripts/build-workers.mjs) recreates `dist/workers/` with the UI files, [response headers](../deploy/cloudflare/_headers) and a static `/settings` response. The response reads its version from `VERSION` and sets `forwarding` to `false`. Wrangler uses `npx` to run a pinned version of [esbuild](https://esbuild.github.io/) and bundle the dashboard into a single entry script. The first build needs npm registry access. No Go installation, Worker secrets or Slurm tokens are required.

## Live demo

The [live demo](https://slurm-panel-demo.vktest.workers.dev/demo) runs on a separate Worker. It creates an isolated two-hour administrator session and redirects the browser to the hosted panel's [prefilled connection form](usage.md#prefill-a-connection). The token travels in the URL fragment, which the panel clears before showing the form. Select **Connect to cluster** to continue.

Deploying the panel does not deploy the demo service. Opening `/` never requests a demo session. For older bookmarks, [static redirects](../deploy/cloudflare/_redirects) forward `/demo`, `/demo/` and `/demo.html` to the public demo. Remove those rules from the file before deploying if you want to disable these links on your own site.

## Connect the API gateway

Use the panel's exact origin, including the scheme and any non-default port. Omit paths and hash fragments. For example, the following request tests an authenticated browser read without sending a JWT. Replace both example hostnames and include any gateway path prefix.

```sh
curl -i -X OPTIONS 'https://slurm.example.com/openapi/v3' \
  -H 'Origin: https://slurm-panel.example.workers.dev' \
  -H 'Access-Control-Request-Method: GET' \
  -H 'Access-Control-Request-Headers: x-slurm-user-token'
```

The gateway should validate the origin and answer an allowed preflight before Slurm authentication with a successful status such as `204`. A read-only gateway can return these [CORS headers](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS).

```http
Access-Control-Allow-Origin: https://slurm-panel.example.workers.dev
Access-Control-Allow-Methods: GET
Access-Control-Allow-Headers: X-SLURM-USER-TOKEN, Content-Type
Vary: Origin
```

Allow additional methods such as `POST` and `DELETE` only for operations your gateway permits. Include the allowed origin on actual responses, including errors. Keep authentication and per-operation authorization on the API. CORS alone does not enforce read-only access.

## Verify the deployment

1. Open `/settings` on the deployed origin. Check the version and `"forwarding":false`. Open `/#/settings` for the settings page.
2. Open **Connections** and enter the API URL and your personal JWT. Keep tokens out of the repository, Worker configuration and query strings. If a trusted portal opens the panel for you, see [prefill a connection](usage.md#prefill-a-connection).
3. Open **Home** and **Job queue**. In the browser's Network panel, check that Slurm requests go to the API host and return cluster data.

A [workers.dev address](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) is public by default. For a restricted panel, configure Cloudflare Access for the site and check all enabled deployment URLs. Protect the Slurm API separately.

## Troubleshoot a connection

| Symptom | What to check |
| --- | --- |
| The browser reports a network permission error and the gateway receives nothing | Chrome may ask before a public site can reach the [local network or a service on your computer](https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access). For a trusted panel, open its [site settings](https://support.google.com/chrome/answer/114662?hl=en), allow access to the required network and reload. |
| `OPTIONS` returns `401` or `403` | Check the exact origin, allowed methods and request headers. Handle approved preflight requests before JWT validation. |
| One anonymous `GET /openapi/v3` returns `401` but the panel connects | This is expected. During sign-in the panel also checks whether the endpoint requires authentication. |
| A request **with** `X-SLURM-USER-TOKEN` returns `401` | Check token expiry, cluster selection and header forwarding. Avoid copying the token into a support request. |
