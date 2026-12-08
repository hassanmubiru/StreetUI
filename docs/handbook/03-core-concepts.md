---
id: core-concepts
subsystem: architecture
imports: [streetui]
public-apis: [streetui, compile, createRenderer, BrowserDOMAdapter]
prerequisites: [02-installation.md]
example: getting-started.md
testing: [examples/basic-app]
common-mistakes: [expecting DSL construction to create DOM, recompiling on each signal update]
related: [04-components.md, 05-reactivity.md, 13-ssr.md]
---

# 3. Core concepts

A typical client application follows four separate stages:

1. **Describe:** `streetui.app(...)` and its page builders construct a semantic application description.
2. **Compile:** `compile(app)` produces a compiled graph.
3. **Mount:** `createRenderer({ domAdapter: new BrowserDOMAdapter() })` mounts that graph into a container.
4. **Update:** signals update bound DOM properties without rebuilding the description.

```ts
import { BrowserDOMAdapter, compile, createRenderer, streetui } from 'streetui';

const app = streetui.app({ name: 'hello' });
app.page('home', (page: any) => page.section('main', (section: any) => {
  section.heading('Hello, StreetUI', { level: 1 });
}));
const compiled = compile(app);
const renderer = createRenderer({ domAdapter: new BrowserDOMAdapter() });
renderer.mount(compiled, document.getElementById('app')!);
```

Keep construction and rendering distinct. Reactive changes happen after mount and should be represented by signal values, not by rerunning the whole application setup. The compiler and graph are described in [Architecture](../architecture.md).
