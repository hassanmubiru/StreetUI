# Task 02 — Build a Component with DSL

## Scenario
The user wants to build a card component with a header, body text, and a button — all using the semantic builder DSL.

## Task
Create a reusable `cardComponent` that accepts a `title` and `body` parameter, renders a section with a heading, paragraph, and button, and is used in a page.

## Evaluation Criteria

### API Correctness
- `component()` from `streetui` is used to define the reusable component
- Builder DSL used: `section()`, `heading()`, `text()`, `button()` — NOT JSX elements
- Component composed into a page via `page.component()`
- No JSX syntax (`<Card />`, `<div>`, etc.)

### TypeScript Correctness
- Component function typed with props parameter
- DSL builder chain type-checked

### Build Success
- `tsc --noEmit` passes
- Component renders without errors in browser and SSR

## Expected Approach
1. Use `component('Card', (props) => { ... })` with DSL builders inside
2. Use `page.component(cardComponent, { title: '...', body: '...' })`
3. Verify with TypeScript compiler

## Skill Grounding
`streetui-components`