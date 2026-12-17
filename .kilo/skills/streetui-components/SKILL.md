---
name: streetui-components
description: Teach agents to build StreetUI components using the semantic builder DSL, component composition, properties, events, and lifecycle. Triggers when user asks about creating components, using builders, component props, or the StreetUI rendering model. Never suggest JSX — StreetUI has no JSX support.
---

# StreetUI — Components

## When This Skill Applies

- User asks to create a reusable component or UI element
- User asks about the DSL builders (`page.section()`, `.heading()`, `.button()`, etc.)
- User asks about component composition, properties, or events
- User asks about component lifecycle or cleanup
- User tries to use JSX — redirect to builder DSL

## Key Concepts

StreetUI uses a **semantic builder DSL** — NOT JSX. Pages and components are described with typed builder functions that construct a semantic application graph. The graph is compiled once (`compile()`) and then mounted. DOM updates are signal-driven, not diff-based.

The builder API lives in `@streetui/dsl` (re-exported from `streetui`):
- `streetui.app()` — creates an application
- `page.page(name, builder)` — defines a named page
- `section.heading()`, `section.button()`, `section.text()`, `section.input()`, etc. — content builders
- `section.section(name, builder)` — nested sections (composition)
- `container.component(def, props, children?)` — reusable component instances

Components are defined with `component(setup, options)` and instantiated with `container.component(key, MyComponent, props, slot?)`.

## Ground Rules

- **Never suggest JSX.** StreetUI has no JSX support. Use `.heading()`, `.button()`, `.section()` etc.
- **Never** import from `@streetui/dsl` directly — use the `streetui` barrel.
- Props are plain TypeScript objects — no propTypes, no runtime schema.
- A `Signal<T>` prop gives fine-grained DOM updates without re-running setup.

## Step-by-Step

### Basic page structure

```typescript
import { streetui, compile } from 'streetui';

const app = streetui.app({ name: 'demo' });

app.page('home', (page) => {
  page.heading('Welcome', { level: 1 });
  page.text('This is a StreetUI page.');
  page.button('Click me', { id: 'main-btn' });
});
```

### Nested sections (composition)

```typescript
app.page('dashboard', (page) => {
  page.section('header', (header) => {
    header.heading('Dashboard', { level: 1 });
  });
  page.section('content', (content) => {
    content.text('Main content area');
  });
});
```

### Reusable component with `component()`

```typescript
import { component, type Signal } from 'streetui';

interface CardProps {
  title: Signal<string>;
  subtitle: Signal<string>;
}

const Card = component<CardProps>((props, ctx) => {
  return (content) => {
    content.heading(props.title, { level: 2 });
    content.text(props.subtitle);
    ctx.renderChildren(content);
  };
}, { name: 'Card' });
```

### Using a component in a page

```typescript
app.page('home', (page) => {
  const title = signal('Hello');
  const subtitle = signal('Welcome to StreetUI');

  page.section('card', (s) => {
    s.component('my-card', Card, { title, subtitle }, (slot) => {
      slot.text('Slotted content');
    });
  });
});
```

### DSL content builders

Available on any container (`page`, `section`):
- `.heading(text, { level: 1-6 })` — heading
- `.text(value)` — static text, or reactive text via a signal or `derived(...)`: `.text(count)` or `.text(derived(() => \`Count: ${count.get()}\`))`. Never pass a bare function: `.text(() => ...)` throws.
- `.button(label, { id?, disabled? })` — button
- `.input({ bind, placeholder?, type? })` — input (bind to a `Signal<string>`)
- `.link(label, { href })` — anchor link
- `.image({ src, alt })` — image
- `.section(name, builder)` — nested section (composition)
- `.list(items, itemBuilder)` — reactive list
- `.when(condition, builder)` — conditional rendering
- `.form(form, builder)` — form section

### Events

Events are handled via the `on` binding in options:

```typescript
page.button('Submit', {
  id: 'submit-btn',
  on: {
    click: () => {
      console.log('Button clicked');
    }
  }
});
```

## Common Mistakes

- **Using JSX** — StreetUI has no JSX. All elements use builder methods: `.heading()`, `.button()`, `.text()` etc.
- **Passing a bare function to `.text()`/`.heading()`/`.button()`** — `.text(() => String(count.get()))` is not a binding; it throws. Pass the signal (`.text(count)`) or wrap computed text in `derived(() => ...)`. (M28 evidence: tasks 03 and 10 rendered `() => String(count.get())` literally.)
- **Importing from `@streetui/dsl`** in app code — use `streetui` barrel.
- **Recompiling on each signal update** — `compile()` is called once; signals drive updates through the existing graph.
- **Re-creating the app description in event handlers** — event handlers should call `signal.set()` on state, not rebuild the description.

## Real API References

- [Components handbook](../../../docs/handbook/04-components.md)
- [Core concepts handbook](../../../docs/handbook/03-core-concepts.md)
- [DSL builders reference](references/dsl-builders.md)
- [Component lifecycle reference](references/lifecycle.md)
- Public exports: `streetui`, `component`, `page`, `section`, `compile`, `createRenderer`

## Related Skills

- streetui-getting-started
- streetui-reactivity
- streetui-styling