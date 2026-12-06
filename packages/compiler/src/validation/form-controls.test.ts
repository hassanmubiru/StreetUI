/**
 * M17 Stage 1 — compiler diagnostics for the new form controls.
 *
 *   COMPILER_OPTION_NO_VALUE  (error) — an `option()` with no/empty value.
 *   COMPILER_SELECT_NO_OPTIONS (warn)  — a `select()` with zero option children.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { resetIdCounter } from '@streetui/core';
import { streetui } from '@streetui/dsl';
import { validateGraph } from './validator.js';

beforeEach(() => resetIdCounter());

function validate(build: (app: ReturnType<typeof streetui.app>) => void) {
  const app = streetui.app({ name: 'controls' });
  build(app);
  return validateGraph(app.graph);
}

describe('COMPILER_OPTION_NO_VALUE', () => {
  it('fires for an option with an empty value', () => {
    const dc = validate((app) => {
      app.page('home', (page) => {
        page.select((s) => s.option('Blank', { value: '' }), { id: 's' });
      });
    });
    const codes = dc.diagnostics.map((d) => d.code);
    expect(codes).toContain('COMPILER_OPTION_NO_VALUE');
  });

  it('does not fire for an option with a value', () => {
    const dc = validate((app) => {
      app.page('home', (page) => {
        page.select((s) => s.option('Ok', { value: 'ok' }), { id: 's' });
      });
    });
    const codes = dc.diagnostics.map((d) => d.code);
    expect(codes).not.toContain('COMPILER_OPTION_NO_VALUE');
  });
});

describe('COMPILER_SELECT_NO_OPTIONS', () => {
  it('fires for a select with no option children', () => {
    const dc = validate((app) => {
      app.page('home', (page) => {
        page.select(() => {}, { id: 's' });
      });
    });
    const warning = dc.diagnostics.find((d) => d.code === 'COMPILER_SELECT_NO_OPTIONS');
    expect(warning).toBeDefined();
    expect(warning?.severity).toBe('warning');
  });

  it('does not fire for a select with option children', () => {
    const dc = validate((app) => {
      app.page('home', (page) => {
        page.select((s) => s.option('A', { value: 'a' }), { id: 's' });
      });
    });
    const codes = dc.diagnostics.map((d) => d.code);
    expect(codes).not.toContain('COMPILER_SELECT_NO_OPTIONS');
  });
});
