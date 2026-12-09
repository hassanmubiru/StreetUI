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
- Tests use `happy-dom` by default — install `@streetui/testing` in devDependencies.
- `render()` returns a `RenderResult` with `container`, `getByTag()`, `getByText()`, `query()`, `find()`, `unmount()`, `flush()`.
- Always `unmount()` in a `finally` block or use `renderOnce()` for auto-cleanup.
- **Never** test implementation details — test rendered behavior, not internal state.

## Step-by-Step

### Basic render test

```typescript
import { render } from 'streetui/testing';
import { streetui, compile } from 'streetui';

test('renders a heading', () => {
  const app = streetui.app({ name: 'test' });
  app.page('home', (p) => {
    p.heading('Hello', { level: 1 });
  });

  const result = render(compile(app));

  const heading = result.getByTag('h1');
  expect(heading.textContent).toBe('Hello');

  result.unmount();
});
```

### Using renderOnce() for auto-cleanup

```typescript
import { renderOnce } from 'streetui/testing';

test('button click increments counter', async () => {
  await renderOnce(compile(app), async (result) => {
    const btn = result.getByTag('button');
    btn.click();
    await waitFor(() => result.getByText('Count: 1'));
  });
});
```

### findByRole() — ARIA role queries

```typescript
import { findByRole } from 'streetui/testing';

test('form has submit button', () => {
  const result = render(compile(formApp));

  const submitBtn = findByRole(result.container, 'button', { name: 'Submit' });
  expect(submitBtn).toBeTruthy();

  result.unmount();
});
```

### waitFor() — async assertions

```typescript
import { waitFor } from 'streetui/testing';

test('displays loaded user name', async () => {
  const result = render(compile(userApp));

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

test('SSR output matches hydration', () => {
  const result = renderServerThenHydrate(() => buildApp());

  expect(result.serverHtml).toContain('<h1');
  expect(result.diagnostics).toHaveLength(0);  // no hydration mismatches

  result.unmount();
});
```

### flushUpdates() — force pending scheduler work

```typescript
import { flushUpdates } from 'streetui/testing';

test('signal update reflects in DOM', async () => {
  const result = render(compile(app));

  countSignal.set(42);
  await flushUpdates();

  expect(result.getByText('42')).toBeTruthy();
  result.unmount();
});
```

### Testing interactive components

```typescript
import { pressKey, focus, blur } from 'streetui/testing';

test('Escape closes dialog', async () => {
  const result = render(compile(dialogApp));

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

## Related Skills

- streetui-components
- streetui-reactivity
- streetui-ssr-hydration