# M15.14 — StreetUI 3.3.1 candidate verification and publication readiness

## Goal and hard boundaries

Produce an evidence-backed `3.3.1` release candidate for **19 public npm packages** (18 coordinated framework packages plus `create-streetui`) and **20 versioned release manifests when the private root workspace manifest is included**. `@streetui/playground` remains private and unpublished; unrelated workspace packages such as `packages/benchmarks` are not in the release set.

- Repair the broken M15.13 verification gates first, then verify; do not weaken invariants or substitute a different engine, Node version, artifact, or evidence target.
- Do not modify published `3.3.0` packages or dist-tags.
- No Git commit, push, branch operation, PR, merge, rebase, stash, reset, history rewrite, npm publish, or dist-tag change without separate explicit authorization.
- Keep `local-workspace`, `local-packed`, `npm-registry`, and `github-actions` evidence separate. Never infer a PASS from an unexecuted or BLOCKED check.
- Use an implementation-capable agent for the steps below. This planning document does not authorize publication or GitHub integration.

## Audited starting point (not final verification evidence)

- Worktree branch: `release-v3.3.0`; HEAD: `f37231fd2b9c93724afd8f4bfcd72bdae86549fe`; remote `main`: `95b2b94e6c267d0b789a0b4377b0fa89a44e33c0`. The worktree is dirty with M15.13 edits and pre-existing report/artifact changes.
- Root plus all 19 public package manifests and the three source constants currently say `3.3.1`; `packages/streetui/src/streetui.public.test.ts:52` still hardcodes `3.2.2`.
- Generated `packages/streetui/dist/index.{js,cjs}`, `packages/cli/dist/index.{js,cjs}`, and CLI bins still embed `3.2.2`. Therefore the candidate is not currently releasable.
- `scripts/consumer-smoke.mjs` has an invalid `/rr**` token, duplicate `parseArgs` declarations, broken positional-directory resolution, and npm-install/manifest handling defects.
- `scripts/reconcile-registry.mjs` imports unavailable `webfetch`, reads packument fields incorrectly, does not map scoped baseline tarballs correctly, and compares incomplete content/integrity data.
- Registry `--version` overrides are only partially used: smoke still compares against `WORKSPACE_VERSION`; e2e still builds its CLI spec from it.
- Existing `dist-tarballs/tarballs.json` describes `3.3.0`; the preserved 19-artifact baseline is `/tmp/kilo/m15-13-baseline-3.3.0`.
- Registry spot checks during planning found `streetui`, `@streetui/cli`, and `create-streetui` latest at `3.3.0`; `streetui/3.3.1` returned 404. This is not a 19-package reconciliation.
- Latest GitHub CI/browser runs on `95b2b94e` failed with empty step arrays. Do not relabel these as product test failures or local successes.

## Execution plan

### 1. Preserve the existing work and isolate the candidate

1. Record HEAD, branch, porcelain status, remote `main`, and a binary patch of tracked edits. Preserve the untracked M15.13 scripts/reports and the current `dist-tarballs/` in a checksummed backup under `/tmp/kilo/m15-14/`.
2. Keep `/tmp/kilo/m15-13-baseline-3.3.0` unchanged. Do not cherry-pick `f37231fd`: it includes generated files unrelated to the minimal source correction.
3. Use `/tmp/kilo/m15-14-candidate-3.3.1/` for the exact 19 candidate tarballs and release metadata. Use `benchmarks/results/toolchain/m15-14/` for copied run evidence; neither generated location belongs in a source-only integration.
4. Preserve unrelated dirty files, especially the existing `docs/toolchain/m15-12-report.md` edit and `scripts/_probe-*.mjs`; do not stage or delete them implicitly.

### 2. Repair release-critical verification tooling, with regression coverage

Make only focused changes in the existing scripts/libraries and tests.

**Consumer smoke (`scripts/consumer-smoke.mjs`)**

- Restore valid syntax and one strict argument parser. Support the legacy positional tarball directory plus `--target packed|npm`, `--version`, and `--output`; reject unknown/missing arguments.
- Write the consumer manifest once before installation. Packed mode installs all 19 absolute tarball paths together; npm mode installs all 19 `name@version` specs together so installs cannot prune one another.
- Assert exactly 19 installed public manifests at the expected version, absence of the Playground, no `workspace:`/`link:`/`portal:` specs, and no symlinked StreetUI package directories.
- Verify the actual `@streetui/cli/dist/bin.js --version` output equals `3.3.1` for the candidate. Continue invoking that bin directly because of the `streetui` bin-name collision.
- Exercise ESM and CJS entry points, including `streetui/server`, `streetui/testing`, `streetui/diagnostics`, and `@streetui/compiler/diagnostics`; compile every declared subpath under strict NodeNext with `skipLibCheck:false`. Use the consumer's installed TypeScript, recording the copied `@types/node` test prerequisite.
- In packed scaffold tests, depend on the absolute `.tgz` files, not `file:` directories or workspace links. In npm mode retain real registry specs.
- Emit phase-level JSON on failure as well as success, preserve failing consumer directories for diagnosis, and clean up only after a passing run.

**Registry reconciliation (`scripts/reconcile-registry.mjs` and focused helpers/tests)**

- Use Node built-ins (`fetch`/`https`, `crypto`, `child_process`, `fs`) rather than tool-only or undeclared imports.
- Query each package packument with scoped names encoded, select `versions[<requested-version>]`, download its exact tarball, and verify `dist.integrity` using the full `sha512-<base64>` representation.
- Locate candidate artifacts through `tarballs.json`, not substring filename matching. Create extraction directories explicitly and reject unsafe archive paths.
- Compare extracted file sets, per-file hashes, manifest exports, declaration targets, bins, and required files. Emit exactly one machine-readable result per all 19 packages with a primary status from `MATCH`, `VERSION_MISMATCH`, `PACKAGE_CONTENT_MISMATCH`, `MISSING_EXPORT`, `MISSING_DECLARATION`, `MISSING_FILE`, `INTEGRITY_MISMATCH`, or `REGISTRY_UNAVAILABLE`, plus detailed problems.
- Treat tarball integrity verification and extracted-content equivalence separately; MATCH must not depend on reproducible gzip bytes.
- Add unit tests for scoped artifact lookup, packument version selection, integrity formatting, missing files/exports/declarations, content mismatches, network failure, and the two-pass comparison behavior.

**Other release gates**

- Apply `EXPECTED_VERSION` consistently in `toolchain-registry-{smoke,e2e,compat}.mjs`; keep `workspaceVersion` and `targetVersion` distinct in reports. Local-tarball paths continue to use the workspace version.
- Derive `VERSION` in `packages/streetui/src/streetui.public.test.ts` from its own manifest. In the CLI public API test, fix repository-root resolution and compare `CLI_VERSION` to the CLI manifest and `FRAMEWORK_VERSION` to the framework manifest independently.
- Add `--tarballs <dir>` to `toolchain-node-matrix.mjs` so the matrix exercises the exact verified candidate artifacts, and assert child-process exit/port cleanup rather than merely sending SIGTERM.
- Add optional `--tarballs <dir>` to `publish-packages.mjs` (default remains `dist-tarballs`) so dry-run/publication can use the exact isolated candidate without overwriting baseline evidence. Fail closed on publish errors; do not treat arbitrary E403 responses as proof of an already-published correct artifact.
- Run `node --check` on every edited script and the shared-lib tests before using any gate as evidence.

### 3. Establish the real version baseline and prove negative controls

1. Produce a table derived from `PUBLIC_DIRS`, each public `package.json`, and root `package.json`: 19 public packages, 20 manifests total, all `3.3.1`; separately show Playground `private:true` and excluded.
2. Verify source `VERSION`, `CLI_VERSION`, and `FRAMEWORK_VERSION` are literal `3.3.1` values and generated artifacts are read from actual ESM/CJS/bin outputs, not inferred from source.
3. Retain the eight existing top-level release-version regression cases and seven public-package cases, adding assertions/subtests needed to prove detection of every requested field independently: root, coordinated package, initializer, framework source, both CLI constants, streetui ESM/CJS/bin, CLI ESM/CJS CLI_VERSION/FRAMEWORK_VERSION/bin, missing dist, duplicate/computed constants. Run:
   ```bash
   node --test scripts/lib/release-versions.test.mjs scripts/lib/public-packages.test.mjs
   node --test scripts/lib/*.test.mjs
   ```
4. Before rebuilding, run `release-check` with its manifest directed to `/tmp/kilo/m15-14/` and preserve the expected stale-dist rejection as a negative control. It is not the final candidate result.
5. In a disposable filesystem copy, make `src/` newer than `dist/` and prove packing rejects it before deleting the output. Never use `--allow-stale` for candidate verification.

### 4. Force a complete release build and verify the exact artifacts

Run in this order, keeping pre-pack and post-pack manifests distinct:

```bash
node scripts/release-build.mjs --force
node scripts/release-check.mjs --release-version 3.3.1 --channel stable --manifest /tmp/kilo/m15-14/prepack-release-manifest.json
node scripts/apply-publish-metadata.mjs --check
node scripts/pack-tarballs.mjs /tmp/kilo/m15-14-candidate-3.3.1
node scripts/release-check.mjs --release-version 3.3.1 --channel stable --manifest /tmp/kilo/m15-14-candidate-3.3.1/release-manifest.json
node scripts/api-inventory.mjs --out /tmp/kilo/m15-14-candidate-3.3.1/api-inventory.json
node scripts/verify-tarballs.mjs /tmp/kilo/m15-14-candidate-3.3.1
node packages/streetui/dist/bin.js --version
node packages/cli/dist/bin.js --version
```

- Require fresh declarations and ESM/CJS output for every applicable package, exact `3.3.1` bin output, all declared exports/files/bins, 19 tarballs, a 19-entry index, and a consistent post-pack release manifest.
- Record SHA-256 for every candidate tarball and the manifest/index. All downstream packed tests must use this directory and these hashes.
- If any artifact remains `3.2.2`/`3.3.0`, stop as FAILED; do not patch tarball contents manually.

### 5. Run the strict external packed consumer

```bash
node scripts/consumer-smoke.mjs --target packed --version 3.3.1 /tmp/kilo/m15-14-candidate-3.3.1 --output benchmarks/results/toolchain/m15-14/consumer-packed.json
```

Require ESM, CJS, behavioral SSR/diagnostics checks, CLI create/build/dev SSR, exact displayed CLI version, all 19 installed versions, all documented subpaths, strict declarations, and no workspace/directory aliases. A registry consumer run against `3.3.0`, if performed, is baseline `npm-registry` evidence and must not be presented as candidate evidence.

### 6. Run the exact-candidate Node matrix

```bash
node scripts/toolchain-node-matrix.mjs --target packed --tarballs /tmp/kilo/m15-14-candidate-3.3.1 --version 3.3.1 --versions 18,20,22,24
```

- Use isolated npm/npx caches under `/tmp/kilo/m15-14/` for any Node runtime downloads. Record requested major, actual full Node version, artifact version/hash set, and `evidenceTarget:local-packed`.
- For each of 18/20/22/24 require install, CLI version, scaffold, dev SSR, SSR regeneration after edit, production build, doctor, production start, and verified process/port cleanup.
- An unavailable runtime is BLOCKED for that major; never substitute the host Node or another major.

### 7. Run regression preservation and independent browser evidence

Run workspace gates with repository-local binaries or `corepack pnpm@9.15.4`:

```bash
./node_modules/.bin/turbo run typecheck
./node_modules/.bin/turbo run build
./node_modules/.bin/turbo run test
./node_modules/.bin/eslint packages apps examples
node scripts/ci-workflow-audit.mjs
node scripts/dependency-audit.mjs
node scripts/toolchain-template-audit.mjs
./node_modules/.bin/vitest run src/security.test.ts  # from packages/cli
node scripts/toolchain-agent-workflow.mjs
node scripts/toolchain-agent-e2e.mjs
```

For **each engine separately** (`chromium`, `firefox`, `webkit`), run the following with that single engine; do not substitute Chromium results:

```bash
node scripts/toolchain-browser-tests.mjs --engine <engine> --mode both
node scripts/toolchain-hmr.mjs --engine <engine>
node scripts/toolchain-ssr-hydration.mjs --engines <engine>
node scripts/toolchain-a11y-axe.mjs --engines <engine>
node scripts/toolchain-agent-visual-e2e.mjs --engines <engine>
node scripts/toolchain-external-developer-e2e.mjs --engines <engine> --version 3.3.1 --tarballs /tmp/kilo/m15-14-candidate-3.3.1
node scripts/visual-a11y-axe.mjs --engine <engine> --mode dev --out=<unique-evidence-path>
node scripts/visual-a11y-axe.mjs --engine <engine> --mode prod --out=<unique-evidence-path>
```

- Copy fixed-name JSON output to a unique M15.14 evidence path after each engine before another run overwrites it.
- Require `requestedEngine`, `actualEngine`, `browserVersion`, `requestedMode`, and `actualMode`, including blocked/failed records. Browser matrix, HMR, SSR, accessibility, and agent results are `local-workspace`; external developer results are `local-packed`.
- Missing Playwright, a browser, host libraries, axe-core, or network access is BLOCKED with the real diagnostic. Do not install globally or fabricate coverage. Any requested engine/mode with no record fails the applicable gate.

### 8. Perform the approved two-pass registry reconciliation

1. **Published-baseline integrity/content pass:** compare registry `3.3.0` to `/tmp/kilo/m15-13-baseline-3.3.0`, producing one result per all 19 packages and verifying every downloaded tarball against registry integrity.
2. **Release-delta pass:** compare the same registry `3.3.0` artifacts to `/tmp/kilo/m15-14-candidate-3.3.1`. Expect version changes for all 19; never label cross-version results MATCH. Enumerate every file/content change and require no lost export, declaration, bin, or required file. Distinguish intended version/generated-doc changes from unexpected content drift.
3. Save separate JSON reports under the M15.14 evidence directory. If network access fails, emit all obtainable per-package `REGISTRY_UNAVAILABLE` results and classify reconciliation BLOCKED; do not extrapolate from the three planning spot checks.
4. If the modified registry smoke/e2e/compat harnesses are run with `--version 3.3.0`, label them published-baseline `npm-registry` preservation evidence, not `3.3.1` candidate evidence.

### 9. Correct documentation and reports from final evidence

- `README.md`, `packages/streetui/README.md`, `docs/README.md`, `AGENTS.md`, and `examples/streetui-dashboard/README.md`: published npm is `3.3.0`; diagnostics and the M13–M15 dashboard helpers are available in that release; `3.3.1` remains an unpublished corrective candidate.
- `CHANGELOG.md`: retain `3.3.1 — Unreleased` until an authorized publish completes. Keep historical `3.2.2` entries as history and intentional defect fixtures as fixtures, not current-version claims.
- `packages/cli/README.md`: review/update version and lifecycle statements only where needed; do not imply `3.3.1` is on npm.
- `docs/publishing.md`: remove the obsolete esbuild/native-CLI exclusion, describe all 19 packages and the actual packed/npm consumer modes, no-alias rules, and approval gates.
- `docs/release-process.md`: document the forced build, isolated candidate path, post-pack manifest, exact-artifact Node/consumer checks, two-pass reconciliation, and current rather than historical gate status.
- `docs/toolchain/m15-13-report.md`: correct “19 manifests” to “19 public package manifests plus root = 20”; remove/downgrade unsupported VERIFIED claims for broken gates and stale generated artifacts; note the remaining intentional `3.2.2` regression fixtures; link M15.14 evidence.
- Create `docs/toolchain/m15-14-report.md` only from actual run output. Do not rewrite the separate M15.12 historical report except for an explicitly reviewed, relevant correction.

### 10. Final report and approval gates

The M15.14 report must contain these 15 sections, each classified **VERIFIED**, **PARTIAL**, **BLOCKED**, or **FAILED**:

1. Version consistency.
2. Individual results for all 19 public packages.
3. Root workspace version (20th manifest).
4. Source constant verification.
5. Generated ESM/CJS/bin verification.
6. Release build.
7. Tarball/index/release-manifest verification and hashes.
8. ESM/CJS consumer results.
9. Strict TypeScript consumer.
10. Node 18/20/22/24 results with actual versions.
11. Regression and per-engine browser suite.
12. Two-pass registry reconciliation.
13. Documentation status.
14. GitHub/CI status and source/remote SHAs.
15. Publication approval status.

Use FAILED for any assertion/mismatch, BLOCKED for unavailable prerequisites or approval, and PARTIAL for incomplete mixed coverage; overall VERIFIED requires every release-critical local gate to pass. Include commands, exit codes, raw artifact paths, evidence targets, browser actuals, and remaining blockers.

- If any required local gate is FAILED or BLOCKED, do not propose publication; report the blockers and stop.
- Only when all required local gates pass, run the non-publishing dry-run against the exact candidate (`publish-packages.mjs --dry-run --tag latest --tarballs /tmp/kilo/m15-14-candidate-3.3.1`), include its result, and **stop for explicit publication approval**.
- GitHub integration remains a separate approval. If later authorized, prepare a minimal source-only allowlist from `origin/main` (currently `95b2b94e`), including the 20 manifests, source constants, tests, release scripts, and docs, while excluding `dist/`, `dist-tarballs/`, `.turbo/`, `node_modules/`, `benchmarks/results/`, `.kilo/`, probes, and unrelated dirty edits. Review the M15.12 report edit separately rather than staging it automatically.
- Only after separate publication approval, publish the exact hash-verified candidate, then verify all 19 registry artifacts/dist-tags, run npm-target consumer and Node checks, and produce fresh post-publish reconciliation. Published `3.3.0` must remain untouched as an immutable historical version.
