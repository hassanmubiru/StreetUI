/**
 * M17 Stage 1 — form control builders: graph shape.
 *
 * Verifies that `textarea()`, `select()`/`option()`, `choice()`/`radio()`, and
 * `label()` produce the expected graph node types, props, parent/child edges,
 * reactive bindings (`stateRefs` + `__signal__` handlers), and event handlers.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { resetIdCounter } from '@streetui/core';
import { signal } from '@streetui/state';
import { streetui } from './dsl.js';
import type { PageDSL } from './dsl-types.js';

beforeEach(() => resetIdCounter());

function build(buildPage: (page: PageDSL) => void) {
  resetIdCounter();
  const app = streetui.app({ name: 'controls' });
  app.page('home', buildPage);
  return app.graph;
}

describe('textarea()', () => {
  it('creates a textarea node with attributes', () => {
    const graph = build((page) => {
      page.textarea({
        id: 'bio',
        name: 'bio',
        placeholder: 'Tell us',
        rows: 4,
        cols: 40,
        required: true,
        maxLength: 280,
      });
    });
    const nodes = graph.findByType('textarea');
    expect(nodes).toHaveLength(1);
    const node = nodes[0]!;
    expect(node.getProp('name')).toBe('bio');
    expect(node.getProp('placeholder')).toBe('Tell us');
    expect(node.getProp('rows')).toBe(4);
    expect(node.getProp('cols')).toBe(40);
    expect(node.getProp('required')).toBe(true);
    expect(node.getProp('maxlength')).toBe(280);
  });

  it('binds a signal value and registers the state ref + handler', () => {
    const value = signal('hello');
    const graph = build((page) => page.textarea({ id: 'bio', value }));
    const node = graph.findByType('textarea')[0]!;
    expect(node.getProp('value')).toBe('hello');
    expect(node.stateRefs.some((r) => r.propKey === 'value')).toBe(true);
    const ref = node.stateRefs.find((r) => r.propKey === 'value')!;
    expect(graph.hasHandler(`__signal__${ref.signalId}`)).toBe(true);
  });

  it('registers a change handler when onChange is supplied', () => {
    const graph = build((page) => page.textarea({ id: 'bio', onChange: () => {} }));
    const node = graph.findByType('textarea')[0]!;
    expect(node.events.some((e) => e.type === 'change')).toBe(true);
    expect(graph.hasHandler(node.events[0]!.handlerKey)).toBe(true);
  });
});

describe('select() / option()', () => {
  it('creates a select node holding option children', () => {
    const graph = build((page) => {
      page.select(
        (select) => {
          select.option('Public', { value: 'public' });
          select.option('Private', { value: 'private' });
        },
        { id: 'visibility', name: 'visibility', required: true },
      );
    });
    const selects = graph.findByType('select');
    expect(selects).toHaveLength(1);
    const select = selects[0]!;
    expect(select.getProp('name')).toBe('visibility');
    expect(select.getProp('required')).toBe(true);
    expect(select.children).toHaveLength(2);
    expect(select.children.every((c) => c.type === 'option')).toBe(true);
    expect(select.children[0]!.getProp('value')).toBe('public');
    expect(select.children[0]!.getProp('label')).toBe('Public');
  });

  it('binds multiple + value and registers a change handler', () => {
    const value = signal<string[]>(['a']);
    const graph = build((page) => {
      page.select(
        (select) => {
          select.option('A', { value: 'a' });
          select.option('B', { value: 'b' });
        },
        { id: 'tags', multiple: true, value, onChange: () => {} },
      );
    });
    const select = graph.findByType('select')[0]!;
    expect(select.getProp('multiple')).toBe(true);
    expect(select.stateRefs.some((r) => r.propKey === 'value')).toBe(true);
    expect(select.events.some((e) => e.type === 'change')).toBe(true);
  });

  it('binds a reactive option label', () => {
    const label = signal('Live');
    const graph = build((page) => {
      page.select((select) => select.option(label, { value: 'x' }), { id: 's' });
    });
    const option = graph.findByType('option')[0]!;
    expect(option.getProp('label')).toBe('Live');
    expect(option.stateRefs.some((r) => r.propKey === 'label')).toBe(true);
  });
});

describe('choice() / radio()', () => {
  it('wraps a checkbox in a label with a text sibling', () => {
    const graph = build((page) => {
      page.choice('Email me', { id: 'notify-email', name: 'notifyEmail', value: 'yes' });
    });
    const labels = graph.findByType('label');
    expect(labels).toHaveLength(1);
    const label = labels[0]!;
    expect(label.getProp('id')).toBe('notify-email');
    const checkbox = graph.findByType('checkbox');
    expect(checkbox).toHaveLength(1);
    const input = checkbox[0]!;
    expect(input.parent).toBe(label);
    expect(input.getProp('inputType')).toBe('checkbox');
    expect(input.getProp('name')).toBe('notifyEmail');
    expect(input.getProp('value')).toBe('yes');
    // Visible label text is a text-node sibling inside the label.
    const text = label.children.find((c) => c.type === 'text')!;
    expect(text.getProp('text')).toBe('Email me');
  });

  it('creates a radio node', () => {
    const graph = build((page) => page.radio('Option A', { name: 'pick', value: 'a' }));
    const radios = graph.findByType('radio');
    expect(radios).toHaveLength(1);
    expect(radios[0]!.getProp('inputType')).toBe('radio');
  });

  it('binds checked and registers a change handler', () => {
    const checked = signal(false);
    const graph = build((page) =>
      page.choice('Agree', { id: 'agree', checked, onChange: () => {} }),
    );
    const input = graph.findByType('checkbox')[0]!;
    expect(input.stateRefs.some((r) => r.propKey === 'checked')).toBe(true);
    expect(input.events.some((e) => e.type === 'change')).toBe(true);
  });
});

describe('label()', () => {
  it('text form sets the text prop', () => {
    const graph = build((page) => page.label('Email', { for: 'email' }));
    const label = graph.findByType('label')[0]!;
    expect(label.getProp('text')).toBe('Email');
    expect(label.getProp('for')).toBe('email');
    expect(label.children).toHaveLength(0);
  });

  it('builder form appends child nodes instead of text', () => {
    const graph = build((page) => {
      page.label((l) => {
        l.text('Nested content');
      }, { id: 'wrap' });
    });
    const label = graph.findByType('label')[0]!;
    expect(label.getProp('text')).toBeUndefined();
    expect(label.children).toHaveLength(1);
    expect(label.children[0]!.type).toBe('text');
  });

  it('binds a reactive label text', () => {
    const text = signal('Live label');
    const graph = build((page) => page.label(text, { for: 'x' }));
    const label = graph.findByType('label')[0]!;
    expect(label.getProp('text')).toBe('Live label');
    expect(label.stateRefs.some((r) => r.propKey === 'text')).toBe(true);
  });
});
