# Interaction Helpers Reference

## flushUpdates() — flush scheduler work

```typescript
import { flushUpdates } from 'streetui/testing';

test('signal update reflects in DOM', async () => {
  const result = render(compile(app));

  countSignal.set(42);
  await flushUpdates();  // force pending patches to flush

  expect(result.getByText('42')).toBeTruthy();
  result.unmount();
});
```

`flushUpdates()` calls `flushSync()` then `await Promise.resolve()` then `flushSync()` again — ensuring both synchronous and asynchronous (microtask) updates are flushed.

## waitFor() — poll until condition is met

```typescript
import { waitFor } from 'streetui/testing';

test('async resource resolves to data', async () => {
  const result = render(compile(app));

  await waitFor(() => {
    const el = result.query('.user-name');
    return el && el.textContent === 'Alice';
  }, { timeout: 2000, interval: 50 });

  result.unmount();
});
```

Options:
```typescript
interface WaitForOptions {
  timeout?: number;   // ms, default 1000
  interval?: number;   // ms between checks, default 10
}
```

## pressKey() — keyboard interaction

```typescript
import { pressKey } from 'streetui/testing';

test('Escape closes modal', async () => {
  const result = render(compile(modalApp));
  const modal = findByRole(result.container, 'dialog');

  // Focus modal and press Escape
  focus(modal);
  pressKey('Escape');

  await flushUpdates();
  expect(modal.getAttribute('aria-hidden')).toBe('true');

  result.unmount();
});

test('Enter submits form', async () => {
  pressKey('Enter', submitBtn, { shiftKey: true });
});
```

Signature:
```typescript
function pressKey(
  key: string,
  el?: Element | null,  // defaults to document.activeElement
  init?: KeyboardEventInit   // e.g., { shiftKey: true }
): void
```

## focus() / blur()

```typescript
import { focus, blur } from 'streetui/testing';

focus(element);  // calls element.focus() if available
blur(element);   // calls element.blur() if available
```

## clickOutside() — click outside overlay

```typescript
import { clickOutside } from 'streetui/testing';

test('clicking outside closes dropdown', async () => {
  const result = render(compile(dropdownApp));
  const dropdown = findByRole(result.container, 'listbox');

  clickOutside(dropdown);
  await flushUpdates();

  expect(dropdown.getAttribute('aria-expanded')).toBe('false');
  result.unmount();
});
```

## openOverlay() / closeOverlay()

```typescript
import { openOverlay, closeOverlay } from 'streetui/testing';

test('overlay opens and closes', async () => {
  const result = render(compile(modalApp));
  const openSignal = result.handle.getSignal?.('modalOpen'); // depending on app structure

  await openOverlay({ set: (v) => modalOpen.set(v) });
  await flushUpdates();

  const dialog = findByRole(result.container, 'dialog');
  expect(dialog).toBeTruthy();

  result.unmount();
});
```

The `BooleanControl` interface:
```typescript
interface BooleanControl {
  set(value: boolean): void;
}
```

## waitForTransition() — CSS transition completion

```typescript
import { waitForTransition } from 'streetui/testing';

test('fade-out animation completes before unmount', async () => {
  const result = render(compile(animatedApp));

  // Trigger hide (starts CSS transition)
  hideSignal.set(true);
  await flushUpdates();

  // Dispatch transitionend event to complete animation
  const el = result.query('.animating');
  if (el) await waitForTransition(el);

  result.unmount();
});
```

`waitForTransition` dispatches a `transitionend` event on the element (happy-dom doesn't fire this automatically), then flushes updates. Use this to test post-transition state without relying on transition duration timeouts.

## Common test patterns

### Test form submission

```typescript
test('form submit calls API and shows success', async () => {
  fetchMock.mockResolvedValue({ ok: true });

  await renderOnce(compile(formApp), async (result) => {
    const emailInput = result.query('#email');
    emailInput.value = 'alice@example.com';

    const submitBtn = findByRole(result.container, 'button', { name: 'Submit' });
    submitBtn.click();

    await waitFor(() => result.getByText('Success!'));
  });

  fetchMock.restore();
});
```

### Test reactive list rendering

```typescript
test('list renders items', async () => {
  await renderOnce(compile(listApp), async (result) => {
    const items = result.queryAll('li');
    expect(items).toHaveLength(3);

    items[0].click();
    await flushUpdates();
    expect(result.query('.selected')).toBeTruthy();
  });
});
```