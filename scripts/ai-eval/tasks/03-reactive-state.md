# Task 03 — Reactive State with Signals

## Scenario
The user wants a counter component that increments when a button is clicked, using StreetUI's signal-based reactivity.

## Task
Create a counter page with:
- A signal holding the current count (initialized to 0)
- A display showing the count value
- A button that increments the count via `batch()`
- The count updates the DOM without a full re-render

## Evaluation Criteria

### API Correctness
- `signal()` from `streetui` used to create reactive state
- `batch()` used to group updates
- Direct DOM property updates (no virtual DOM diff)
- Signal read in text builder

### TypeScript Correctness
- Signal typed with `signal<number>(0)`
- Batch callback type-checked

### Build Success
- `tsc --noEmit` passes
- Counter increments correctly on click

## Expected Approach
1. `const count = signal(0)`
2. `page.text(() => String(count.value))`
3. `button('Increment', { on: { click: () => batch(() => count.value++) } })`
4. No `useState`, no `createEffect` needed for simple synchronous updates

## Skill Grounding
`streetui-reactivity`