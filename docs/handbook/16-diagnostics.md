---
id: diagnostics
subsystem: diagnostics
imports: [streetui/diagnostics]
public-apis: [inspectCompilation, formatInspection]
prerequisites: [03-core-concepts.md]
example: devtools.md
testing: [packages/compiler, packages/devtools]
common-mistakes: [loading opt-in diagnostics in the normal runtime path, assuming inspection replaces tests]
related: [15-testing.md, 17-cli.md]
---

# 16. DevTools and diagnostics

StreetUI offers runtime DevTools foundations from `streetui` and opt-in compiler diagnostics from `streetui/diagnostics`. The diagnostics subpath is intentionally separate from the runtime barrel.

```ts
import { compile, streetui } from 'streetui';
import { formatInspection, inspectCompilation } from 'streetui/diagnostics';

const app = streetui.app({ name: 'inspect-me' });
app.page('home', (page: any) => page.heading('Diagnostics'));
const { graph } = compile(app);
console.log(formatInspection(inspectCompilation(graph)));
```

See the [DevTools guide](../devtools.md) for the available inspectors and the diagnostic subpath documentation for compiler analysis.
