/**
 * StreetUI Renderer — framework-owned DOM renderer.
 *
 * No React. No Vue. No virtual-dom. No external rendering library.
 *
 * Pipeline:
 *   CompiledApplication
 *     → mountGraph (creates all DOM nodes)
 *     → signal subscriptions drive patchNode (targeted updates)
 *     → flush() propagates any pending scheduler jobs
 *     → unmount() disposes everything
 */

import type { DOMAdapter } from '@streetui/dom';
import { BrowserDOMAdapter } from '@streetui/dom';
import type { CompiledApplication } from '@streetui/compiler';
import type { StreetRenderer, RenderHandle } from '@streetui/runtime';
import type { DiagnosticSink } from '@streetui/core';
import { createRenderContext } from './render-context.js';
import { mountGraph } from './mount.js';
import { hydrateGraph } from './hydrate.js';
import { StreetRenderHandle } from './render-handle.js';
import type { NodeInstance } from './node-instance.js';
import type { HydrationDiagnosticSink } from './hydration-diagnostics.js';
import { installClientStyles } from './styles.js';

export interface StreetRendererOptions {
  /** Override the DOM adapter (e.g. for testing). Defaults to BrowserDOMAdapter. */
  readonly domAdapter?: DOMAdapter;
  /**
   * Optional dev-only sink that observes hydration mismatch repairs. Attach one
   * to surface server/client divergences during development; leave it unset in
   * production so hydration does no extra work.
   */
  readonly hydrationDiagnostics?: HydrationDiagnosticSink;
  /**
   * Whether the renderer owns the managed `<style data-streetui-css>` block.
   * When `true` (default) a mount installs the framework's token/rule CSS if no
   * block exists, and a hydrate adopts the server-emitted block instead of
   * duplicating it. Set `false` when the application installs the stylesheet
   * itself and wants the renderer to stay out of `<head>`.
   */
  readonly managedStyles?: boolean;
  /**
   * Optional sink for stylesheet diagnostics, e.g. token variables referenced by
   * the effective sheet but no longer declared. Separate from
   * `hydrationDiagnostics` so style warnings can be routed independently.
   */
  readonly styleDiagnostics?: DiagnosticSink;
}

export class StreetRendererImpl implements StreetRenderer {
  private readonly _dom: DOMAdapter;
  private readonly _hydrationDiagnostics?: HydrationDiagnosticSink;
  private readonly _managedStyles: boolean;
  private readonly _styleDiagnostics?: DiagnosticSink;

  constructor(options: StreetRendererOptions = {}) {
    this._dom = options.domAdapter ?? new BrowserDOMAdapter();
    if (options.hydrationDiagnostics !== undefined) {
      this._hydrationDiagnostics = options.hydrationDiagnostics;
    }
    this._managedStyles = options.managedStyles !== false;
    if (options.styleDiagnostics !== undefined) {
      this._styleDiagnostics = options.styleDiagnostics;
    }
  }

  mount(compiled: CompiledApplication, container: Element): RenderHandle {
    // Ensure token/rule CSS exists before nodes render, then pick up anything
    // registered during the mount pass (late style() calls).
    this._installStyles();

    const ctx = createRenderContext(this._dom, compiled.graph, container);

    // Initial mount — creates the full DOM tree
    const rootInstance = mountGraph(ctx);

    // Wire all signal subscriptions so that signal → DOM patches happen automatically
    this._wireSignals(ctx, rootInstance);

    // Re-run the idempotent install: styles registered during the mount pass
    // either refresh the block we own or create it now that the registry is
    // non-empty (an empty pre-mount registry installs nothing).
    this._installStyles();

    return new StreetRenderHandle(ctx, rootInstance);
  }

  /**
   * Hydrate a container that already holds server-rendered HTML for this
   * application. Instead of recreating the DOM, it walks the semantic graph
   * against the existing nodes, adopting matching elements and attaching
   * behavior (events + signal subscriptions). Mismatched subtrees are locally
   * replaced. Returns the same handle type as `mount`.
   */
  hydrate(compiled: CompiledApplication, container: Element): RenderHandle {
    // Adopt the server-emitted block (never rewrite it) or install if absent.
    this._installStyles();
    const ctx = createRenderContext(
      this._dom,
      compiled.graph,
      container,
      this._hydrationDiagnostics,
    );
    const rootInstance = hydrateGraph(ctx);
    this._wireSignals(ctx, rootInstance);
    // Styles registered during hydration that the server sheet lacked land in
    // our block (adopted blocks are never rewritten).
    this._installStyles();
    return new StreetRenderHandle(ctx, rootInstance);
  }

  private _installStyles(): void {
    if (!this._managedStyles) return;
    installClientStyles(
      this._styleDiagnostics === undefined
        ? { dom: this._dom }
        : { dom: this._dom, diagnostics: this._styleDiagnostics },
    );
  }

  private _wireSignals(
    ctx: ReturnType<typeof createRenderContext>,
    rootInstance: NodeInstance,
  ): void {
    // Each NodeInstance already wired its own signals in mountNode via wireSignalBindings.
    // This method is a hook for any cross-cutting signal concerns at the renderer level.
    // Currently no-op — individual mount calls handle their own subscriptions.
    void ctx;
    void rootInstance;
  }
}

/**
 * Create the default StreetUI renderer using the browser's DOM APIs.
 */
export function createRenderer(options?: StreetRendererOptions): StreetRendererImpl {
  return new StreetRendererImpl(options);
}
