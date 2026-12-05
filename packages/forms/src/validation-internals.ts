/**
 * Internal validation helpers for the form model.
 *
 * Deliberately **not** re-exported from `index.ts`: the frozen `@streetui/forms`
 * value surface stays exactly `createForm` + the five built-in validators +
 * `runValidators`. These helpers let `createForm` evaluate the synchronous
 * prefix of a validator list, learn whether an asynchronous validator was
 * reached, and await the remaining chain — without ever invoking a validator
 * twice.
 */

import type { Validator } from './validators.js';

/** True when a validator returned a promise rather than a verdict. */
function isPromiseLike(value: unknown): value is Promise<string | undefined> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { readonly then?: unknown }).then === 'function'
  );
}

/** Normalise a validator-or-list into a list. */
export function validatorList<V>(
  validators: Validator<V> | ReadonlyArray<Validator<V>> | undefined,
): ReadonlyArray<Validator<V>> {
  if (validators === undefined) return [];
  return Array.isArray(validators) ? validators : [validators as Validator<V>];
}

/**
 * Outcome of evaluating a validator list up to its first asynchronous member.
 *
 * - `error` — a synchronous validator produced an error message (first wins);
 * - `clean` — every validator was synchronous and passed;
 * - `async` — a promise-returning validator was reached after all preceding
 *   ones passed; `verdict` resolves to the final error (or `undefined`).
 */
export type SyncPrefixOutcome =
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'clean' }
  | { readonly kind: 'async'; readonly verdict: Promise<string | undefined> };

/** Await `first`, then run `rest` in order; the first error wins. */
async function awaitRemainder<V>(
  value: V,
  first: Promise<string | undefined>,
  rest: ReadonlyArray<Validator<V>>,
): Promise<string | undefined> {
  let verdict = await first;
  if (verdict !== undefined) return verdict;
  for (const validate of rest) {
    verdict = await validate(value);
    if (verdict !== undefined) return verdict;
  }
  return undefined;
}

/** Evaluate validators until one fails synchronously or a promise is returned. */
export function runSyncPrefix<V>(
  value: V,
  list: ReadonlyArray<Validator<V>>,
): SyncPrefixOutcome {
  for (let index = 0; index < list.length; index++) {
    const outcome = list[index]!(value);
    if (isPromiseLike(outcome)) {
      return {
        kind: 'async',
        verdict: awaitRemainder(value, outcome, list.slice(index + 1)),
      };
    }
    if (outcome !== undefined) return { kind: 'error', message: outcome };
  }
  return { kind: 'clean' };
}
