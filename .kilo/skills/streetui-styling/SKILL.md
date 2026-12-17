---
name: streetui-styling
description: Teach agents to style StreetUI applications using the style() API, theme tokens (createThemeTokens), the CSS registry, styling bands, responsive styling, and renderer-managed stylesheets. Triggers when user asks about styling, CSS, theme tokens, or design system setup.
---

# StreetUI — Styling

## When This Skill Applies

- User asks about styling StreetUI applications
- User asks about theme tokens, design tokens, or CSS
- User asks about responsive design, breakpoints, or styling variants
- User asks about managed stylesheets or SSR CSS emission

## Key Concepts

StreetUI uses a **programmatic CSS API** — not CSS files or utility classes. The `style()` function declares reactive CSS on any DSL node. Theme tokens are created with `createThemeTokens()` and registered in a process-wide `StyleRegistry`. Styles are renderer-managed: a single `<style data-streetui-css>` block is installed on mount; SSR emits it via `renderStyles()`.

```typescript
import { style, createThemeTokens, tokens, cx, styleVariants } from 'streetui';
```

## Ground Rules

- Styles are declared via the `style()` function on DSL builders — **not** CSS class strings.
- Token values (colors, spacing, etc.) go in `createThemeTokens()` — not hardcoded strings in `style()` calls.
- Managed stylesheets are process-wide and deduplicated — a style declaration is registered once per identity.
- **Never** use external CSS files or inline `<style>` tags — use `style()` and `createThemeTokens()`.

## Step-by-Step

### style() — reactive CSS on a DSL node

```typescript
import { style } from 'streetui';

page.section('hero', (s) => {
  s.heading('Welcome', {
    level: 1,
    style: style({
      fontSize: '2rem',
      fontWeight: 'bold',
      color: tokens.primary,
    }),
  });
});
```

### Dynamic styles with signals

```typescript
import { signal } from 'streetui';

const isDark = signal(false);

page.heading('Title', {
  level: 1,
  style: style({
    color: isDark.map(d => d ? '#fff' : '#000'),
    backgroundColor: isDark.map(d => d ? '#111' : '#f5f5f5'),
  }),
});
```

### createThemeTokens — design token definitions

```typescript
import { createThemeTokens } from 'streetui';

const theme = createThemeTokens({
  light: {
    color: { primary: '#0070f3', secondary: '#6b7280' },
    space: { small: '0.5rem', medium: '1rem', large: '2rem' },
    radius: { md: '4px' },
  },
});
// theme.token('color.primary'), theme.token('space.small') — use throughout style() calls
```

### Multiple style classes with cx()

```typescript
import { cx, style } from 'streetui';

const base = style({ padding: '1rem' });
const highlighted = style({ backgroundColor: 'yellow' });

page.section('box', (s) => {
  s.div({
    class: cx(base, isActive.map(a => a ? highlighted : null)),
    // ...
  });
});
```

### styleVariants — conditional variants

```typescript
import { styleVariants } from 'streetui';

const buttonStyle = styleVariants({
  primary: { backgroundColor: tokens.primary, color: 'white' },
  secondary: { backgroundColor: 'transparent', border: `1px solid ${tokens.primary}` },
  danger: { backgroundColor: 'red', color: 'white' },
});

page.button('Submit', {
  variant: 'primary',  // applies primary variant
});
```

### Responsive styles (bands)

Bands apply styles at breakpoints:

```typescript
s.div({
  style: style({
    width: '100%',
    [tokens.bands.md]: { width: '50%' },
    [tokens.bands.lg]: { width: '33%' },
  }),
});
```

## Managed Stylesheets

- On **mount**: `installClientStyles()` installs one `<style data-streetui-css>` block.
- On **SSR**: `renderStyles()` serializes the same registry to a `<style>` block for `<head>`.
- On **hydration**: `adoptServerStyles()` reads the server-emitted identity keys and seeds the client registry — no duplicate CSS.
- `tokens` is the global CSS custom property registry — `var(--streetui-token-*)` values are emitted by `renderStyles()`.

## Common Mistakes

- **Hardcoded color values** in `style()` instead of using `tokens.*` — tokens ensure consistency and support SSR.
- **Inline `<style>` tags** — use `style()` API only.
- **Forgetting `renderStyles()` in SSR** — SSR will have no CSS without it.
- **Forgetting `adoptServerStyles()` in hydration** — the client will re-emit duplicate styles.

## Real API References

- [Styling handbook](../../../docs/handbook/11-styling.md)
- [Token reference](references/tokens.md)
- [CSS registry reference](references/css-registry.md)
- Public exports: `style`, `cx`, `styleVariants`, `createThemeTokens`, `tokens`, `installClientStyles`, `synchronizeClientStyles`, `StyleBand`

## Related Skills

- streetui-components
- streetui-ssr-hydration
- streetui-getting-started