# Theme Tokens Reference

## createThemeTokens — design token definitions

```typescript
import { createThemeTokens } from 'streetui';

export const tokens = createThemeTokens({
  // Color palette
  primary: '#0070f3',
  primaryHover: '#0051a8',
  secondary: '#6b7280',
  danger: '#dc2626',

  // Typography
  fontFamily: "'Inter', system-ui, sans-serif",
  fontSize: {
    xs: '0.75rem',
    sm: '0.875rem',
    base: '1rem',
    lg: '1.125rem',
    xl: '1.5rem',
    '2xl': '2rem',
  },

  // Spacing (CSS custom property values)
  spacing: {
    1: '0.25rem',   // 4px
    2: '0.5rem',     // 8px
    3: '0.75rem',    // 12px
    4: '1rem',       // 16px
    6: '1.5rem',     // 24px
    8: '2rem',       // 32px
    12: '3rem',      // 48px
  },

  // Border
  borderRadius: '4px',
  borderRadiusLg: '8px',

  // Shadow
  shadow: '0 1px 3px rgba(0,0,0,0.12)',

  // Breakpoints (bands)
  bands: {
    sm: '@media (min-width: 640px)',
    md: '@media (min-width: 768px)',
    lg: '@media (min-width: 1024px)',
    xl: '@media (min-width: 1280px)',
  },
});

// tokens.primary, tokens.fontSize.xl, tokens.spacing[4], etc.
```

## Using tokens in style()

```typescript
import { style, tokens } from 'streetui';

page.section('card', (s) => {
  s.div({
    style: style({
      padding: tokens.spacing[4],
      borderRadius: tokens.borderRadiusLg,
      backgroundColor: 'white',
      boxShadow: tokens.shadow,
      color: tokens.primary,
    }),
  });
});
```

## Dynamic tokens (signals)

Token values can be signals for dynamic theming:

```typescript
import { createThemeTokens } from 'streetui';

const themeTokens = createThemeTokens({
  primary: '#0070f3',
  background: '#ffffff',
});

// Update token at runtime
themeTokens.primary = '#ff0000';  // all style() calls using tokens.primary update
```

## Token groups

```typescript
export const colorTokens = createThemeTokens({
  brand: {
    50: '#eff6ff',
    100: '#dbeafe',
    500: '#3b82f6',
    900: '#1e3a8a',
  },
  semantic: {
    success: '#22c55e',
    warning: '#f59e0b',
    error: '#ef4444',
    info: '#3b82f6',
  },
});

// Usage:
style({ color: colorTokens.brand[500] })
style({ color: colorTokens.semantic.error })
```

## Default bands

```typescript
// Built-in responsive bands
tokens.bands.sm   // '@media (min-width: 640px)'
tokens.bands.md   // '@media (min-width: 768px)'
tokens.bands.lg   // '@media (min-width: 1024px)'
tokens.bands.xl   // '@media (min-width: 1280px)'

// Apply responsive styles:
style({
  width: '100%',
  [tokens.bands.md]: { width: '50%' },
  [tokens.bands.lg]: { width: '33%' },
})
```

## SSR token emission

Tokens are emitted as CSS custom properties in the `<style data-streetui-css>` block:

```css
:root {
  --streetui-token-primary: #0070f3;
  --streetui-token-font-size-xl: 1.5rem;
}
```

The `renderStyles()` function serializes all registered tokens in deterministic order.