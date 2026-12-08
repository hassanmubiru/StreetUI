---
id: context
subsystem: dependency-scope
imports: [streetui]
public-apis: [createContext]
prerequisites: [04-components.md]
example: integration.md
testing: [packages/context]
common-mistakes: [expecting asynchronous provider scope, using context when a direct parameter is clearer]
related: [04-components.md, 05-reactivity.md]
---

# 9. Context

`createContext(defaultValue)` creates a typed context with `provide(value, run)`, `consume()`, and `hasProvider()`. Providers scope values synchronously while the nested DSL builders execute; the nearest active provider wins, and the default is returned when there is no provider.

```ts
import { createContext } from 'streetui';

const Locale = createContext('en', 'locale');
const label = Locale.provide('fr', () => Locale.consume());
```

Context does not create a second reactive system. To provide a value that changes, provide a signal and let the consuming UI subscribe to that signal. Provider scope does not cross an `await` boundary. See `packages/context/README.md` for package-level details.
