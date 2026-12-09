---
name: streetui-getting-started
description: Teach agents to create StreetUI applications using the official CLI, understand project structure, and run dev/build/preview workflows. Triggers when user asks to create a new StreetUI app, start a project, install dependencies, or run the dev server.
---

# StreetUI — Getting Started

## When This Skill Applies

- User says "create a StreetUI app", "new project", "start developing"
- User asks how to install or set up StreetUI
- User asks about CLI commands (`dev`, `build`, `preview`, `start`)
- User asks about project structure or entry point

## Key Concepts

StreetUI is a TypeScript UI framework that uses a **semantic builder DSL** — NOT JSX. Components are described with typed builder functions, compiled once, then mounted. Signal-based reactivity updates DOM properties directly without a virtual DOM diff.

## Ground Rules

- **Always** import from `streetui` (or `streetui/server`, `streetui/testing`, `streetui/diagnostics` for specialized subpaths). **Never** import from `@streetui/*` internal packages.
- StreetUI uses a semantic builder DSL, **NOT JSX**. Never suggest JSX syntax.
- The CLI (`@streetui/cli`) is a project-level tool; it is installed by generated projects and run via `npm run dev`, `npm run build`, etc.
- Node.js 18+ is required.

## Step-by-Step

### 1. Create a new project

```sh
npm create streetui@latest my-app
cd my-app
npm install
```

Or for an existing Node project:
```sh
npm install streetui
```

### 2. Project structure

A generated project looks like:
```
my-app/
  src/
    app.ts          # Application entry — streetui.app() + compile()
    main.ts         # Mount point — createRenderer().mount()
    server.ts       # SSR entry — renderToString(compile(app))
  streetui.config.ts  # Framework config (optional)
  package.json
  tsconfig.json
```

### 3. Application entry point (`src/app.ts`)

```typescript
import { streetui, compile } from 'streetui';

const app = streetui.app({ name: 'my-app' });
app.page('home', (page) => {
  page.heading('Hello, StreetUI', { level: 1 });
  page.text('Welcome to my first StreetUI app.');
});
export const compiled = compile(app);
```

### 4. Mount (`src/main.ts`)

```typescript
import { BrowserDOMAdapter, createRenderer } from 'streetui';
import { compiled } from './app';

const renderer = createRenderer({ domAdapter: new BrowserDOMAdapter() });
renderer.mount(compiled, document.getElementById('app')!);
```

### 5. SSR entry (`src/server.ts`)

```typescript
import { ServerDOMAdapter, renderToString } from 'streetui/server';
import { compiled } from './app';

const html = renderToString(compiled);
console.log(html);
```

### 6. Run commands

```sh
npm run dev      # Start dev server with HMR
npm run build    # Production build
npm run preview  # Preview production build
npm run start    # Start production server
```

## Common Mistakes

- Using JSX: StreetUI uses `page.heading()`, `section.button()`, etc. — not `<Heading />` or `<div>` elements.
- Importing from `@streetui/renderer` or `@streetui/core` in application code — use the `streetui` barrel instead.
- Forgetting `compile()` between `streetui.app()` and `createRenderer().mount()`.
- Calling `createRenderer().mount()` before the DOM is ready (ensure `#app` exists or use a defer).

## Real API References

- [Installation handbook](../../../docs/handbook/02-installation.md)
- [Core concepts handbook](../../../docs/handbook/03-core-concepts.md)
- [CLI handbook](../../../docs/handbook/17-cli.md)
- [Basic example](../../../examples/basic-app/)
- Public exports: `streetui`, `compile`, `createRenderer`, `BrowserDOMAdapter` (`streetui`)

## Related Skills

- streetui-components
- streetui-reactivity
- streetui-styling