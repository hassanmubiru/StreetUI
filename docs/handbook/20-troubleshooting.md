---
id: troubleshooting
subsystem: support
imports: [streetui]
public-apis: [VERSION]
prerequisites: [02-installation.md]
example: toolchain/m12-compatibility.md
testing: [node_modules/@streetui/cli/dist/bin.js doctor]
common-mistakes: [reporting BLOCKED as passed, debugging with a different Node version than production]
related: [17-cli.md, 18-deployment.md]
---

# 20. Troubleshooting

Start with `streetui doctor` and confirm the project dependencies are installed. Check the installed Node.js version against the package engine requirement (Node.js 18 or newer), then reproduce with the project’s own scripts.

## Build or resolution failures

- Confirm the package manager completed successfully and the lockfile is unchanged.
- Use public `streetui` imports in application code; do not import internal `@streetui/*` packages.
- Check the CLI output for the source path and module-resolution diagnostic.

## SSR or hydration mismatch

- Use the same initial locale and serialized app state on server and client.
- Do not serialize secrets into the page.
- Let hydration adopt framework-managed style output instead of injecting a duplicate block.

## Browser harness reports blocked

A missing browser binary or optional dependency means coverage is blocked, not passed. See [compatibility](../toolchain/m12-compatibility.md), [onboarding audit](../toolchain/m12-onboarding-audit.md), and the root `AGENTS.md` harness semantics.
