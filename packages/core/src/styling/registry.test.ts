/**
 * M18 C1/C3 — token-variable catalog + missing-reference diagnostics.
 *
 * The catalog is deliberately independent of the rule entries: `reset()` clears
 * rules (test isolation) but the framework must still recognize its own token
 * surface, so a stylesheet that references a token it no longer declares can be
 * diagnosed instead of silently producing unstyled output.
 */
import { describe, expect, it, beforeEach } from 'vitest';
import { StyleRegistry, styleRegistry } from './registry.js';
import { createThemeTokens } from './tokens.js';

beforeEach(() => {
  styleRegistry.reset();
  styleRegistry.resetTokenCatalog();
});

describe('StyleRegistry token-variable catalog (M18 C1/C3)', () => {
  it('records the variables a token identity declares', () => {
    createThemeTokens({ light: { color: { bg: '#fff' }, space: { sm: 4 } } });
    expect(styleRegistry.tokenVariables).toContain('--color-bg');
    expect(styleRegistry.tokenVariables).toContain('--space-sm');
  });
  it('reports a known token referenced but not declared', () => {
    const r = new StyleRegistry();
    r.registerTokenVariables('t-x', ['--color-bg', '--space-sm']);
    // Only --space-sm is declared by this sheet.
    const sheet = ':root{--space-sm:4px}.s-a{color:var(--color-bg)}';
    expect(r.missingTokenReferences(sheet)).toEqual(['--color-bg']);
  });

  it('ignores application-owned variables that were never tokens', () => {
    const r = new StyleRegistry();
    r.registerTokenVariables('t-x', ['--color-bg']);
    const sheet = ':root{--color-bg:#fff}.s-a{color:var(--app-brand)}';
    expect(r.missingTokenReferences(sheet)).toEqual([]);
  });

  it('returns nothing when the sheet declares every referenced token', () => {
    const r = new StyleRegistry();
    r.registerTokenVariables('t-x', ['--color-bg']);
    expect(r.missingTokenReferences(':root{--color-bg:#fff}')).toEqual([]);
  });

  it('survives reset() so the token surface stays recognizable (C3)', () => {
    const r = new StyleRegistry();
    r.registerTokenVariables('t-x', ['--color-bg']);
    r.register('s-a', 'base', '.s-a{color:var(--color-bg)}');
    r.reset();
    expect(r.size).toBe(0);
    expect(r.tokenVariables).toContain('--color-bg');
    const sheet = '.s-a{color:var(--color-bg)}';
    expect(r.missingTokenReferences(sheet)).toEqual(['--color-bg']);
  });

  it('merges repeated registrations for the same identity idempotently', () => {
    const r = new StyleRegistry();
    r.registerTokenVariables('t-x', ['--a']);
    r.registerTokenVariables('t-x', ['--a', '--b']);
    expect(r.tokenVariables).toEqual(['--a', '--b']);
  });

  it('restores token CSS after reset when a new rule references it (C3)', () => {
    const t = createThemeTokens({ light: { color: { bg: '#fff' } } });
    // Reset clears the token declaration (and every rule), as test isolation does.
    styleRegistry.reset();
    // Application code still holds `t.ref.color.bg === 'var(--color-bg)'`, so the
    // next style() it registers references a token whose CSS was evicted.
    styleRegistry.register('s-uses-token', 'base', '.s-uses-token{color:var(--color-bg)}');

    const css = styleRegistry.serializeCSS(); // auto-restores the declaration

    expect(css).toContain(':root{--color-bg:#fff;}');
    expect(css).toContain('.s-uses-token{color:var(--color-bg)}');
    // Tokens serialize in the tokens band, before base rules (cascade is valid).
    expect(css.indexOf(':root{')).toBeLessThan(css.indexOf('.s-uses-token'));
    expect(styleRegistry.has(t.id)).toBe(true);
  });

  it('does not restore tokens no remaining rule references (empty stays empty)', () => {
    createThemeTokens({ light: { color: { bg: '#fff' } } });
    styleRegistry.reset();
    expect(styleRegistry.restoreReferencedTokenDeclarations()).toBe(0);
    expect(styleRegistry.serializeCSS()).toBe('');
  });

  it('does not restore tokens no remaining rule references (empty stays empty)', () => {
    createThemeTokens({ light: { color: { bg: '#fff' } } });
    styleRegistry.reset();
    expect(styleRegistry.restoreReferencedTokenDeclarations()).toBe(0);
    expect(styleRegistry.serializeCSS()).toBe('');
  });
});
