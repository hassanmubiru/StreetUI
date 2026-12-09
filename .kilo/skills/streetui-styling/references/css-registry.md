# CSS Registry Reference

## Overview

StreetUI's CSS registry (`styleRegistry`) is a process-wide, deduplicated store of CSS rule sets. It is populated by `style()` calls during graph construction and serialized by `renderStyles()` for SSR. On the client, `installClientStyles()` installs one `<style data-streetui-css>` block at mount.

## styleRegistry — process-wide CSS store

```typescript
import { styleRegistry } from 'streetui';
// or from streetui/server:
import { styleRegistry } from 'streetui/server';
```

### Key operations

```typescript
// Serialize to CSS string (deterministic order)
const css = styleRegistry.serializeCSS();
// → 'button { color: #0070f3; } .card { padding: 1rem; } ...'

// Get registered identity keys
const keys = styleRegistry.identities();
// → ['btn-primary', 'card', 'heading-1', ...]

// Check if an identity exists
styleRegistry.has('btn-primary');  // → boolean

// Reset registry (clears all registrations)
styleRegistry.reset();
```

## Managed stylesheet lifecycle

### Mount (browser)

```typescript
import { installClientStyles } from 'streetui';

// Called by createRenderer() mount automatically
installClientStyles(document.head);
```

Inspects or creates `<style data-streetui-css>` and stamps it with all registered rules.

### SSR: renderStyles()

```typescript
import { renderStyles } from 'streetui/server';

// In server HTML generation:
const styles = renderStyles();
// → '<style data-streetui-css data-streetui-css-keys="id1 id2">...</style>'
// Returns '' when registry is empty (byte-stable: empty = no SSR diff)
```

### Hydration: adoptServerStyles()

```typescript
import { adoptServerStyles } from 'streetui';

// Call BEFORE hydrate() — reads server-emitted identity keys
const container = document.getElementById('app')!;
adoptServerStyles(container);
// Reads data-streetui-css-keys from <style data-streetui-css ...>,
// seeds styleRegistry with those identity keys so client style()
// calls register nothing for already-shipped identities.
```

### restoreReferencedTokenDeclarations()

Called internally by `renderStyles()`. Ensures that CSS custom properties referenced by rules are still emitted even if the token was declared before the rule. Called automatically before serialization.

## Deduplication

CSS rules are keyed by **content identity** — the same `style({ color: 'red' })` called from multiple places registers only one rule. Identity is based on the CSS declaration string.

```typescript
// These both produce the same CSS — only ONE rule is registered
page.button('OK', { style: style({ color: 'red' }) });
page.button('Cancel', { style: style({ color: 'red' }) });
// Result: one '.su-red' rule, shared by both buttons
```

The deduplication is based on content identity, not node identity — a style declaration used on multiple nodes produces one shared rule.

## Band ordering (deterministic output)

When `renderStyles()` serializes, rules are emitted in deterministic band order:

1. Tokens (CSS custom property declarations)
2. Base rules (no responsive conditions)
3. Responsive rules (`[tokens.bands.md]`, etc.)
4. State rules (`:hover`, `:focus`, etc.)
5. Variant rules

## SSR byte-stability guarantee

If the registry is empty (no `style()` calls were made during graph construction), `renderStyles()` returns `''`. This means existing SSR output is byte-identical before and after a deploy that adds no new styles — the empty string diff is zero bytes.

## Leak-free

Styles are not attached to individual nodes — they are registered in the process-wide registry. When a node is removed from the graph, its rules stay in the registry (they may still be used by other nodes). When `styleRegistry.reset()` is called (e.g., between SSR requests), all registrations are cleared and a fresh stylesheet is emitted.