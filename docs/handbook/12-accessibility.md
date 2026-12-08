---
id: accessibility
subsystem: accessibility
imports: [streetui]
public-apis: [a11yIds, createAnnouncer]
prerequisites: [04-components.md]
example: accessibility.md
testing: [scripts/toolchain-a11y-axe.mjs, scripts/visual-a11y-axe.mjs]
common-mistakes: [using color as the only status cue, skipping keyboard and screen-reader checks]
related: [08-forms.md, 11-styling.md, 15-testing.md]
---

# 12. Accessibility

Use semantic controls and labels, preserve keyboard operation, provide visible focus, and communicate validation and asynchronous status to assistive technology. StreetUI includes helpers such as `a11yIds` and `createAnnouncer`, but application accessibility still depends on meaningful content and interaction design.

Read the [Accessibility guide](../accessibility.md) for framework-specific patterns. Run `node scripts/visual-a11y-axe.mjs` for visual-layer checks. `node scripts/toolchain-a11y-axe.mjs` requires the optional axe Playwright dependency and real browser setup; it reports blocked coverage rather than treating missing dependencies as a pass.
