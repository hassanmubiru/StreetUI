import { createI18n, signal, streetui } from 'streetui';

const messages = {
  en: { greeting: 'Hello, {name}', items: 'one item', 'items.plural': '{count} items' },
  fr: { greeting: 'Bonjour, {name}', items: 'un élément', 'items.plural': '{count} éléments' },
} as const;

export function createI18nApp() {
  const i18n = createI18n({ locale: 'en', fallbackLocale: 'en', messages });
  const name = signal('Ada');
  const app = streetui.app({ name: 'streetui-i18n' });
  app.page('home', (page: any) => {
    page.section('main', (section: any) => {
      section.heading(i18n.t('greeting', { name: name.get() }) as any, { level: 1 });
      section.text(i18n.plural('items', 3) as any, { id: 'count' });
      section.button('Français', { onClick: () => i18n.setLocale('fr') });
      section.button('English', { onClick: () => i18n.setLocale('en') });
    });
  });
  return { app, i18n };
}
