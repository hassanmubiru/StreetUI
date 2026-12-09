# Task 04 — Styling and Theme Tokens

## Scenario
The user wants to apply custom styling to a component using StreetUI's style system, including theme tokens for colors and spacing.

## Task
Style a card component using:
- `style()` to define a CSS class with custom properties
- `createThemeTokens()` to define a color palette
- `cx()` to combine base and variant classes
- Managed CSS lifecycle (no duplicate style injection)

## Evaluation Criteria

### API Correctness
- `style()` used to define class rather than inline style strings
- `createThemeTokens()` for token definitions
- `cx()` for combining classes
- `tokens` used for CSS variable references
- Managed CSS: style block installed once, not duplicated on update

### TypeScript Correctness
- Style objects typed correctly
- Token references type-checked

### Build Success
- `tsc --noEmit` passes
- Styles apply correctly in browser
- No duplicate `<style>` tags in DOM

## Expected Approach
1. `const cardStyle = style({ display: 'flex', padding: tokens.spacing.md, background: tokens.color.surface })`
2. Apply via `cx(cardStyle, variantStyle)`
3. Managed styles via `installClientStyles()` / `synchronizeClientStyles()`

## Skill Grounding
`streetui-styling`