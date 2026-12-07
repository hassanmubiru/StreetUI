---
id: performance
subsystem: performance
imports: [streetui]
public-apis: [signal, derived, batch]
prerequisites: [05-reactivity.md]
example: performance.md
testing: [scripts/toolchain-perf.mjs, scripts/toolchain-browser-tests.mjs]
common-mistakes: [claiming unmeasured optimizations, comparing cold and warm runs as one sample]
related: [05-reactivity.md, 15-testing.md]
---

# 21. Performance

Measure the workload that matters before changing architecture. StreetUI updates bound DOM nodes through its signal and renderer lifecycle; application performance still depends on data volume, rendering work, network behavior, and browser conditions.

Use `node scripts/toolchain-perf.mjs --warmup <n> --samples <n>` to collect separate cold and warm phases. The harness writes results under `benchmarks/results/`. Preserve engine, version, mode, and environment details when comparing runs.

See the [Performance guide](../performance.md) and browser support notes. Do not claim tree shaking, scope hoisting, or other unmeasured production optimizations; production output is module-preserving ESM.
