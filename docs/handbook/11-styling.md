---
id: styling
subsystem: styling
imports: [streetui]
public-apis: [style, cx, styleVariants, createThemeTokens, tokens, installClientStyles, synchronizeClientStyles]
prerequisites: [03-core-concepts.md]
example: architecture/styling-system.md
testing: [scripts/toolchain-managed-styles.mjs]
common-mistakes: [adding an app-specific style injector, assuming the old styling design document describes current APIs]
related: [12-accessibility.md, 13-ssr.md]
---

# 11. Styling

StreetUI exposes typed styling helpers and design tokens through the public `streetui` package. Renderer-managed styles are enabled by default: mounting installs one `style[data-streetui-css]` block, and hydration adopts the server-emitted block rather than duplicating it.

Use `renderStyles()` from `streetui/server` to emit styles during SSR. On the client, use framework style installation and synchronization helpers rather than writing a separate app-level injector. `managedStyles: false` is a compatibility escape hatch, not the normal setup.

The long [styling-system architecture document](../architecture/styling-system.md) began as a design record and contains historical status and baseline claims. For current behavior, prefer the implementation and M18 register at `../roadmap/m18-ui-foundation-integrity.md`. Browser verification is `scripts/toolchain-managed-styles.mjs --engines chromium,firefox,webkit --mode both`.
