import { derived, streetui } from 'streetui';
import { catalog, createCart } from './index.js';

export function createShopApp() {
  const cart = createCart();
  const app = streetui.app({ name: 'streetui-shop' });
  app.page('catalog', (page) => {
    page.section('products', (section) => {
      section.heading('Shop', { level: 1 });
      for (const product of catalog) {
        section.container(`product-${product.id}`, (item) => {
          item.heading(product.name, { level: 2 });
          item.text(`$${(product.priceCents / 100).toFixed(2)}`);
          item.button('Add to cart', { onClick: () => cart.add(product) });
        });
      }
      section.text(derived(() => String(cart.itemCount.get())), { id: 'cart-item-count' });
    });
  });
  return { app, cart };
}
