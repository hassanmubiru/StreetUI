---
id: reactivity
subsystem: state
imports: [streetui]
public-apis: [signal, derived, effect, batch, createStore]
prerequisites: [03-core-concepts.md]
example: reactivity.md
testing: [packages/state]
common-mistakes: [using get() for an untracked read, forgetting effect cleanup, assuming abort rolls back server mutations]
related: [06-data.md, 08-forms.md, 10-internationalization.md]
---

# 5. Reactivity

StreetUI's state package provides signals, derived values, effects, batching, stores through `createStore()`, and async resources. Use `get()` when a reactive computation must track a read; use `peek()` for a one-time read that must not subscribe.

```ts
import { batch, derived, signal } from 'streetui';

const first = signal('Ada');
const last = signal('Lovelace');
const fullName = derived(() => `${first.get()} ${last.get()}`);
batch(() => {
  first.set('Grace');
  last.set('Hopper');
});
console.log(fullName.get());
```

The [Reactivity guide](../reactivity.md) documents lifecycle and cleanup details. For asynchronous reads, use [Resources](06-data.md); for mutation cancellation semantics, see `packages/state/README.md` and `../toolchain/http-integration.md`.
