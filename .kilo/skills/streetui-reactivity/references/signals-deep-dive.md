# Signals Deep Dive

## Signal<T> interface

```typescript
class Signal<T> {
  get(): T              // read current value, subscribe to changes
  peek(): T             // read without subscribing (no tracking)
  set(value: T): void   // overwrite value, notify subscribers
  update(fn: (v: T) => T): void  // compute new value from current
  subscribe(fn: (v: T) => void): () => void  // subscribe, returns unsubscribe
}
```

## ReadonlySignal<T>

```typescript
interface ReadonlySignal<T> {
  get(): T;
  peek(): T;
  subscribe(fn: (v: T) => void): () => void;
}
```

Both `signal()` (writable) and `derived()` (read-only) implement `ReadonlySignal<T>`.

## signal() — creation

```typescript
import { signal } from 'streetui';

const count = signal(0);              // Signal<number>
const name = signal('Alice');          // Signal<string>
const user = signal<User | null>(null);  // Signal<User | null>
const items = signal<string[]>([]);    // Signal<string[]>
```

## derived() — lazy computed signal

```typescript
const first = signal('Alice');
const last = signal('Smith');

const fullName = derived(() => `${first.get()} ${last.get()}`);
// Lazy: only recomputes when get() is called AND at least one source changed
```

**Key property: laziness.** A `DerivedSignal` does not recompute until it is read. If no subscriber reads it, it stays dirty and recomputes on the next read.

```typescript
const a = signal(1);
const b = derived(() => {
  console.log('computing b');  // only runs when b is read
  return a.get() * 2;
});

// a.set(2) → b is now dirty (but computing b is DEFERRED)

// later...
console.log(b.get());  // → 4, "computing b" logs
```

## effect() — reactive side effect

```typescript
import { effect } from 'streetui';

const token = signal<string | null>(null);

// Runs immediately, then re-runs whenever token changes
const unsubscribe = effect(() => {
  if (token.get()) {
    console.log('Authenticated as:', token.get());
  } else {
    console.log('Not authenticated');
  }
});

token.set('alice@example.com');
// → "Authenticated as: alice@example.com"

unsubscribe();  // stop tracking
```

### Effect cleanup

Effects can return a cleanup function:

```typescript
effect(() => {
  const btn = document.getElementById('btn');
  btn.addEventListener('click', handleClick);
  return () => btn.removeEventListener('click', handleClick);
});
```

The cleanup runs before the effect re-executes (when a dependency changes) and when the effect is disposed.

## batch() — coalesced notifications

```typescript
import { batch } from 'streetui';

const x = signal(1);
const y = signal(2);

batch(() => {
  x.set(10);
  y.set(20);
  x.set(15);  // last-write-wins within the batch
});
// Subscribers see exactly ONE notification: x=15, y=20
```

Without `batch()`:
```typescript
x.set(10);  // subscriber notified
y.set(20);  // subscriber notified AGAIN
```

With `batch()`:
```typescript
batch(() => {
  x.set(10);
  y.set(20);
}); // subscriber notified once with x=10, y=20
```

## createStore() — object-reactive state

```typescript
import { createStore } from 'streetui';

const user = createStore({ name: 'Alice', age: 30 });

// Read
user.name;   // → 'Alice'
user.age;   // → 30

// Write (triggers update)
user.name = 'Bob';   // any property assignment triggers update

// Check
user instanceof createStore; // true
```

## Disposing derived signals

```typescript
const derived = derived(() => expensiveComputation(input.get()));

// When no longer needed:
derived.dispose();
// - removes from all source signals' consumer lists
// - clears subscriptions
// - further .get() calls return undefined
```

## observerCount() — debugging

```typescript
import { observerCount, signalKind } from 'streetui/state';

const count = signal(0);
const derived = derived(() => count.get() * 2);

observerCount(count);    // number of live observers
signalKind(count);      // 'writable' | 'derived'
signalKind(derived);    // 'derived'
```

## Reactive list (signal.map variants)

```typescript
const items = signal(['Alice', 'Bob', 'Carol']);

// Transform each item
const uppercased = items.map(items => items.map(s => s.toUpperCase()));

// Filter
const short = items.map(items => items.filter(s => s.length < 5));
```