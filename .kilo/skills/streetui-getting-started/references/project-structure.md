# Project Structure Reference

## Minimal app layout

```
src/
  app.ts          # Application description (streetui.app(), page() builders, compile())
  main.ts         # Client mount (createRenderer().mount(), BrowserDOMAdapter)
  server.ts       # SSR entry (renderToString(), ServerDOMAdapter)
```

## app.ts — what goes here

```typescript
import { streetui, compile } from 'streetui';

// Define the application tree
const app = streetui.app({ name: 'my-app' });

app.page('home', (page) => {
  page.heading('Welcome', { level: 1 });
});

app.page('about', (page) => {
  page.heading('About', { level: 1 });
  page.text('This is a StreetUI app.');
});

// ALWAYS compile before mounting
export const compiled = compile(app);
```

## main.ts — client entry

```typescript
import { BrowserDOMAdapter, createRenderer } from 'streetui';
import { compiled } from './app';

// Must run after DOM is ready
const renderer = createRenderer({ domAdapter: new BrowserDOMAdapter() });
renderer.mount(compiled, document.getElementById('app')!);
```

## server.ts — SSR entry

```typescript
import { ServerDOMAdapter, renderToString } from 'streetui/server';
import { compiled } from './app';

// Server renders and disposes — no live runtime
const html = renderToString(compiled);
console.log(html);
// HTML string is sent to the HTTP response
```

## Multi-page routing layout

For routing, add the router-outlet to your app description:

```typescript
const app = streetui.app({ name: 'routed-app' });

app.page('app', (page) => {
  page.section('nav', (s) => { /* nav links */ });
  page.routerOutlet({ router });  // rendered route replaces this
});
```

## Component files

For reusable components, create a `components/` directory:

```
src/
  app.ts
  main.ts
  components/
    UserCard.ts      # component<UserCardProps>(...)
    ProductList.ts
    Navigation.ts
```

Import and use in pages:

```typescript
import { UserCard } from './components/UserCard';

app.page('home', (page) => {
  page.section('users', (s) => {
    s.component('user-card', UserCard, { name: userName });
  });
});
```

## Testing layout

Tests live alongside source or in a `tests/` directory:

```
src/
  app.ts
tests/
  app.test.ts        # render() tests
  server.test.ts     # renderServerThenHydrate() tests
```

## dist/ — build output (generated)

```
dist/
  index.js           # Browser bundle
  index.js.map       # Source map
  server.js          # SSR bundle (if using SSR template)
  index.html         # HTML entry (if included)
```