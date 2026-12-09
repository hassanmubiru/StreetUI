# Component Lifecycle Reference

## Lifecycle phases

A StreetUI component has two distinct phases:

1. **Build-time** (setup): `component(setupFn)` runs synchronously during graph construction — creating signals, effects, cleanup callbacks. No DOM yet.
2. **Mount-time** (render): the returned `(content) => void` render function fills the component's container DOM when mounted.

## ComponentContext API

```typescript
interface ComponentContext {
  readonly key: string;        // stable instance key
  onCleanup(fn: () => void): void;
  effect(fn: () => void | (() => void)): void;
  renderChildren(content: ContainerDSL): void;
}
```

## onCleanup — teardown registration

```typescript
const MyComponent = component<Props>((props, ctx) => {
  const timer = setInterval(() => { /* ... */ }, 1000);

  ctx.onCleanup(() => {
    clearInterval(timer);  // runs when component unmounts
  });

  return (content) => { /* render */ };
});
```

Cleanups run children-first: child component cleanups run before parent cleanups, matching the DOM unmount order.

## effect — reactive effect owned by component

```typescript
ctx.effect(() => {
  console.log('count changed:', props.count.get());

  return () => {
    // optional cleanup (runs before next re-run or on unmount)
    console.log('cleaning up effect');
  };
});
```

`ctx.effect()` is automatically disposed when the component unmounts. Unlike a module-level `effect()`, component effects don't need manual unsubscribe.

## renderChildren — slot composition

```typescript
const Card = component<{ title: Signal<string> }>((props, ctx) => {
  return (content) => {
    content.heading(props.title, { level: 2 });
    ctx.renderChildren(content);  // ← slotted content rendered here
  };
}, { name: 'Card' });
```

Usage with slot:
```typescript
page.component('my-card', Card, { title: cardTitle }, (slot) => {
  slot.text('This is slotted content inside the card.');
});
```

## Signal lifecycle

**Creating signals:** Create signals inside `setup()` for per-instance state. Create at module scope for shared state.

```typescript
// Per-instance state (each <Card> has its own count)
const Card = component(() => {
  const count = signal(0);  // instance-local
  return (content) => {
    content.button(count.map(String), { on: { click: () => count.update(n => n+1) }});
  };
});

// Shared state (all instances share the same count)
const sharedCount = signal(0);  // module scope
const SharedCard = component(() => {
  return (content) => {
    content.button(sharedCount.map(String), { on: { click: () => sharedCount.update(n => n+1) }});
  };
});
```

## SSR and cleanup

On the server, `renderToString()` runs the graph construction + mount synchronously, then immediately calls `rootInstance.dispose()`. This tears down all subscriptions and effects opened during mount — the server has no live runtime.

For SSR-safe components:
- Create any async resources in effects or event handlers, not during setup.
- Cleanup registered via `onCleanup()` runs on server after serialization.
- Do not rely on module-level state persisting across requests (each SSR request is independent).

## Disposal order

When a component unmounts:
1. Child components' `onCleanup()` callbacks fire (children first)
2. This component's `onCleanup()` callbacks fire
3. Component effects' cleanup functions fire
4. Signal subscriptions for this component are dropped
5. NodeInstance for this component is removed from the graph

## Mount lifecycle hooks

```typescript
import { createRenderer } from 'streetui';

const renderer = createRenderer({ domAdapter: new BrowserDOMAdapter() });

renderer.onMount(() => { console.log('mounted'); });
renderer.onUnmount(() => { console.log('unmounted'); });

renderer.mount(compiled, container);
// onMount fires after first paint
```