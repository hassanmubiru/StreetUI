---
name: streetui-testing
description: Teach agents to write tests for StreetUI applications using render(), findByRole(), waitFor(), renderServerThenHydrate(), and the full test helpers suite. Covers unit tests, component integration tests, browser tests with happy-dom, SSR tests, and hydration correctness tests. Triggers when user asks about testing StreetUI components, writing tests, or debugging test failures.
---

# StreetUI — Testing

## When This Skill Applies

- User asks about testing StreetUI components or applications
- User asks about writing unit tests, integration tests, or browser tests
- User asks about test helpers (`render`, `findByRole`, `waitFor`)
- User asks about SSR hydration tests or regression testing

## Key Concepts

StreetUI testing uses the **real renderer** with `happy-dom` or `jsdom` — no mock renderer. Tests render actual StreetUI descriptions into a detached DOM container and assert on structure and behavior. The testing module also exposes `renderServerThenHydrate()` for SSR correctness testing and `waitFor()` for async assertions.

```typescript
import { render, findByRole, waitFor, renderServerThenHydrate } from 'streetui/testing';
```

## Ground Rules

- Import testing utilities from `streetui/testing` — **not** from internal packages.
- Tests run with `vitest` (`npm test` in the eval template, which ships a `vitest.config.ts` with `environment: 'happy-dom'`). A test file must contain at least one `it()`/`test()` with assertions or vitest reports "No test suite found".
- Tests use `happy-dom` by default.
- `render()` returns a `RenderResult` with `container`, `getByTag()`, `getByText()`, `query()`, `find()`, `unmount()`, `flush()`.
- Always `unmount()` in a `finally` block or use `renderOnce()` for auto-cleanup.
- **Never** test implementation details — test rendered behavior, not internal state.

## Step-by-Step

### Basic render test

```typescript
import { render } from 'streetui/testing';
import { streetui } from 'streetui';

test('renders a heading', () => {
  const app = streetui.app({ name: 'test' });
  app.page('home', (p) => {
    p.heading('Hello', { level: 1 });
  });

  const result = render(app);

  const heading = result.getByTag('h1');
  expect(heading.textContent).toBe('Hello');

  result.unmount();
});
```

### Using renderOnce() for auto-cleanup

```typescript
import { renderOnce, waitFor } from 'streetui/testing';

// Continuation: assumes `app` from your app module.
test('button click increments counter', async () => {
  await renderOnce(app, async (result) => {
    const btn = result.getByTag('button');
    btn.click();
    await waitFor(() => result.getByText('Count: 1'));
  });
});
```

### findByRole() — ARIA role queries

```typescript
import { findByRole, render } from 'streetui/testing';

// Continuation: assumes `formApp` from your app module.
test('form has submit button', () => {
  const result = render(formApp);

  const submitBtn = findByRole(result.container, 'button', { name: 'Submit' });
  expect(submitBtn).toBeTruthy();

  result.unmount();
});
```

### waitFor() — async assertions

```typescript
import { waitFor, render } from 'streetui/testing';

// Continuation: assumes `userApp` from your app module.
test('displays loaded user name', async () => {
  const result = render(userApp);

  await waitFor(() => {
    const name = result.getByText('Alice');
    expect(name).toBeTruthy();
  });

  result.unmount();
});
```

### renderServerThenHydrate() — SSR correctness

```typescript
import { renderServerThenHydrate } from 'streetui/testing';

// Continuation: assumes `buildApp` — your factory returning the StreetApp.
test('SSR output matches hydration', () => {
  const result = renderServerThenHydrate(() => buildApp());

  expect(result.serverHtml).toContain('<h1');
  expect(result.diagnostics).toHaveLength(0);  // no hydration mismatches

  result.unmount();
});
```

### flushUpdates() — force pending scheduler work

```typescript
import { flushUpdates, render } from 'streetui/testing';

// Continuation: assumes `app` (with a `countSignal`) from your app module.
test('signal update reflects in DOM', async () => {
  const result = render(app);

  countSignal.set(42);
  await flushUpdates();

  expect(result.getByText('42')).toBeTruthy();
  result.unmount();
});
```

### Testing interactive components

```typescript
import { pressKey, focus, blur, render } from 'streetui/testing';

// Continuation: assumes `app` from your app module.
test('Escape closes dialog', async () => {
  // Continuation: assumes `dialogApp` from your app module.
  const result = render(dialogApp);

  const dialog = findByRole(result.container, 'dialog');
  expect(dialog).toBeTruthy();

  focus(dialog);
  pressKey('Escape');

  await flushUpdates();
  // dialog should be closed

  result.unmount();
});
```

## Debugging

- `result.container.innerHTML` — inspect rendered HTML
- `result.handle.flush()` — force flush pending DOM patches
- `result.diagnostics` — hydration mismatch details (from `renderServerThenHydrate`)
- Set `vitest --reporter=verbose` for detailed output

## Common Mistakes

- **Forgetting to unmount** — always call `result.unmount()` or use `renderOnce()`.
- **Not awaiting async state** — always use `waitFor()` for assertions that depend on async resolution.
- **Testing internal reactive state** — test DOM output, not signal values.
- **Using `render()` instead of `renderServerThenHydrate()` for SSR testing** — the latter tests actual server output and hydration correctness.

## Real API References

- [Testing handbook](../../../docs/handbook/15-testing.md)
- [Render API reference](references/render-api.md)
- [Interaction helpers reference](references/interaction-helpers.md)
- Public exports: `render`, `renderOnce`, `findByRole`, `findAllByRole`, `findByText`, `waitFor`, `flushUpdates`, `renderServerThenHydrate`, `pressKey`, `focus`, `blur`, `openOverlay`, `closeOverlay`

<!-- M29: added based on M28 task-09 evidence -->
## Common Failure Patterns (M28 task-09)

M28 task-09 recordings show three consistent failures: `09-find-by-role`, `09-flush-updates`, and `09-vitest` (UNVERIFIABLE because the template had no test runner).

### A test file must contain at least one test() call

Vitest exits with "No test suite found" if a file has no `it()` or `test()` block — even one that imports helpers. Every test file must have at least one test:

```typescript
// ✗ WRONG — file with only imports and no test block
import { render } from 'streetui/testing';
import { compile } from 'streetui';
// no test() call → vitest: "No test suite found"

// ✓ CORRECT — at least one test block
import { describe, it, expect } from 'vitest';
import { render } from 'streetui/testing';

describe('counter', () => {
  it('renders at zero', () => {
    const result = render(app);
    expect(result.getByText('0')).toBeTruthy();
    result.unmount();
  });
});
```

### findByRole() requires role + name

`findByRole()` expects the accessible role and a `name` option that matches the button/heading text or aria-label:

```typescript
import { findByRole } from 'streetui/testing';

// Continuation: assumes `result` (a RenderResult) from the previous example.
// ✓ correct usage
const btn = findByRole(result.container, 'button', { name: 'Submit' });
expect(btn).toBeTruthy();
```

### flushUpdates() after signal changes

DOM patches are batched. After a signal change in a test, await `flushUpdates()` before asserting:

```typescript
import { flushUpdates, render } from 'streetui/testing';

// Continuation: assumes `app` from your app module.
it('increments counter', async () => {
  const result = render(app);

  const btn = result.getByTag('button');
  btn.click();
  await flushUpdates();  // ← required after click

  expect(result.getByText('Count: 1')).toBeTruthy();
  result.unmount();
});
```

## Related Skills

- streetui-components
- streetui-reactivity
- streetui-ssr-hydration