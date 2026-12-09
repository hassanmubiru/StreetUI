# Render API Reference

## render() — core testing renderer

```typescript
import { render } from 'streetui/testing';
import { streetui, compile } from 'streetui';

test('renders content', () => {
  const app = streetui.app({ name: 'test' });
  app.page('home', (p) => {
    p.heading('Hello', { level: 1 });
  });

  const result = render(compile(app));
  expect(result.getByTag('h1').textContent).toBe('Hello');
  result.unmount();
});
```

Returns a `RenderResult`:

```typescript
interface RenderResult {
  readonly container: HTMLElement;       // root container
  readonly handle: RenderHandle;        // underlying render handle
  unmount(): void;                      // clean up
  flush(): void;                       // flush pending scheduler work
  getByTag<K extends keyof HTMLElementTagNameMap>(tag: K): HTMLElementTagNameMap[K];
  getAllByTag<K extends keyof HTMLElementTagNameMap>(tag: K): Array<HTMLElementTagNameMap[K]>;
  getByText(text: string): Element;
  getAllByText(text: string): Element[];
  query(selector: string): Element | null;
  queryAll(selector: string): Element[];
  find(selector: string): Element;  // throws if not found
}
```

## renderOnce() — auto-cleanup

```typescript
import { renderOnce } from 'streetui/testing';

test('renders and cleans up', async () => {
  await renderOnce(compile(app), async (result) => {
    expect(result.getByTag('h1').textContent).toBe('Hello');
    // unmount() is called automatically in finally
  });
});
```

`renderOnce()` ensures unmount even if the test throws. Use this for all render tests.

## findByRole() — ARIA role queries

```typescript
import { findByRole, findAllByRole } from 'streetui/testing';

test('has a submit button', () => {
  const result = render(compile(app));

  const submitBtn = findByRole(result.container, 'button', { name: 'Submit' });
  expect(submitBtn).toBeTruthy();

  const allBtns = findAllByRole(result.container, 'button');
  expect(allBtns).toHaveLength(3);

  result.unmount();
});
```

Role matching considers both explicit `role="..."` attributes and implicit ARIA roles (e.g., `<a href>` has implicit role `link`).

## findByText() — text content queries

```typescript
import { findByText } from 'streetui/testing';

test('displays error message', () => {
  const result = render(compile(app));

  const errorEl = findByText(result.container, 'Something went wrong');
  expect(errorEl).toBeTruthy();

  result.unmount();
});
```

Finds leaf elements (elements with no element children) whose text content includes the given string.

## query() and queryAll() — CSS selector

```typescript
result.query('#my-input');           // → Element | null
result.queryAll('.card');            // → Element[]

result.find('.required');  // throws if not found
```

## renderServerThenHydrate() — SSR test

```typescript
import { renderServerThenHydrate } from 'streetui/testing';

test('SSR output is adopted on hydration', () => {
  const result = renderServerThenHydrate(() => buildApp(), {
    collectDiagnostics: true,
  });

  // Server HTML should contain rendered content
  expect(result.serverHtml).toContain('<h1');

  // No hydration mismatches (collectDiagnostics: true)
  expect(result.diagnostics).toHaveLength(0);

  result.unmount();
});
```

## RenderHandle API

```typescript
const result = render(compile(app));

result.handle.flush();         // flush pending scheduler work
result.handle.unmount();      // same as result.unmount()
result.handle.mount();         // remount (rarely needed)
```

## Custom DOM adapter (advanced)

```typescript
import { JSDOM } from 'jsdom';
import { createRenderer } from 'streetui/testing';

const dom = new JSDOM('<!DOCTYPE html><html><body><div id="app"></div></body></html>');
const renderer = createRenderer({ domAdapter: new JSDOMAdapter(dom.window.document) });
```

Pass a custom DOM adapter to `createRenderer` for integration with jsdom or other DOM environments.