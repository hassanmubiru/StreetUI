---
id: deployment
subsystem: deployment
imports: [streetui/server]
public-apis: [renderToString]
prerequisites: [13-ssr.md, 17-cli.md]
example: deployment.md
testing: [scripts/toolchain-external-install.mjs, scripts/toolchain-node-matrix.mjs]
common-mistakes: [serving an SSR bundle without required package files, exposing server-only credentials to client builds]
related: [06-data.md, 13-ssr.md, 20-troubleshooting.md]
---

# 18. Deployment

Build with `streetui build`; serve the production SSR output with `streetui start`. The CLI also offers `streetui preview` for static client output. Configure `HOST` and `PORT` as needed, and keep server-only secrets out of `STREETUI_PUBLIC_*` environment variables, which are inlined into client bundles.

Read [Deployment](../deployment.md), [Production server](../production-server.md), and the toolchain [deployment guide](../toolchain/m12-deployment.md) for hosting, Docker, health checks, and shutdown behavior.

Validate the actual output with a production build and external-install acceptance. Local-workspace success is not registry or CI evidence.
