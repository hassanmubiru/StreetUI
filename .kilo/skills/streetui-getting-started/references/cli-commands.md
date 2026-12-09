# CLI Commands Reference

## create-streetui

```sh
npm create streetui@latest [project-name]
```

Creates a new StreetUI project scaffold. Prompts for template selection if no name given.

## Project CLI (`npm run dev/build/preview/start`)

After project creation, these scripts are available:

| Command | Description |
|---|---|
| `npm run dev` | Start dev server with HMR (hot module replacement) |
| `npm run build` | Production build (minified, tree-shaken) |
| `npm run preview` | Preview the production build locally |
| `npm run start` | Start the production server |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm run test` | Run unit/integration tests via Vitest |
| `streetui doctor` | Diagnose common environment issues |

## streetui.config.ts

Optional configuration file in project root:

```typescript
import { defineConfig } from 'streetui';

export default defineConfig({
  name: 'my-app',
  // output: 'dist',       // default
  // target: 'es2022',    // default
  // baseUrl: './',       // default
});
```

## Templates

Available via `npm create streetui@latest -- --template <name>`:

| Template | Use case |
|---|---|
| `basic` | Minimal StreetUI app (recommended starting point) |
| `routing` | App with multi-page routing |
| `data-fetching` | App with data loading patterns |
| `forms` | App with form validation |
| `counter` | Simple counter example |
| `ssr` | Server-side rendering with hydration |
| `todo` | Todo list app |
| `interactive` | Signals + user interaction |
| `signals` | Reactive state patterns |
| `components` | Component composition patterns |

## Directory structure

```
my-app/
├── src/
│   ├── app.ts          # Application description + compile()
│   ├── main.ts         # Client mount (createRenderer().mount())
│   ├── server.ts      # SSR entry (renderToString())
│   └── components/    # Optional component files
├── public/             # Static assets (copied to dist/)
├── dist/              # Build output
├── streetui.config.ts # Optional framework config
├── package.json
└── tsconfig.json
```

## doctor

```sh
npx streetui doctor
```

Checks:
- Node.js version (>=18)
- TypeScript installation
- Package manager compatibility
- Common misconfigurations