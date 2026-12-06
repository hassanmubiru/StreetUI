/**
 * Event wiring for the renderer.
 *
 * Given a GraphNode with event descriptors, this wires DOM listeners
 * that call the handlers stored in the graph's handler registry.
 */

import type { DOMAdapter } from '@streetui/dom';
import type { ApplicationGraph, GraphNode } from '@streetui/graph';
import type { NodeInstance } from './node-instance.js';

export function wireEvents(
  dom: DOMAdapter,
  graph: ApplicationGraph,
  node: GraphNode,
  element: Element,
  instance: NodeInstance,
): void {
  // Fast exit for event-free nodes — avoids allocating a for-of iterator over
  // an empty array on every node during a large mount/hydrate.
  if (node.events.length === 0) return;
  for (const eventDesc of node.events) {
    const handler = graph.getHandler(eventDesc.handlerKey);
    if (handler === undefined) continue;

    const domListener: EventListener = (domEvent: Event) => {
      // For input/change events the payload is derived per node type (D3):
      // checkbox/radio report `checked` (boolean), a multiple <select> reports
      // the selected values (string[]), everything else reports `value` (string)
      // — so the existing `input()` contract is unchanged.
      if (eventDesc.type === 'input' || eventDesc.type === 'change') {
        const target = domEvent.target as HTMLInputElement & HTMLSelectElement;
        let payload: unknown = target.value;
        if (node.type === 'checkbox' || node.type === 'radio') {
          payload = target.checked;
        } else if (node.type === 'select' && node.getProp('multiple') === true) {
          payload = [...target.selectedOptions].map((o) => o.value);
        }
        (handler as (v: unknown) => void)(payload);
      } else if (eventDesc.type === 'submit') {
        domEvent.preventDefault();
        (handler as (e: Event) => void)(domEvent);
      } else {
        (handler as () => void)();
      }
    };

    dom.addEventListener(element, eventDesc.type, domListener);
    instance.trackCleanup(() => {
      dom.removeEventListener(element, eventDesc.type, domListener);
    });
  }
}
