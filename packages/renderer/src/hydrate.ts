/**
 * Hydration — attach a live StreetUI runtime to server-rendered HTML.
 *
 * `hydrate` walks the semantic application graph top-down against the DOM that
 * the server already produced. For every graph node it *adopts* the matching
 * existing element (creating a `NodeInstance` that points at it) and attaches
 * behavior — event listeners and signal subscriptions — using the exact same
 * helpers the browser mount path uses (`wireEvents`, `wireSignalBindings`,
 * `wireReactiveList`, and the per-type update factories). Nothing is recreated
 * when the DOM matches.
 *
 * Matching is positional and works because every non-application graph node
 * maps to exactly one element (see mount.ts). When the element at a position
 * does not match the expected tag (or is missing), only that subtree is
 * repaired: the fresh subtree is mounted and spliced into place, leaving the
 * rest of the hydrated tree untouched. A local mismatch never tears down the
 * whole app.
 */

import type { GraphNode } from '@streetui/graph';
import type { RenderContext } from './render-context.js';
import { NodeInstance } from './node-instance.js';
import { wireEvents } from './events.js';
import { resolveTag } from './tag-map.js';
import { formatHydrationDiagnostic } from './hydration-diagnostics.js';
import { wireHeadBehavior } from './head.js';
import {
  mountNode,
  wireSignalBindings,
  wireReactiveList,
  wireOverlayBehavior,
  wireComponentBehavior,
  textUpdate,
  headingUpdate,
  inputUpdate,
  buttonUpdate,
  linkUpdate,
} from './mount.js';
import { textareaUpdate, optionUpdate } from './update-factories.js';

/** Hydrate the whole application graph against `ctx.container`. */
export function hydrateGraph(ctx: RenderContext): NodeInstance {
  const root = ctx.graph.root;
  // The application root maps to the container itself (no element of its own),
  // exactly as in mountNode.
  const instance = new NodeInstance(root, ctx.container);
  ctx.instances.set(root.id, instance);
  hydrateChildren(ctx, root, instance, ctx.container, 'app');
  return instance;
}

/**
 * Adopt `domNode` as the live element for `graphNode` and attach behavior.
 * The caller has already verified `domNode` matches `graphNode` (right tag).
 * `path` is the human-readable position used only for dev diagnostics.
 */
function hydrateNode(
  ctx: RenderContext,
  graphNode: GraphNode,
  domNode: Element,
  path: string,
): NodeInstance {
  const { dom, graph } = ctx;

  switch (graphNode.type) {
    case 'text': {
      // <span> with an inner text node. Adopt the text node (or create one if
      // the server markup somehow lacks it).
      let textNode = dom.firstChild(domNode);
      if (textNode === null || !dom.isTextNode(textNode)) {
        const created = dom.createTextNode(String(graphNode.getProp('text') ?? ''));
        dom.appendChild(domNode, created);
        textNode = created;
      }
      const instance = new NodeInstance(graphNode, domNode);
      ctx.instances.set(graphNode.id, instance);
      wireEvents(dom, graph, graphNode, domNode, instance);
      // Only build the per-type update closure when the node actually has
      // reactive bindings. wireSignalBindings early-returns on an empty
      // stateRefs list, so for a static node the `textUpdate(...)` closure would
      // be allocated and immediately discarded — pure GC pressure on the hot
      // hydration path, where the vast majority of nodes are static.
      if (graphNode.stateRefs.length !== 0) {
        wireSignalBindings(ctx, graphNode, instance, textUpdate(dom, domNode, textNode as Text));
      }
      return instance;
    }

    case 'heading': {
      const instance = new NodeInstance(graphNode, domNode);
      ctx.instances.set(graphNode.id, instance);
      wireEvents(dom, graph, graphNode, domNode, instance);
      if (graphNode.stateRefs.length !== 0) {
        wireSignalBindings(ctx, graphNode, instance, headingUpdate(dom, domNode));
      }
      return instance;
    }

    case 'input': {
      const instance = new NodeInstance(graphNode, domNode);
      ctx.instances.set(graphNode.id, instance);
      // The controlled value is already present in the server HTML (reflected as
      // the `value` attribute). Re-assert it as a live property so the element's
      // current value matches the bound signal exactly.
      const value = graphNode.getProp('value');
      if (value !== undefined) dom.setProperty(domNode, 'value', String(value));
      wireEvents(dom, graph, graphNode, domNode, instance);
      if (graphNode.stateRefs.length !== 0) {
        wireSignalBindings(ctx, graphNode, instance, inputUpdate(dom, domNode));
      }
      return instance;
    }

    case 'button': {
      const instance = new NodeInstance(graphNode, domNode);
      ctx.instances.set(graphNode.id, instance);
      wireEvents(dom, graph, graphNode, domNode, instance);
      if (graphNode.stateRefs.length !== 0) {
        wireSignalBindings(ctx, graphNode, instance, buttonUpdate(dom, domNode));
      }
      return instance;
    }

    case 'textarea': {
      // Server wrote the value as element text; adopt it, then re-assert the live
      // `.value` property so it matches the bound value exactly.
      const instance = new NodeInstance(graphNode, domNode);
      ctx.instances.set(graphNode.id, instance);
      const value = graphNode.getProp('value');
      if (value !== undefined) dom.setProperty(domNode, 'value', String(value));
      wireEvents(dom, graph, graphNode, domNode, instance);
      if (graphNode.stateRefs.length !== 0) {
        wireSignalBindings(ctx, graphNode, instance, textareaUpdate(dom, domNode));
      }
      return instance;
    }

    case 'select': {
      // Adopt the <select>, hydrate its <option> children positionally, then
      // re-assert `.value` and wire change/bindings.
      const instance = new NodeInstance(graphNode, domNode);
      ctx.instances.set(graphNode.id, instance);
      hydrateChildren(ctx, graphNode, instance, domNode, path);
      const value = graphNode.getProp('value');
      if (value !== undefined && !Array.isArray(value)) {
        dom.setProperty(domNode, 'value', String(value));
      }
      wireEvents(dom, graph, graphNode, domNode, instance);
      if (graphNode.stateRefs.length !== 0) {
        wireSignalBindings(ctx, graphNode, instance, inputUpdate(dom, domNode));
      }
      return instance;
    }

    case 'option': {
      // Leaf <option>. The `selected` property/attribute is already in the server
      // markup; re-assert it as a property when the prop says so.
      const instance = new NodeInstance(graphNode, domNode);
      ctx.instances.set(graphNode.id, instance);
      if (graphNode.getProp('selected') === true) dom.setProperty(domNode, 'selected', true);
      if (graphNode.stateRefs.length !== 0) {
        wireSignalBindings(ctx, graphNode, instance, optionUpdate(dom, domNode));
      }
      return instance;
    }

    case 'checkbox':
    case 'radio': {
      // Bare <input>. `value` was serialized as an attribute; re-assert `checked`
      // as a live property (a static checked is already in the markup).
      const instance = new NodeInstance(graphNode, domNode);
      ctx.instances.set(graphNode.id, instance);
      if (graphNode.getProp('checked') === true) dom.setProperty(domNode, 'checked', true);
      wireEvents(dom, graph, graphNode, domNode, instance);
      if (graphNode.stateRefs.length !== 0) {
        wireSignalBindings(ctx, graphNode, instance, inputUpdate(dom, domNode));
      }
      return instance;
    }

    case 'label': {
      // Text-form labels carry the `text` prop; builder-form labels have children
      // to hydrate. Adopt the <label>, recurse into children when present.
      const instance = new NodeInstance(graphNode, domNode);
      ctx.instances.set(graphNode.id, instance);
      if (graphNode.children.length === 0) {
        const text = graphNode.getProp('text');
        if (text !== undefined) dom.setTextContent(domNode, String(text));
      } else {
        hydrateChildren(ctx, graphNode, instance, domNode, path);
      }
      if (graphNode.stateRefs.length !== 0) {
        wireSignalBindings(ctx, graphNode, instance, headingUpdate(dom, domNode));
      }
      return instance;
    }

    case 'code': {
      // <pre> with an inner <code> holding a text node (see the code branch in
      // mount.ts). Adopt the <pre>, descend to the inner <code>'s text node, and
      // wire the same textUpdate path — writing the 'text' prop to the inner
      // text node and any other prop to the outer <pre>. Recreate the inner
      // structure defensively if the server markup is missing it.
      let codeEl = dom.firstChild(domNode);
      if (codeEl === null || dom.isTextNode(codeEl)) {
        const createdCode = dom.createElement('code');
        dom.appendChild(domNode, createdCode);
        codeEl = createdCode;
      }
      let textNode = dom.firstChild(codeEl as Element);
      if (textNode === null || !dom.isTextNode(textNode)) {
        const created = dom.createTextNode(String(graphNode.getProp('text') ?? ''));
        dom.appendChild(codeEl as Element, created);
        textNode = created;
      }
      const instance = new NodeInstance(graphNode, domNode);
      ctx.instances.set(graphNode.id, instance);
      wireEvents(dom, graph, graphNode, domNode, instance);
      if (graphNode.stateRefs.length !== 0) {
        wireSignalBindings(ctx, graphNode, instance, textUpdate(dom, domNode, textNode as Text));
      }
      return instance;
    }

    case 'image':
    case 'link': {
      // Leaf elements. Links may carry click handlers and — like buttons — a
      // label/href bound to a signal (e.g. i18n `t()` in nav), so wire the same
      // reactive binding path after adopting the server node.
      const instance = new NodeInstance(graphNode, domNode);
      ctx.instances.set(graphNode.id, instance);
      if (graphNode.type === 'link') {
        wireEvents(dom, graph, graphNode, domNode, instance);
        if (graphNode.stateRefs.length !== 0) {
          wireSignalBindings(ctx, graphNode, instance, linkUpdate(dom, domNode));
        }
      }
      return instance;
    }

    case 'reactive-list':
    case 'conditional': {
      // The server rendered the initial children (built into the graph at
      // compile time from the initial signal state). Adopt them positionally,
      // then subscribe for future signal changes — the same keyed reconciler as
      // the browser drives subsequent updates against the adopted instances.
      const instance = new NodeInstance(graphNode, domNode);
      ctx.instances.set(graphNode.id, instance);
      hydrateChildren(ctx, graphNode, instance, domNode, path);
      wireReactiveList(ctx, graphNode, instance, domNode);
      return instance;
    }

    case 'portal': {
      // The server rendered the portal's children INLINE inside the anchor
      // (no body on the server). Adopt the anchor, then — before positional
      // child hydration — relocate those inline children into a fresh
      // document.body container so their live location matches the browser
      // mount path exactly (and there is no positional mismatch). Hydrate the
      // children against the body container, then wire any overlay behavior.
      const instance = new NodeInstance(graphNode, domNode);
      ctx.instances.set(graphNode.id, instance);
      const body = dom.body();
      let target: Element = domNode;
      if (body !== null) {
        const portalContainer = dom.createElement('div');
        dom.setAttribute(portalContainer, 'data-streetui-portal-container', '');
        // `childNodes` returns a snapshot array, so moving during iteration is
        // safe. appendChild re-parents each node out of the anchor.
        for (const child of dom.childNodes(domNode)) {
          dom.appendChild(portalContainer, child);
        }
        dom.appendChild(body, portalContainer);
        instance.trackCleanup(() => dom.removeChild(body, portalContainer));
        target = portalContainer;
      }
      hydrateChildren(ctx, graphNode, instance, target, path);
      wireOverlayBehavior(ctx, graphNode, instance, target);
      return instance;
    }

    case 'head': {
      // The server emitted this node's metadata into `<head>` (via renderHead)
      // and left a neutral empty anchor here. Adopt the anchor, then wire the
      // head behavior: the HeadManager adopts the server `[data-streetui-head-
      // key]` tags on first apply so re-asserting this contribution produces no
      // duplicates. No children to hydrate.
      const instance = new NodeInstance(graphNode, domNode);
      ctx.instances.set(graphNode.id, instance);
      wireHeadBehavior(ctx, graphNode, instance);
      return instance;
    }

    default: {
      // Structural nodes: container / section / page / form / list / list-item.
      const instance = new NodeInstance(graphNode, domNode);
      ctx.instances.set(graphNode.id, instance);
      if (graphNode.type === 'form') {
        wireEvents(dom, graph, graphNode, domNode, instance);
      }
      // Hydration boundary (a "slot" such as the router outlet): adopt the
      // element itself but leave its existing children untouched — neither
      // hydrated by this pass nor removed as surplus. Something else (e.g. the
      // router) owns and will hydrate the content already inside it. Without
      // this, an empty-in-the-graph slot would strip the server-rendered
      // content it is meant to preserve.
      if (graphNode.getProp('_hydrationBoundary') === true) {
        return instance;
      }
      hydrateChildren(ctx, graphNode, instance, domNode, path);
      if (graphNode.type === 'component') wireComponentBehavior(ctx, graphNode, instance);
      return instance;
    }
  }
}

// ── Child matching + local mismatch recovery ───────────────────────────────────

/**
 * Positionally match a parent's expected child graph nodes against the actual
 * child *elements* in the DOM. Matching children are hydrated in place; a
 * mismatch (wrong tag or a missing element) triggers a local repair — the fresh
 * subtree is mounted and spliced into the correct position — without disturbing
 * sibling subtrees. Surplus DOM elements are removed.
 */
function hydrateChildren(
  ctx: RenderContext,
  parentGraphNode: GraphNode,
  parentInstance: NodeInstance,
  parentDom: Element,
  parentPath: string,
): void {
  const expected = parentGraphNode.children;
  const actual = elementChildren(ctx, parentDom);
  let cursor = 0;

  // The human-readable `path` is only ever consumed by hydration diagnostics,
  // which are inert unless a sink is attached. Building the
  // `${parentPath} / ${type}[${i}]` string for every child would allocate one
  // throwaway string per node on the hot path (10k+ on a large tree) for output
  // that is discarded in production. Gate the construction on the sink being
  // present; when it is absent, thread the (meaningless-but-unused) parent path
  // through unchanged so nested calls stay allocation-free too.
  const diag = ctx.hydrationDiagnostics !== undefined;

  for (let i = 0; i < expected.length; i++) {
    const childNode = expected[i]!;
    const want = expectedTag(ctx, childNode);
    const childPath = diag ? `${parentPath} / ${childNode.type}[${i}]` : parentPath;
    const actualEl = actual[cursor];

    if (
      actualEl !== undefined &&
      ctx.dom.isElement(actualEl) &&
      ctx.dom.tagName(actualEl) === want
    ) {
      // Match — adopt the existing element.
      const inst = hydrateNode(ctx, childNode, actualEl, childPath);
      parentInstance.addChild(inst);
      cursor++;
    } else {
      // Mismatch or missing — repair only this subtree. Mount fresh, then move
      // it into the correct position ahead of the offending/absent node.
      const ref = actualEl ?? null;
      const inst = mountFreshAt(ctx, childNode, parentDom, ref);
      parentInstance.addChild(inst);
      if (actualEl !== undefined) {
        // Drop the mismatched element that the fresh node replaces.
        const found = ctx.dom.isElement(actualEl) ? ctx.dom.tagName(actualEl) : null;
        reportHydrationDiagnostic(ctx, {
          type: 'tag-mismatch',
          expected: want,
          found,
          path: childPath,
          nodeId: childNode.id,
          nodeType: childNode.type,
          action: 'mounted fresh subtree in place',
        });
        ctx.dom.removeChild(parentDom, actualEl);
        cursor++;
      } else {
        reportHydrationDiagnostic(ctx, {
          type: 'missing-element',
          expected: want,
          found: null,
          path: childPath,
          nodeId: childNode.id,
          nodeType: childNode.type,
          action: 'mounted fresh subtree',
        });
      }
    }
  }

  // Remove any surplus server elements the graph no longer expects.
  for (let i = cursor; i < actual.length; i++) {
    const surplus = actual[i]!;
    reportHydrationDiagnostic(ctx, {
      type: 'surplus-element',
      expected: null,
      found: ctx.dom.isElement(surplus) ? ctx.dom.tagName(surplus) : null,
      path: `${parentPath} / [surplus ${i}]`,
      nodeId: null,
      nodeType: null,
      action: 'removed surplus server element',
    });
    ctx.dom.removeChild(parentDom, surplus);
  }
}

/**
 * Emit a hydration diagnostic through the (optional) sink. When no sink is
 * attached this is a single cheap `undefined` check — the production default.
 */
function reportHydrationDiagnostic(
  ctx: RenderContext,
  d: {
    type: 'tag-mismatch' | 'missing-element' | 'surplus-element';
    expected: string | null;
    found: string | null;
    path: string;
    nodeId: string | null;
    nodeType: string | null;
    action: string;
  },
): void {
  const sink = ctx.hydrationDiagnostics;
  if (sink === undefined) return;
  sink.report({ ...d, message: formatHydrationDiagnostic(d) });
}

/** Mount a fresh subtree for `node` and splice it before `ref` (or append). */
function mountFreshAt(
  ctx: RenderContext,
  node: GraphNode,
  parentDom: Element,
  ref: Node | null,
): NodeInstance {
  // mountNode appends the new subtree at the end of parentDom.
  const inst = mountNode(ctx, node, parentDom);
  if (ref !== null) {
    ctx.dom.insertBefore(parentDom, inst.domNode, ref);
  }
  return inst;
}

/** The element (not text/comment) children of a node, in order. */
function elementChildren(ctx: RenderContext, parent: Element): Element[] {
  const out: Element[] = [];
  for (const node of ctx.dom.childNodes(parent)) {
    if (ctx.dom.isElement(node)) out.push(node);
  }
  return out;
}

/** The HTML tag a graph node is expected to occupy in the DOM. */
function expectedTag(ctx: RenderContext, graphNode: GraphNode): string {
  switch (graphNode.type) {
    case 'text':
      return 'span';
    case 'heading': {
      const level = (graphNode.getProp('level') as number | undefined) ?? 1;
      return `h${level}`;
    }
    case 'input':
      return 'input';
    case 'image':
      return 'img';
    case 'link':
      return 'a';
    case 'code':
      return 'pre';
    case 'button':
      return 'button';
    default:
      // reactive-list → ul, conditional → div, structural → resolveTag.
      return resolveTag(graphNode.type);
  }
}
