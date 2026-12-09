# DSL Builders Reference

## Page builders

All content methods are available on any container builder (`page`, `section`, `container`).

### Content builders

```typescript
page.heading(text: string | Signal<string>, { level: 1|2|3|4|5|6, id?, class?, style? })
page.text(value: string | Signal<string>, { id?, class?, style? })
page.button(label: string, { id?, disabled?, class?, style?, on?: { click: () => void } })
page.input({ bind: Signal<string>, id?, placeholder?, type?, class?, style?, on? })
page.textarea({ bind: Signal<string>, id?, placeholder?, rows?, class?, style? })
page.select({ bind: Signal<string>, options: SelectOption[], id?, class?, style? })
page.link(label: string, { href, id?, class?, style?, on? })
page.image({ src: string | Signal<string>, alt?, id?, class?, style? })
page.code(content: string, { id?, class?, style? })
```

### Container builders

```typescript
page.section(name: string, builder: (SectionBuilder) => void, { id?, class?, style? })
page.container(name: string, builder: (ContainerBuilder) => void, { id?, class?, style? })
```

### Conditional and list builders

```typescript
page.when(condition: Signal<boolean>, builder: (ContainerBuilder) => void)
page.list<T>(items: Signal<T[]>, itemBuilder: (item: Signal<T>, index: number) => void, { id?, class?, style? })
```

### Form builder

```typescript
page.form(form: Form<FormModel>, builder: (FormSectionBuilder) => void, { id?, class?, style? })
```

### Overlay builders

```typescript
page.dialog({ open: Signal<boolean>, builder: (ContainerBuilder) => void, { id?, class?, style? } })
page.popover({ open: Signal<boolean>, anchor: Element, builder: (ContainerBuilder) => void })
page.tooltip({ content: string | Signal<string>, anchor: Element, { id? } })
page.dropdown({ open: Signal<boolean>, builder: (ContainerBuilder) => void })
```

### Head and slot builders

```typescript
page.head(builder: (HeadBuilder) => void)  // <head> content (meta, title, link)
page.component(def, props, slotBuilder?)   // reusable component instance
page.routerOutlet({ router: Router })       // route content outlet
```

## DSL graph construction

**Important:** DSL construction is synchronous and idempotent. It runs once at description time (during `streetui.app()`). Reactive updates happen through signals — the description is not re-run when signals change.

```typescript
// CORRECT: reactive text via signal
const name = signal('Alice');
page.heading(name, { level: 1 });  // heading updates when name changes

// CORRECT: static content
page.heading('Static Title', { level: 1 });

// WRONG: calling signal.set() inside a builder callback
app.page('home', (page) => {
  // NEVER do this — setValue() should happen in event handlers, not setup
  name.set('Bob');  // ← avoid
  page.heading(name, { level: 1 });
});
```

## Component definition

```typescript
import { component } from 'streetui';

interface Props {
  title: Signal<string>;
  count: Signal<number>;
}

const CounterCard = component<Props>((props, ctx) => {
  // setup: runs once per instance at graph construction time
  const local = signal(0);

  ctx.onCleanup(() => { /* teardown logic */ });
  ctx.effect(() => { /* track props.count */ });

  return (content) => {
    // render: fills the component's container scope
    content.heading(props.title, { level: 2 });
    content.text(local.map(n => `Count: ${n}`));
    ctx.renderChildren(content);  // slot content
  };
}, { name: 'CounterCard' });
```

## Style on any node

```typescript
import { style, tokens } from 'streetui';

page.heading('Title', {
  level: 1,
  style: style({
    fontSize: '2rem',
    color: tokens.primary,
    [tokens.bands.md]: { fontSize: '3rem' },
  }),
});
```

## Binding events

```typescript
page.button('Click me', {
  on: {
    click: () => { count.update(n => n + 1); },
    mouseenter: () => { isHovered.set(true); },
    mouseleave: () => { isHovered.set(false); },
  },
});
```

## Signal binding

```typescript
// Two-way bind an input to a signal
page.input({ bind: mySignal });

// One-way bind any property to a signal
page.heading(mySignal, { level: 1 });
page.image({ src: imageUrlSignal, alt: 'Profile photo' });
```