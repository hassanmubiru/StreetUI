/**
 * Internal reactive-update factories for the M17 form controls.
 *
 * Declared in a module that is deliberately NOT re-exported from the renderer's
 * public `index.ts`: they are implementation detail shared by `mount.ts` and
 * `hydrate.ts`, so the browser mount and hydration paths apply identical DOM
 * mutation semantics without adding new public value exports.
 */

import type { DOMAdapter } from '@streetui/dom';
import { applyProp } from './attributes.js';

/**
 * Reactive update for a `<textarea>`: keeps the live `.value` property in sync
 * AND re-writes the element text, since textarea content is text (never a
 * `value` attribute — see the mount branch).
 */
export function textareaUpdate(
  dom: DOMAdapter,
  el: Element,
): (propKey: string, value: unknown) => void {
  return (propKey, value) => {
    if (propKey === 'value') {
      const text = String(value ?? '');
      dom.setTextContent(el, text);
      dom.setProperty(el, 'value', text);
    } else {
      applyProp(dom, el, propKey, value);
    }
  };
}

/**
 * Reactive update for an `<option>`: `label` is the element text, `value` is a
 * plain attribute, everything else goes through `applyProp`.
 */
export function optionUpdate(
  dom: DOMAdapter,
  el: Element,
): (propKey: string, value: unknown) => void {
  return (propKey, value) => {
    if (propKey === 'label') {
      dom.setTextContent(el, String(value ?? ''));
    } else if (propKey === 'value') {
      dom.setAttribute(el, 'value', String(value ?? ''));
    } else {
      applyProp(dom, el, propKey, value);
    }
  };
}
