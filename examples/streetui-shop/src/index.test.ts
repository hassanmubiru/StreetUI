import { describe, expect, it } from 'vitest';
import { catalog, createCart } from './index.js';

describe('shop cart', () => {
  it('updates line quantities and derives item count and subtotal', () => {
    const cart = createCart();
    cart.add(catalog[0]!);
    cart.add(catalog[0]!);
    cart.add(catalog[1]!);
    expect(cart.itemCount.get()).toBe(3);
    expect(cart.subtotalCents.get()).toBe(4800);
  });

  it('removes a product line', () => {
    const cart = createCart();
    cart.add(catalog[0]!);
    cart.remove('mug');
    expect(cart.itemCount.get()).toBe(0);
    expect(cart.subtotalCents.get()).toBe(0);
  });
});
