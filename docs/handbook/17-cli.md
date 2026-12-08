---
id: cli
subsystem: command-line
imports: [streetui]
public-apis: [defineConfig]
prerequisites: [02-installation.md]
example: ../../packages/cli/README.md
testing: [scripts/toolchain-agent-workflow.mjs, scripts/toolchain-external-install.mjs]
common-mistakes: [invoking an ambiguous streetui binary in the monorepo, assuming a CLI command not listed in help]
related: [18-deployment.md, 20-troubleshooting.md]
---

# 17. CLI

The StreetUI CLI supports `create`, `dev`, `build`, `start`, `preview`, `doctor`, and `playground`. Create projects with `npm create streetui@latest my-app`; generated projects expose scripts for development and production tasks.

Run `streetui --help` for installed command syntax. `streetui dev` starts the independent dev server; `streetui build` creates client and server output; `streetui start` serves the production SSR build; `streetui preview` serves client output; `streetui doctor` checks the project and environment.

In this monorepo, use `node_modules/@streetui/cli/dist/bin.js` when a test specifically targets the CLI, because another package also provides a `streetui` binary. See the [CLI package README](../../packages/cli/README.md).
