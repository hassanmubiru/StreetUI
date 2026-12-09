# Scheduling Reference

## Update scheduling model

StreetUI uses a microtask-based scheduler for DOM updates. Signal changes are batched and flushed as a single coordinated update before the next macrotask.

```
signal.set(newValue)
  → scheduled for microtask flush
  → (other signal sets during same task also batched)
  → microtask runs: all pending updates applied to DOM
```

## flushSync() — force immediate flush

```typescript
import { flushSync } from '@streetui/scheduler';

count.set(42);
flushSync();  // DOM is updated NOW, before continuing
expect(dom.textContent).toBe('42');  // no async needed
```

Use `flushSync()` in tests when you need to assert on post-update DOM state without using `await waitFor()`.

## flushUpdates() — in tests

```typescript
import { flushUpdates } from 'streetui/testing';

count.set(42);
await flushUpdates();  // flush + one microtask tick
expect(dom.textContent).toBe('42');
```

## isBatching() — am I inside a batch?

```typescript
import { isBatching, batch } from 'streetui';

batch(() => {
  isBatching();  // → true
});
isBatching();  // → false
```

## RenderHandle — manual flush control

```typescript
import { createRenderer } from 'streetui';

const renderer = createRenderer({ domAdapter: new BrowserDOMAdapter() });
const handle = renderer.mount(compiled, container);

// Force flush pending DOM patches:
handle.flush();

// Unmount and dispose:
handle.unmount();
```

## Scheduler internals (advanced)

The scheduler is implemented in `@streetui/scheduler` and exposes:

```typescript
export function flushSync(): void       // drain pending microtask queue now
export function flushUpdates(): Promise<void>  // flush + one microtask tick
export function isBatching(): boolean   // true inside batch()
```

**Direct import for scheduler primitives** (not needed in app code):
```typescript
import { flushSync } from '@streetui/scheduler';
```

In **application code**, prefer:
```typescript
import { flushSync } from 'streetui';  // also re-exports from @streetui/scheduler
```

## Batching and scheduling interactions

```typescript
batch(() => {
  // All these set() calls are deferred
  x.set(1);
  y.set(2);
  z.set(3);
  flushSync();  // Flush IMMEDIATELY within the batch, then resume batching
}); // final flush when outermost batch exits
```

## Effect scheduling

Effects run **asynchronously** — after the current microtask flush, the effect's tracking function runs and subscribes to any signals read during execution.

```typescript
effect(() => {
  console.log('effect ran, tracking signals read here');
});

count.set(5);  // schedules re-run as microtask
// → "effect ran, tracking signals read here" logs after current task completes
```

To run effects synchronously (rare), call `flushSync()` after setting signals.

## SSR scheduling

In SSR (`renderToString()`), there is **no scheduler** — the server runs synchronously to completion. If your app opens async subscriptions during mount (e.g., an `effect` that starts a timer), `rootInstance.dispose()` tears them down before the HTML is serialized. SSR is stateless per request.