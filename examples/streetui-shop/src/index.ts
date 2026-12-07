import { derived, signal } from 'streetui';

export interface Product {
  readonly id: string;
  readonly name: string;
  readonly priceCents: number;
}

export interface CartLine {
  readonly product: Product;
  readonly quantity: number;
}

export const catalog: ReadonlyArray<Product> = [
  { id: 'mug', name: 'StreetUI mug', priceCents: 1800 },
  { id: 'notebook', name: 'Field notebook', priceCents: 1200 },
  { id: 'tote', name: 'Canvas tote', priceCents: 2400 },
];

export function createCart() {
  const lines = signal<ReadonlyArray<CartLine>>([]);
  const itemCount = derived(() => lines.get().reduce((sum, line) => sum + line.quantity, 0));
  const subtotalCents = derived(() => lines.get().reduce((sum, line) => sum + line.product.priceCents * line.quantity, 0));

  function add(product: Product): void {
    lines.update((current) => {
      const existing = current.find((line) => line.product.id === product.id);
      if (existing) {
        return current.map((line) => line.product.id === product.id ? { ...line, quantity: line.quantity + 1 } : line);
      }
      return [...current, { product, quantity: 1 }];
    });
  }

  function remove(productId: string): void {
    lines.update((current) => current.filter((line) => line.product.id !== productId));
  }

  return { lines, itemCount, subtotalCents, add, remove };
}
