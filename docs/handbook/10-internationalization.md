---
id: internationalization
subsystem: localization
imports: [streetui]
public-apis: [createI18n, MessageMap, I18nConfig]
prerequisites: [05-reactivity.md]
example: integration.md
testing: [packages/i18n]
common-mistakes: [using different initial server and client locales, assuming missing keys throw]
related: [09-context.md, 13-ssr.md, 14-hydration.md]
---

# 10. Internationalization

`createI18n()` provides typed messages, a reactive active locale, interpolation, fallback locale lookup, and pluralization through `Intl.PluralRules`.

```ts
import { createI18n } from 'streetui';

const i18n = createI18n({
  locale: 'en',
  fallbackLocale: 'en',
  messages: {
    en: { greeting: 'Hello, {name}' },
    fr: { greeting: 'Bonjour, {name}' },
  },
});
const greeting = i18n.t('greeting', { name: 'Ada' });
```

`t()` returns a reactive signal; `translate()` performs a one-shot read. Missing keys resolve to the key itself unless the fallback locale defines it. For SSR and hydration, initialize the client with the same locale used to render the server HTML to keep output deterministic.
