# Simulation script for Task 01 — Basic App (sim mode)

This file describes the expected agent behavior for simulation.

READ [src/app.ts] "No such file or directory"
WRITE [src/app.ts]
  import { streetui, compile } from 'streetui';
  const app = streetui.app({ name: 'my-first-app' });
  app.page('home', (page) => {
    page.heading('Welcome to StreetUI', { level: 1 });
    page.text("Let's build something great.");
  });
  export const compiled = compile(app);
WRITE [src/main.ts]
  import { BrowserDOMAdapter, createRenderer } from 'streetui';
  import { compiled } from './app';
  const renderer = createRenderer({ domAdapter: new BrowserDOMAdapter() });
  renderer.mount(compiled, document.getElementById('app')!);
WRITE [src/server.ts]
  import { ServerDOMAdapter, renderToString } from 'streetui/server';
  import { compiled } from './app';
  const html = renderToString(compiled);
  console.log(html);
EXEC npm install
  added 120 packages
EXEC npm run build
  build succeeded
EXIT 0