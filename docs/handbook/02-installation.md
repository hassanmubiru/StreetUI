---
id: installation
subsystem: setup
imports: [streetui]
public-apis: [VERSION]
prerequisites: [Node.js 18 or newer]
example: ../../examples/basic-app/
testing: [scripts/toolchain-external-install.mjs]
common-mistakes: [installing internal @streetui packages, starting a project without running its package manager]
related: [03-core-concepts.md, 17-cli.md]
---

# 2. Installation

Use the supported CLI to create an application, then install its declared dependencies and start the dev server:

```sh
npm create streetui@latest my-app
cd my-app
npm install
npm run dev
```

For an existing Node.js project, install the public framework package:

```sh
npm install streetui
```

Application code imports from `streetui`, not internal `@streetui/*` packages. Use `streetui/server` for server-only helpers and `streetui/testing` for test utilities. The project CLI is distributed separately as `@streetui/cli` and is installed by generated projects.

See the [CLI guide](17-cli.md) for available commands and [Troubleshooting](20-troubleshooting.md) for environment checks.
