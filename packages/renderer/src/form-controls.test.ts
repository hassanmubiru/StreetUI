/**
 * M17 Stage 1 — form controls: mount / SSR / hydration / reactivity / events /
 * FormData parity matrix.
 *
 * Mirrors the structure of `input-attributes.test.ts`. Registered node types are
 * `textarea`, `select`, `option`, `checkbox`, `radio`, `label` — all rendered
 * through the normal DSL → graph → renderer pipeline (no raw HTML).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { resetIdCounter } from '@streetui/core';
import { streetui, type PageDSL } from '@streetui/dsl';
import { signal } from '@streetui/state';
import { compile } from '@streetui/compiler';
import { BrowserDOMAdapter } from '@streetui/dom';
import { createRenderer } from './renderer.js';
import { renderToString } from './ssr.js';
import { createHydrationDiagnosticCollector } from './hydration-diagnostics.js';

beforeEach(() => resetIdCounter());

function buildPage(build: (page: PageDSL) => void): ReturnType<typeof compile> {
  resetIdCounter();
  const app = streetui.app({ name: 'controls' });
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

// ── Mount ────────────────────────────────────────────────────────────────────

describe('form controls — mount', () => {
  it('textarea renders a <textarea> with attributes and text content', () => {
    const { container } = mount((page) =>
      page.textarea({
        id: 'bio',
        name: 'bio',
        placeholder: 'Tell us',
        rows: 3,
        cols: 20,
        maxLength: 280,
        required: true,
        value: 'hello',
      }),
    );
    const el = container.querySelector('textarea') as HTMLTextAreaElement;
    expect(el).not.toBeNull();
    expect(el.getAttribute('name')).toBe('bio');
    expect(el.getAttribute('placeholder')).toBe('Tell us');
    expect(el.getAttribute('rows')).toBe('3');
    expect(el.getAttribute('cols')).toBe('20');
    expect(el.getAttribute('maxlength')).toBe('280');
    expect(el.hasAttribute('required')).toBe(true);
    expect(el.value).toBe('hello');
    expect(el.textContent).toBe('hello');
  });

  it('select renders option children with value attributes', () => {
    const { container } = mount((page) =>
      page.select(
        (select) => {
          select.option('Public', { value: 'public' });
          select.option('Private', { value: 'private' });
        },
        { id: 'vis', name: 'visibility', required: true },
      ),
    );
    const select = container.querySelector('select') as HTMLSelectElement;
    expect(select).not.toBeNull();
    expect(select.getAttribute('name')).toBe('visibility');
    expect(select.hasAttribute('required')).toBe(true);
    const options = container.querySelectorAll('option');
    expect(options.length).toBe(2);
    expect(options[0]!.getAttribute('value')).toBe('public');
    expect(options[0]!.textContent).toBe('Public');
  });

  it('select applies the bound value as the initial selection', () => {
    const { container } = mount((page) =>
      page.select(
        (select) => {
          select.option('A', { value: 'a' });
          select.option('B', { value: 'b' });
        },
        { id: 's', value: 'b' },
      ),
    );
    const select = container.querySelector('select') as HTMLSelectElement;
    expect(select.value).toBe('b');
    expect((container.querySelectorAll('option')[1] as HTMLOptionElement).selected).toBe(true);
  });

  it('select honours the multiple attribute', () => {
    const { container } = mount((page) =>
      page.select((s) => s.option('A', { value: 'a' }), { id: 's', multiple: true }),
    );
    expect((container.querySelector('select') as HTMLSelectElement).multiple).toBe(true);
  });

  it('choice() renders a label wrapping a checkbox and the visible label text', () => {
    const { container } = mount((page) =>
      page.choice('Email me', { id: 'wrap', name: 'notifyEmail', value: 'yes' }),
    );
    const label = container.querySelector('label') as HTMLLabelElement;
    expect(label).not.toBeNull();
    const input = label.querySelector('input') as HTMLInputElement;
    expect(input.type).toBe('checkbox');
    expect(input.getAttribute('name')).toBe('notifyEmail');
    expect(input.getAttribute('value')).toBe('yes');
    expect(label.textContent).toContain('Email me');
  });

  it('radio renders a radio input with static checked at first paint', () => {
    const { container } = mount((page) =>
      page.radio('Pick A', { id: 'r', name: 'pick', value: 'a', checked: true }),
    );
    const input = container.querySelector('input') as HTMLInputElement;
    expect(input.type).toBe('radio');
    expect(input.checked).toBe(true);
  });

  it('a statically disabled choice input is disabled at mount', () => {
    const { container } = mount((page) =>
      page.choice('No', { id: 'c', name: 'n', disabled: true }),
    );
    const input = container.querySelector('input') as HTMLInputElement;
    expect(input.disabled).toBe(true);
  });

  it('label renders text form with a for attribute', () => {
    const { container } = mount((page) => page.label('Email', { for: 'email' }));
    const label = container.querySelector('label') as HTMLLabelElement;
    expect(label.getAttribute('for')).toBe('email');
    expect(label.textContent).toBe('Email');
    expect(label.querySelector('span')).toBeNull();
  });

  it('label renders builder form children', () => {
    const { container } = mount((page) =>
      page.label((l) => {
        l.text('Wrapped');
      }, { id: 'wrap' }),
    );
    const label = container.querySelector('label') as HTMLLabelElement;
    expect(label.textContent).toBe('Wrapped');
  });
});

// ── SSR ──────────────────────────────────────────────────────────────────────

describe('form controls — server rendering', () => {
  it('<textarea> contains its value as TEXT, never value="…"', () => {
    const html = renderHtml((page) => page.textarea({ id: 'bio', name: 'bio', value: 'dear diary' }));
    expect(html).toContain('<textarea');
    expect(html).toContain('dear diary');
    // The value must NOT be reflected as a value attribute on a textarea.
    expect(html).not.toMatch(/<textarea[^>]*value="/);
  });

  it('serializes <option value> and does not need a value attribute on <select>', () => {
    const html = renderHtml((page) =>
      page.select(
        (s) => {
          s.option('One', { value: '1' });
          s.option('Two', { value: '2', selected: true });
        },
        { id: 's', name: 'pick', value: '2' },
      ),
    );
    expect(html).toContain('value="1"');
    expect(html).toContain('value="2"');
    // `selected` serializes bare (boolean).
    expect(html).toMatch(/<option[^>]*selected/);
  });

  it('never reflects a value attribute onto <select> (it is a JS property)', () => {
    const html = renderHtml((page) =>
      page.select(
        (s) => {
          s.option('One', { value: '1' });
          s.option('Two', { value: '2' });
        },
        { id: 's', name: 'pick', value: '2' },
      ),
    );
    expect(html).not.toMatch(/<select[^>]*value="/);
    expect(html).toMatch(/<option value="2" selected>Two<\/option>/);
  });

  it('marks the bound option selected even when the value is reactive', () => {
    const value = signal('b');
    const html = renderHtml((page) =>
      page.select(
        (s) => {
          s.option('A', { value: 'a' });
          s.option('B', { value: 'b' });
        },
        { id: 's', value },
      ),
    );
    expect(html).not.toMatch(/<select[^>]*value="/);
    expect(html).toMatch(/<option value="b" selected>B<\/option>/);
  });

  it('serializes static checked bare on a checkbox', () => {
    const html = renderHtml((page) =>
      page.choice('Agree', { id: 'agree', name: 'agree', checked: true }),
    );
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('checked');
  });

  it('serializes <label for>', () => {
    const html = renderHtml((page) => page.label('Email', { for: 'email' }));
    expect(html).toContain('<label');
    expect(html).toContain('for="email"');
  });
});

// ── Hydration ────────────────────────────────────────────────────────────────

describe('form controls — hydration', () => {
  function prepare(build: (page: PageDSL) => void) {
    const html = renderHtml(build);
    const container = document.createElement('div');
    container.innerHTML = html;
    return { container, html };
  }

  function hydrateInto(container: HTMLDivElement, build: (page: PageDSL) => void) {
    resetIdCounter();
    const app = streetui.app({ name: 'controls' });
    app.page('home', (page) => build(page));
    const collector = createHydrationDiagnosticCollector();
    const renderer = createRenderer({
      domAdapter: new BrowserDOMAdapter(),
      hydrationDiagnostics: collector.sink,
    });
    return { handle: renderer.hydrate(compile(app), container), collector };
  }

  it('adopts textarea/select/option/checkbox/label without diagnostics', () => {
    const build = (page: PageDSL): void => {
      page.label('Profile', { for: 'bio' });
      page.textarea({ id: 'bio', name: 'bio', value: 'seeded' });
      page.select(
        (s) => {
          s.option('A', { value: 'a' });
          s.option('B', { value: 'b' });
        },
        { id: 's', name: 's', value: 'a' },
      );
      page.choice('Notify', { id: 'n', name: 'notify', checked: true });
    };
    const { container } = prepare(build);

    const textareaBefore = container.querySelector('textarea');
    const selectBefore = container.querySelector('select');
    const checkboxBefore = container.querySelector('input');
    const labelBefore = container.querySelector('label');

    const { collector } = hydrateInto(container, build);

    // Node identity preserved — adopted, not recreated.
    expect(container.querySelector('textarea')).toBe(textareaBefore);
    expect(container.querySelector('select')).toBe(selectBefore);
    expect(container.querySelector('label')).toBe(labelBefore);
    expect(container.querySelector('input')).not.toBeNull();
    expect(container.querySelector('input')).toBe(checkboxBefore);
    // Live properties correct after hydration.
    expect((textareaBefore as HTMLTextAreaElement).value).toBe('seeded');
    expect((selectBefore as HTMLSelectElement).value).toBe('a');
    expect((checkboxBefore as HTMLInputElement).checked).toBe(true);
    // Zero hydration mismatches.
    expect(collector.diagnostics).toHaveLength(0);
  });

  it('re-asserts the live textarea value from a bound signal', () => {
    const value = signal('seeded');
    const build = (page: PageDSL): void => {
      page.textarea({ id: 'bio', value });
    };
    const { container } = prepare(build);
    hydrateInto(container, build);
    const el = container.querySelector('textarea') as HTMLTextAreaElement;
    expect(el.value).toBe('seeded');
    value.set('changed');
    expect(el.value).toBe('changed');
    expect(el.textContent).toBe('changed');
  });
});

// ── Reactivity ───────────────────────────────────────────────────────────────

describe('form controls — reactivity', () => {
  it('updates a bound textarea value in place', () => {
    const value = signal('one');
    const { container } = mount((page) => page.textarea({ id: 'bio', value }));
    const el = container.querySelector('textarea') as HTMLTextAreaElement;
    value.set('two');
    expect(el.value).toBe('two');
  });

  it('updates a bound checkbox checked in place', () => {
    const checked = signal(false);
    const { container } = mount((page) => page.choice('Agree', { id: 'a', checked }));
    const el = container.querySelector('input') as HTMLInputElement;
    expect(el.checked).toBe(false);
    checked.set(true);
    expect(el.checked).toBe(true);
  });

  it('updates a bound option label in place', () => {
    const label = signal('First');
    const { container } = mount((page) =>
      page.select((s) => {
        s.option(label, { value: 'a' });
        s.option('Second', { value: 'b' });
      }, { id: 's' }),
    );
    const option = container.querySelector('option') as HTMLOptionElement;
    expect(option.textContent).toBe('First');
    label.set('Renamed');
    expect(option.textContent).toBe('Renamed');
    // Only that option changed.
    expect((container.querySelectorAll('option')[1] as HTMLOptionElement).textContent).toBe('Second');
  });
});

// ── Events ───────────────────────────────────────────────────────────────────

describe('form controls — events', () => {
  it('checkbox change delivers a boolean', () => {
    const seen: boolean[] = [];
    const { container } = mount((page) =>
      page.choice('Agree', { id: 'a', name: 'agree', onChange: (v) => seen.push(v) }),
    );
    const el = container.querySelector('input') as HTMLInputElement;
    el.checked = true;
    el.dispatchEvent(new Event('change'));
    expect(seen).toEqual([true]);
  });

  it('radio change delivers a boolean', () => {
    const seen: boolean[] = [];
    const { container } = mount((page) =>
      page.radio('Pick', { id: 'r', name: 'pick', onChange: (v) => seen.push(v) }),
    );
    const el = container.querySelector('input') as HTMLInputElement;
    el.checked = true;
    el.dispatchEvent(new Event('change'));
    expect(seen).toEqual([true]);
  });

  it('select change delivers a string', () => {
    const seen: Array<string | string[]> = [];
    const { container } = mount((page) =>
      page.select(
        (s) => {
          s.option('A', { value: 'a' });
          s.option('B', { value: 'b' });
        },
        { id: 's', name: 's', onChange: (v) => seen.push(v) },
      ),
    );
    const el = container.querySelector('select') as HTMLSelectElement;
    el.value = 'b';
    el.dispatchEvent(new Event('change'));
    expect(seen).toEqual(['b']);
  });

  it('multiple select change delivers a string[]', () => {
    const seen: Array<string | string[]> = [];
    const { container } = mount((page) =>
      page.select(
        (s) => {
          s.option('A', { value: 'a' });
          s.option('B', { value: 'b' });
        },
        { id: 's', name: 's', multiple: true, onChange: (v) => seen.push(v) },
      ),
    );
    const el = container.querySelector('select') as HTMLSelectElement;
    (el.options[0] as HTMLOptionElement).selected = true;
    (el.options[1] as HTMLOptionElement).selected = true;
    el.dispatchEvent(new Event('change'));
    expect(seen).toEqual([['a', 'b']]);
  });

  it('input() still delivers a string (unchanged contract)', () => {
    const seen: string[] = [];
    const { container } = mount((page) =>
      page.input({ id: 'email', onChange: (v: string) => seen.push(v) }),
    );
    const el = container.querySelector('input') as HTMLInputElement;
    el.value = 'typed';
    el.dispatchEvent(new Event('change'));
    expect(seen).toEqual(['typed']);
  });
});

// ── FormData ─────────────────────────────────────────────────────────────────

describe('form controls — native FormData', () => {
  it('named controls produce the expected entries (checkbox only when checked)', () => {
    const { container } = mount((page) => {
      page.form('f', (form) => {
        form.textarea({ id: 'bio', name: 'bio', value: 'about me' });
        form.select(
          (s) => {
            s.option('Public', { value: 'public' });
            s.option('Private', { value: 'private' });
          },
          { id: 'vis', name: 'visibility', value: 'private' },
        );
        form.choice('Email', { id: 'ne', name: 'notifyEmail', value: 'email', checked: true });
        form.choice('Digest', { id: 'nd', name: 'notifyDigest', value: 'digest', checked: false });
      });
    });
    const form = container.querySelector('form') as HTMLFormElement;
    const data = new FormData(form);
    expect(data.get('bio')).toBe('about me');
    expect(data.get('visibility')).toBe('private');
    expect(data.get('notifyEmail')).toBe('email');
    // Unchecked checkbox is not submitted.
    expect(data.get('notifyDigest')).toBeNull();
  });
});
