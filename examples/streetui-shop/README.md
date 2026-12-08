# StreetUI shop example

A small e-commerce domain example demonstrating a typed product catalog and reactive cart state using only the public `streetui` package. It covers item quantities and subtotal calculation; it intentionally does not implement checkout, payment processing, or persistence.

```sh
pnpm --filter @streetui/example-shop typecheck
pnpm --filter @streetui/example-shop test
pnpm --filter @streetui/example-shop build
```
