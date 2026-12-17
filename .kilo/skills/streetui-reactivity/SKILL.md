---
name: streetui-reactivity
description: Teach agents about StreetUI's signal-based reactivity system. Covers signal(), derived(), effect(), batch(), createStore(), reactive dependencies, scheduling, and lifecycle ownership. Triggers when user asks about reactive state, signals, computed values, side effects, or batching updates.
---

# StreetUI — Reactivity

## When This Skill Applies

- User asks about signals, reactive state, or state management
- User asks how to update UI in response to data changes
- User asks about computed/derived values
- User asks about effects, cleanup, or lifecycle
- User asks about batching multiple updates

## Key Concepts

StreetUI uses a **signal-based reactive system** — no virtual DOM diffing. Signals are first-class reactive values; `derived()` computes from other signals; `effect()` runs side effects when signals change; `batch()` coalesces multiple updates.

All reactive primitives are exported from `streetui`:
```typescript
import { signal, derived, effect, batch, createStore } from 'streetui';
```

## Ground Rules

- Signals update the DOM **directly** — no virtual DOM diffing.
- A signal's `set()` / `update()` schedules a DOM patch, not a re-render.
- `derived()` signals recompute lazily — only when read after being invalidated.
- `effect()` returns an unsubscribe function — call it on cleanup.
- `batch()` coalesces multiple signal sets into a single notification.
- **Never** use a second reactive system — StreetUI's signals ARE the reactivity.

## Step-by-Step

### signal — writable reactive value

```typescript
import { signal } from 'streetui';

const count = signal(0);        // Signal<number>
count.get();                   // → 0
count.set(1);                  // triggers DOM update
count.update(n => n + 1);      // increment
```

### derived — computed reactive value

```typescript
import { signal, derived } from 'streetui';

const firstName = signal('Jane');
const lastName = signal('Doe');
const fullName = derived(() => `${firstName.get()} ${lastName.get()}`);

fullName.get();  // → 'Jane Doe'
lastName.set('Smith');
fullName.get();  // → 'Jane Smith' — recomputed automatically
```

### effect — side effect with automatic cleanup

```typescript
import { signal, effect } from 'streetui';

const isLoggedIn = signal(false);
const unsubscribe = effect(() => {
  console.log('Auth state:', isLoggedIn.get());
});
// Later, when the component unmounts:
unsubscribe();
```

### batch — coalesce multiple updates

```typescript
import { signal, batch } from 'streetui';

const x = signal(0);
const y = signal(0);

batch(() => {
  x.set(10);
  y.set(20);
  x.set(15);  // last-write-wins within the batch
});
// DOM is patched exactly ONCE, with x=15, y=20
```

### createStore — object-backed reactive state

```typescript
import { createStore } from 'streetui';

const user = createStore({ name: 'Alice', age: 30 });
user.get('name');          // 'Alice'
user.set('name', 'Bob');   // triggers update
user.get('age');           // 30
```

### Reactive bindings in DSL

Signals bind directly to DOM properties:

```typescript
import { signal, derived } from 'streetui';

const name = signal('World');
page.heading(derived(() => `Hello, ${name.get()}!`), { level: 1 });
page.text(name); // a signal can be passed directly
// heading text updates automatically when name changes
```

A bare function is **not** a binding: `page.text(() => name.get())` throws. Use
the signal itself, or wrap computed text in `derived(() => ...)`.

Input binding:
```typescript
page.input({ bind: mySignal, placeholder: 'Type here' });
// changes to the input update mySignal; changes to mySignal update the input
```

## Scheduling

- Signal updates are synchronous within `batch()` and asynchronous (microtask) outside.
- `flushSync()` (from `@streetui/scheduler`) forces immediate flush.
- `isBatching()` returns `true` when inside a `batch()` call.

## Common Mistakes

- **Recreating signal values inside render callbacks** — create signals once in setup, use `.get()` / `.set()` in handlers.
- **Forgetting to call the effect unsubscribe** — always clean up effects, especially in components.
- **Unnecessary recomputation** — read derived signals only when needed; avoid keeping stale derived values alive.
- **Creating new signals inside reactive callbacks** — signals should be created during component/scope initialization, not inside effects or derived computations.

## Real API References

- [Reactivity handbook](../../../docs/handbook/05-reactivity.md)
- [Core signals deep-dive](references/signals-deep-dive.md)
- [Scheduling reference](references/scheduling.md)
- Public exports: `signal`, `derived`, `effect`, `batch`, `createStore`, `ReadonlySignal`, `Unsubscribe`

## Related Skills

- streetui-components
- streetui-styling
- streetui-data
- streetui-forms