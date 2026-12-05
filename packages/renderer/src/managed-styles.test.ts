/**
 * M18 C1 — renderer-managed stylesheet lifecycle.
 *
 * The first test is the failing-first reproduction: a client-only mount must
 * not require an application-specific style injector for token CSS to exist.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createThemeTokens,
  resetIdCounter,
  style,
  styleRegistry,
  type DiagnosticSink,
} from '@streetui/core';
import { streetui } from '@streetui/dsl';
import { compile, type CompiledApplication } from '@streetui/compiler';
import { createRenderer } from './renderer.js';
import { renderStyles } from './styles.js';

function tokenApp(className: string): CompiledApplication {
  resetIdCounter();
  const app = streetui.app({ name: 'managed-styles' });
  app.page('home', (page) => {
    page.text('Token consumer', { id: 'token-consumer', class: className });
  });
  return compile(app);
}

function newContainer(): Element {
  const container = document.createElement('div');
  document.body.appendChild(container);
  return container;
}

function managedSheets(): NodeListOf<Element> {
  return document.head.querySelectorAll('style[data-streetui-css]');
}

beforeEach(() => {
  styleRegistry.reset();
  styleRegistry.resetTokenCatalog();
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

describe('M18 C1 — renderer-managed styles', () => {
  it('installs token CSS for a fresh mount without an application installer', () => {
    createThemeTokens({ light: { color: { bg: '#fff' } } });
    const className = style({ color: 'var(--color-bg)' });

    createRenderer().mount(tokenApp(className), newContainer());

    const sheets = managedSheets();
    expect(sheets).toHaveLength(1);
    expect(sheets[0]?.textContent).toContain('--color-bg:#fff');
    expect(sheets[0]?.textContent).toContain(`.${className}{color:var(--color-bg);}`);
  });

  it('shares one managed block across repeated mounts and picks up new rules', () => {
    createThemeTokens({ light: { color: { bg: '#fff' } } });
    const first = style({ color: 'var(--color-bg)' });
    createRenderer().mount(tokenApp(first), newContainer());

    const second = style({ color: '#010101' });
    createRenderer().mount(tokenApp(second), newContainer());

    const sheets = managedSheets();
    expect(sheets).toHaveLength(1);
    expect(sheets[0]?.textContent).toContain(first);
    expect(sheets[0]?.textContent).toContain(second);
  });

  it('creates no block when the registry holds nothing', () => {
    const app = compile(streetui.app({ name: 'empty' }));
    createRenderer().mount(app, newContainer());
    expect(managedSheets()).toHaveLength(0);
  });

  it('adopts a server-emitted block on hydrate without duplicating it', () => {
    createThemeTokens({ light: { color: { bg: '#fff' } } });
    const className = style({ color: 'var(--color-bg)' });

    // Server pass: emit the block, then start over with an empty client registry.
    document.head.innerHTML = renderStyles();
    styleRegistry.reset();

    const container = newContainer();
    container.innerHTML =
      `<div id="token-consumer" class="${className}">Token consumer</div>`;
    createRenderer().hydrate(tokenApp(className), container);

    const sheets = managedSheets();
    expect(sheets).toHaveLength(1);
    expect(sheets[0]?.textContent).toContain('--color-bg:#fff');
    expect(styleRegistry.adopted).toBe(true);
  });

  it('stays out of <head> when managedStyles is false', () => {
    createThemeTokens({ light: { color: { bg: '#fff' } } });
    const className = style({ color: 'var(--color-bg)' });
    createRenderer({ managedStyles: false }).mount(tokenApp(className), newContainer());
    expect(managedSheets()).toHaveLength(0);
  });

  it('reports undeclared token references through styleDiagnostics', () => {
    const warnings: string[] = [];
    const sink: DiagnosticSink = { warn: (message) => warnings.push(message) };

    // A known token surface with NO declaration CSS on record: nothing can be
    // restored, so the renderer must diagnose the dangling reference.
    styleRegistry.resetTokenCatalog();
    styleRegistry.registerTokenVariables('t-orphan', ['--brand-orphan']);
    const className = style({ color: 'var(--brand-orphan)' });

    createRenderer({ styleDiagnostics: sink }).mount(tokenApp(className), newContainer());

    expect(warnings.some((w) => w.includes('--brand-orphan'))).toBe(true);
  });

  it('restores reset-cleared token CSS instead of reporting it (C3)', () => {
    const warnings: string[] = [];
    const sink: DiagnosticSink = { warn: (message) => warnings.push(message) };

    const tokens = createThemeTokens({ light: { color: { bg: '#fff' } } });
    styleRegistry.reset(); // clears the token CSS; `tokens.ref` still holds var(--color-bg)

    // The app registers a rule from the surviving ref AFTER the reset.
    const className = style({ color: tokens.ref.color.bg });

    createRenderer({ styleDiagnostics: sink }).mount(tokenApp(className), newContainer());

    const sheet = managedSheets()[0]?.textContent ?? '';
    expect(sheet).toContain(':root{--color-bg:#fff;}');
    expect(sheet).toContain(`.${className}{color:var(--color-bg);}`);
    expect(warnings).toEqual([]);
  });

  it('never flags application-owned variables that are not framework tokens', () => {
    const warnings: string[] = [];
    const sink: DiagnosticSink = { warn: (message) => warnings.push(message) };

    const className = style({ color: 'var(--app-brand)' });
    createRenderer({ styleDiagnostics: sink }).mount(tokenApp(className), newContainer());

    expect(warnings).toEqual([]);
  });
});
