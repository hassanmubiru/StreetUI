/**
 * StreetUI styling — SSR stylesheet emission + hydration adoption (§15–§17).
 *
 * This is the exact companion to `renderHead` (head.ts): where the head runtime
 * serializes merged `head()` contributions into `<head>`, this serializes the
 * process-wide deduplicated CSS rule registry into a single
 * `<style data-streetui-css>` block for the caller to place in `<head>`.
 *
 *   • `renderStyles()` — SERVER. Serializes `styleRegistry` in deterministic band
 *     order (tokens → base → responsive → state → variant) and stamps the block
 *     with `data-streetui-css-keys="<id> <id> …"` so the browser can adopt the
 *     identities on hydration instead of re-emitting duplicate rules (§17).
 *     Returns `''` when the registry is empty — so an app that declares no styles
 *     (and no token block) emits nothing extra and existing SSR output stays
 *     byte-identical (§16, the empty-registry guarantee).
 *
 *   • `adoptServerStyles(dom, root)` — BROWSER. Finds the server-emitted style
 *     block under `root` (or `document`), reads its identity keys, and seeds the
 *     registry via `adoptServerIdentities` so client-side `style()`/token calls
 *     for the same identities register no duplicate rule (§17).
 *
 * CSS is inherently global and cascading, so — unlike head — the stylesheet is
 * the whole process registry (a deduped superset), not a per-graph walk. The
 * registry is keyed by content identity and never by node, so it is bounded by
 * source diversity and strands nothing when nodes unmount (§15, leak-free).
 */

import type { DOMAdapter } from '@streetui/dom';
import {
  styleRegistry,
  type StyleRegistry,
  type DiagnosticContext,
  type DiagnosticSink,
  reportDiagnostic,
} from '@streetui/core';

/** Marker attribute identifying the framework's single managed stylesheet block. */
const CSS_MARKER = 'data-streetui-css';
/** Attribute carrying the ordered identities the server stylesheet already shipped. */
const CSS_KEYS = 'data-streetui-css-keys';

const CSS_SELECTOR = `style[${CSS_MARKER}]`;

/** Warned token-reference sets, so repeated installs do not repeat the same warning. */
const warnedMissingTokens = new Set<string>();

export interface RenderStylesOptions {
  /** Registry to serialize (defaults to the shared process-wide instance). */
  readonly registry?: StyleRegistry;
}

/**
 * Serialize the deduplicated CSS registry to a `<style data-streetui-css>` block
 * for placement inside `<head>`. Deterministic and byte-stable: an empty registry
 * yields `''` (§16); otherwise the single block carries every registered rule in
 * fixed band order plus the identity list for hydration adoption (§17).
 */
export function renderStyles(options: RenderStylesOptions = {}): string {
  const registry = options.registry ?? styleRegistry;
  // Token references baked into rules survive a registry reset; restore the
  // declarations they still need so SSR never emits dangling var(--…) refs.
  registry.restoreReferencedTokenDeclarations();
  const css = registry.serializeCSS();
  if (css.length === 0) return '';
  const keys = registry.identities().join(' ');
  return `<style ${CSS_MARKER} ${CSS_KEYS}="${keys}">${css}</style>`;
}

/**
 * Adopt a server-emitted stylesheet's identities into the registry so the client
 * does not re-emit duplicate rules for the same styles (§17). Safe to call when
 * no server block exists (no-op) and idempotent. Returns the number of identities
 * adopted (0 when there was nothing to adopt).
 */
export function adoptServerStyles(
  dom: DOMAdapter,
  root: Element | null,
  options: RenderStylesOptions = {},
): number {
  const registry = options.registry ?? styleRegistry;
  const el = findStyleBlock(dom, root);
  if (el === null) return 0;
  const keysAttr = dom.getAttribute(el, CSS_KEYS);
  if (keysAttr === null || keysAttr.length === 0) {
    // A block with no keys attribute still means the server shipped a sheet;
    // mark the registry adopted so later identities are treated as additive.
    registry.adoptServerIdentities([]);
    return 0;
  }
  const ids = keysAttr.split(' ').filter((s) => s.length > 0);
  registry.adoptServerIdentities(ids);
  return ids.length;
}

/** Locate the single `[data-streetui-css]` block under `root` (else `document`). */
function findStyleBlock(dom: DOMAdapter, root: Element | null): Element | null {
  const head = dom.head();
  const scope: Element | null = root ?? head;
  if (scope === null) return null;
  return searchDescendants(dom, scope);
}

/** Depth-first search for the first element carrying the CSS marker attribute. */
function searchDescendants(dom: DOMAdapter, el: Element): Element | null {
  if (dom.isElement(el) && dom.getAttribute(el, CSS_MARKER) !== null) return el;
  for (const child of dom.childNodes(el)) {
    if (!dom.isElement(child)) continue;
    const found = searchDescendants(dom, child as Element);
    if (found !== null) return found;
  }
  return null;
}

// ── Client-managed stylesheet installation (M18 C1) ───────────────────────────

export interface InstallClientStylesOptions {
  /** DOM adapter to use (defaults to the browser adapter). */
  readonly dom?: DOMAdapter;
  /**
   * Adoption scope. When set, an existing managed block is searched under it;
   * the default searches `<head>` then `<body>`.
   */
  readonly root?: Element | null;
  /** Registry to serialize (defaults to the shared process-wide instance). */
  readonly registry?: StyleRegistry;
  /**
   * Optional diagnostic sink. Token variables the framework knows about but the
   * effective stylesheet does not declare are reported here once per distinct set.
   */
  readonly diagnostics?: DiagnosticSink;
}

export interface ClientStylesResult {
  /** True when a managed stylesheet block is present after the call. */
  readonly installed: boolean;
  /** True when an existing (server-emitted) block was adopted, not rewritten. */
  readonly adopted: boolean;
  /** Identities adopted from an existing server block (0 when none/fresh). */
  readonly adoptedIdentities: number;
  /** The managed stylesheet element, or null when nothing was installed. */
  readonly element: Element | null;
  /** Known token variables referenced by the effective sheet but not declared. */
  readonly missingTokens: readonly string[];
}

/**
 * Ensure the framework's single `<style data-streetui-css>` block exists.
 *
 * This is what makes client-only usage work: a fresh `mount()` installs the
 * process registry's CSS (tokens + rules) into `<head>` without any
 * application-specific injector. On hydration an existing server-emitted block
 * is *adopted* — its identities seed the registry and its text is never
 * overwritten with an incomplete client snapshot. Idempotent: repeated calls and
 * multiple mounts share exactly one block; an empty registry installs nothing.
 * A no-op on adapters with no `<head>` (the server), so SSR is unaffected.
 */
export function installClientStyles(
  options: InstallClientStylesOptions = {},
): ClientStylesResult {
  const registry = options.registry ?? styleRegistry;
  const dom = options.dom;
  const nothing: ClientStylesResult = {
    installed: false, adopted: false, adoptedIdentities: 0, element: null, missingTokens: [],
  };
  if (dom === undefined) return nothing;
  const head = dom.head();
  if (head === null) return nothing; // server: nothing to install into

  const existing = findStyleBlock(dom, options.root ?? null) ?? findStyleBlock(dom, dom.body());
  if (existing !== null) {
    // A block this module created is re-serialized from the live registry; a
    // server-emitted block is adopted as-is and never rewritten.
    if (ownedBlocks.has(existing)) {
      synchronizeClientStyles(options);
      const css = dom.getTextContent(existing) ?? '';
      return {
        installed: true,
        adopted: false,
        adoptedIdentities: 0,
        element: existing,
        missingTokens: reportMissingTokens(registry, css, options.diagnostics),
      };
    }
    const keysAttr = dom.getAttribute(existing, CSS_KEYS);
    const keys = keysAttr === null || keysAttr.length === 0
      ? []
      : keysAttr.split(' ').filter((s) => s.length > 0);
    registry.adoptServerIdentities(keys);
    const sheet = dom.getTextContent(existing) ?? '';
    const missing = reportMissingTokens(registry, sheet, options.diagnostics);
    return {
      installed: true,
      adopted: true,
      adoptedIdentities: keys.length,
      element: existing,
      missingTokens: missing,
    };
  }

  // Restore token declarations that a registry reset cleared but remaining rules
  // still reference, so the emitted sheet never has dangling var(--…) refs (C3).
  registry.restoreReferencedTokenDeclarations();
  const css = registry.serializeCSS();
  if (css.length === 0) return nothing;

  const el = dom.createElement('style');
  dom.setAttribute(el, CSS_MARKER, '');
  dom.setAttribute(el, CSS_KEYS, registry.identities().join(' '));
  dom.setTextContent(el, css);
  dom.appendChild(head, el);
  ownedBlocks.add(el);

  const missing = reportMissingTokens(registry, css, options.diagnostics);
  return { installed: true, adopted: false, adoptedIdentities: 0, element: el, missingTokens: missing };
}

/** Report (deduped) known token variables a stylesheet references but omits. */
function reportMissingTokens(
  registry: StyleRegistry,
  sheet: string,
  diagnostics: DiagnosticSink | undefined,
): string[] {
  const missing = registry.missingTokenReferences(sheet);
  if (missing.length === 0) return missing;
  const key = missing.join(' ');
  if (warnedMissingTokens.has(key)) return missing;
  warnedMissingTokens.add(key);
  reportDiagnostic(
    diagnostics,
    'warn',
    `StreetUI stylesheet references undeclared design tokens: ${key}`,
    {
      package: '@streetui/renderer',
      operation: 'install-styles',
    } satisfies DiagnosticContext,
  );
  return missing;
}

/** Blocks created by this module — only these are ever rewritten. */
const ownedBlocks = new WeakSet<Element>();

/**
 * Re-serialize the registry into the managed block if this module created it and
 * the registry grew since installation (e.g. styles registered during mount).
 * Server-emitted (adopted) blocks are never rewritten — their CSS is authoritative
 * and the client snapshot may be incomplete.
 */
export function synchronizeClientStyles(
  options: InstallClientStylesOptions = {},
): boolean {
  const registry = options.registry ?? styleRegistry;
  const dom = options.dom;
  if (dom === undefined) return false;
  const el = findStyleBlock(dom, options.root ?? null) ?? findStyleBlock(dom, dom.body());
  if (el === null || !ownedBlocks.has(el)) return false;
  registry.restoreReferencedTokenDeclarations();
  const css = registry.serializeCSS();
  const current = dom.getTextContent(el) ?? '';
  if (css === current) return false;
  if (css.length === 0) {
    dom.removeAttribute(el, CSS_KEYS);
    dom.setTextContent(el, '');
    return true;
  }
  dom.setAttribute(el, CSS_KEYS, registry.identities().join(' '));
  dom.setTextContent(el, css);
  return true;
}
