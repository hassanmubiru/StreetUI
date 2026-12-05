/**
 * Input attribute passthrough (M16).
 *
 * Two things are proven here:
 *   1. `name` / `required` / `autocomplete` / `min` / `max` / `step` / `inputmode`
 *      reach the DOM on mount, in SSR, and survive hydration — so a field can
 *      participate in native `FormData`, autofill and constraint validation.
 *   2. A statically `disabled` input is disabled on FIRST PAINT. It used to be
 *      skipped by `applyNodeProps` (SKIP_PROP_KEYS) and never read by the input
 *      mount branch, so it rendered enabled until a bound signal next changed.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { resetIdCounter } from '@streetui/core';
import { streetui, type PageDSL } from '@streetui/dsl';
import { compile } from '@streetui/compiler';
import { BrowserDOMAdapter } from '@streetui/dom';
import { createRenderer } from './renderer.js';
import { renderToString } from './ssr.js';

beforeEach(() => resetIdCounter());

function buildPage(build: (page: PageDSL) => void): ReturnType<typeof compile> {
  resetIdCounter();
  const app = streetui.app({ name: 'input-attrs' });
  app.page('home', (page) => build(page));
  return compile(app);
}

function mount(build: (page: PageDSL) => void) {
  const compiled = buildPage(build);
  const container = document.createElement('div');
  const renderer = createRenderer({ domAdapter: new BrowserDOMAdapter() });
  const handle = renderer.mount(compiled, container);
  return { container, handle };
}

function renderHtml(build: (page: PageDSL) => void): string {
  return renderToString(buildPage(build));
}

describe('input attributes — mount', () => {
  it('applies name and autocomplete to the DOM element', () => {
    const { container } = mount((page) =>
      page.input({ id: 'email', name: 'email', autoComplete: 'email' }),
    );
    const el = container.querySelector('input');
    expect(el?.getAttribute('name')).toBe('email');
    expect(el?.getAttribute('autocomplete')).toBe('email');
  });

  it('applies min/max/step/inputmode for a number field', () => {
    const { container } = mount((page) =>
      page.input({
        id: 'qty',
        type: 'number',
        min: 1,
        max: 10,
        step: 2,
        inputMode: 'numeric',
      }),
    );
    const el = container.querySelector('input');
    expect(el?.getAttribute('min')).toBe('1');
    expect(el?.getAttribute('max')).toBe('10');
    expect(el?.getAttribute('step')).toBe('2');
    expect(el?.getAttribute('inputmode')).toBe('numeric');
  });

  it('applies required as a boolean attribute', () => {
    const { container } = mount((page) => page.input({ id: 'name', required: true }));
    const el = container.querySelector('input') as HTMLInputElement;
    expect(el.hasAttribute('required')).toBe(true);
    expect(el.required).toBe(true);
  });

  it('does not emit optional attributes that were not supplied', () => {
    const { container } = mount((page) => page.input({ id: 'plain' }));
    const el = container.querySelector('input');
    expect(el?.hasAttribute('name')).toBe(false);
    expect(el?.hasAttribute('required')).toBe(false);
    expect(el?.hasAttribute('autocomplete')).toBe(false);
    expect(el?.hasAttribute('min')).toBe(false);
    expect(el?.hasAttribute('max')).toBe(false);
    expect(el?.hasAttribute('step')).toBe(false);
    expect(el?.hasAttribute('inputmode')).toBe(false);
  });

  it('participates in native FormData through its name', () => {
    const { container } = mount((page) => {
      page.form('f', (form) => {
        form.input({ id: 'email', name: 'email', value: 'ada@example.com' });
        form.input({ id: 'nickname', name: 'nickname', value: 'ada' });
        form.input({ id: 'unused' });
      });
    });
    const form = container.querySelector('form') as HTMLFormElement;
    expect(form).not.toBeNull();
    const data = new FormData(form);
    expect(data.get('email')).toBe('ada@example.com');
    expect(data.get('nickname')).toBe('ada');
    // The unnamed input is not filed under anything.
    expect([...data.keys()].length).toBe(2);
  });
});

describe('input attributes — static disabled (regression)', () => {
  it('a statically disabled input is disabled at mount', () => {
    const { container } = mount((page) => page.input({ id: 'locked', disabled: true }));
    const el = container.querySelector('input') as HTMLInputElement;
    expect(el.hasAttribute('disabled')).toBe(true);
    expect(el.disabled).toBe(true);
  });

  it('an enabled input is not disabled', () => {
    const { container } = mount((page) => page.input({ id: 'open', disabled: false }));
    const el = container.querySelector('input') as HTMLInputElement;
    expect(el.hasAttribute('disabled')).toBe(false);
    expect(el.disabled).toBe(false);
  });
});

describe('input attributes — server rendering', () => {
  it('serializes name, required and constraint attributes', () => {
    const html = renderHtml((page) =>
      page.input({
        id: 'email',
        name: 'email',
        type: 'email',
        required: true,
        autoComplete: 'email',
        min: 1,
        max: 99,
        step: 1,
        inputMode: 'email',
      }),
    );
    expect(html).toContain('name="email"');
    expect(html).toContain('autocomplete="email"');
    expect(html).toContain('min="1"');
    expect(html).toContain('max="99"');
    expect(html).toContain('step="1"');
    expect(html).toContain('inputmode="email"');
    // Boolean attribute serializes bare.
    expect(html).toContain('required');
  });

  it('serializes a statically disabled input as disabled', () => {
    const html = renderHtml((page) => page.input({ id: 'locked', disabled: true }));
    expect(html).toContain('disabled');
  });

  it('leaves the application root name out of the markup', () => {
    // The root application node carries a `name` prop (`graph.ts` seeds
    // `props: { name: options.name }`). It maps onto the synthetic SSR container
    // and the root mount branch returns before `applyNodeProps`, so the value
    // must never reach the serialized body. Assert on a distinctive name that
    // would only appear if that early return ever regressed.
    const appName = 'root-name-must-not-leak';
    resetIdCounter();
    const app = streetui.app({ name: appName });
    app.page('home', (page) => page.input({ id: 'email', name: 'email' }));
    const html = renderToString(compile(app));
    expect(html).toContain('name="email"');
    expect(html).not.toContain(appName);
  });

  it('does not write the application root name onto the mount container', () => {
    // Removing 'name' from SKIP_PROP_KEYS made `name` a pass-through prop for
    // every node type. The application root maps onto the caller's container
    // element in the browser, so a leak would be observable right here.
    const appName = 'root-name-must-not-leak';
    resetIdCounter();
    const app = streetui.app({ name: appName });
    app.page('home', (page) => page.input({ id: 'email', name: 'email' }));
    const container = document.createElement('div');
    const renderer = createRenderer({ domAdapter: new BrowserDOMAdapter() });
    renderer.mount(compile(app), container);
    expect(container.hasAttribute('name')).toBe(false);
    expect(container.querySelector('input')?.getAttribute('name')).toBe('email');
  });
});

describe('input attributes — hydration', () => {
  it('adopts server markup with the attributes intact', () => {
    const build = (page: PageDSL): void => {
      page.input({
        id: 'email',
        name: 'email',
        type: 'email',
        required: true,
        autoComplete: 'email',
      });
    };
    const serverHtml = renderHtml(build);
    const container = document.createElement('div');
    container.innerHTML = serverHtml;
    const before = container.querySelector('input');

    resetIdCounter();
    const clientApp = streetui.app({ name: 'input-attrs' });
    clientApp.page('home', (page) => build(page));
    const renderer = createRenderer({ domAdapter: new BrowserDOMAdapter() });
    renderer.hydrate(compile(clientApp), container);

    const after = container.querySelector('input');
    expect(after).toBe(before); // adopted, not recreated
    expect(after?.getAttribute('name')).toBe('email');
    expect(after?.getAttribute('autocomplete')).toBe('email');
    expect(after?.hasAttribute('required')).toBe(true);
    expect(container.querySelectorAll('input').length).toBe(1);
  });
});
