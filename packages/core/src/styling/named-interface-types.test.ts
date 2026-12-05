/**
 * M18 C7 — `createThemeTokens` accepts a named interface, no index signature.
 *
 * COMPILE-TIME assertion: if the generic regresses to `L extends TokenTree`
 * (an index-signature constraint), the interface below stops compiling and
 * `tsc --noEmit` fails.
 */
import { beforeEach, describe, it, expect } from 'vitest';
import { createThemeTokens } from './tokens.js';
import { styleRegistry } from './registry.js';

interface BrandTokens {
  color: { bg: string; fg: string };
  space: { sm: number };
}

const brand = createThemeTokens<BrandTokens>({
  light: { color: { bg: '#fff', fg: '#000' }, space: { sm: 4 } },
  dark: { color: { bg: '#000' } },
});

const bgRef: string = brand.ref.color.bg;

beforeEach(() => styleRegistry.reset());

describe('M18 C7 — named-interface token trees', () => {
  it('derives typed refs and valid CSS for an interface', () => {
    expect(bgRef).toBe('var(--color-bg)');
    expect(brand.css).toContain('--color-bg:#fff');
    expect(brand.css).toContain('--space-sm:4');
    expect(brand.css).toContain('[data-theme="dark"]{--color-bg:#000;}');
  });
});
