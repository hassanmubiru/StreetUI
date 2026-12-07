---
id: introduction
subsystem: overview
imports: []
public-apis: [streetui, VERSION]
prerequisites: []
example: why-streetui.md
testing: []
common-mistakes: [assuming JSX is supported, importing internal @streetui packages in applications]
related: [02-installation.md, 03-core-concepts.md]
---

# 1. Introduction

StreetUI is a TypeScript UI framework built around a semantic builder DSL, a compiler-generated application graph, signal-based reactivity, and a direct DOM renderer. Its documented public application import is `streetui`; server helpers and test utilities have dedicated subpaths.

## What to expect

- Describe pages and components with typed builder functions, not JSX.
- Compile the description once, then mount or server-render it.
- Signals update the DOM nodes that consume them; the framework does not diff a virtual DOM tree.
- SSR and hydration use the same application model.

```ts
import { VERSION, signal } from 'streetui';

const count = signal(0);
console.log(VERSION, count.get());
```

Start with [Installation](02-installation.md), then read [Core concepts](03-core-concepts.md). For candid tradeoffs, see [Why StreetUI?](../why-streetui.md).
