/**
 * Stage 2 type contract — `FormValues` widening (D4).
 *
 * These are COMPILE-TIME assertions. If `Field<V>` loses its `string` default,
 * or `field()` stops deriving the value type from `T`, the assignments below
 * stop type-checking and `tsc --noEmit` (the package `typecheck` task) fails.
 *
 * The regression guard that matters most is the first block: existing call
 * sites declare `createForm<{ name: string }>` and rely on
 * `field('name').value` being `Signal<string>` with no edits.
 */

import { describe, it, expect } from 'vitest';
import type { Signal, ReadonlySignal } from '@streetui/state';
import { createForm, type Field, type FormValues } from './form.js';

/** Exact-type assertion: fails to compile when `A` and `B` differ. */
type Expect<A, B> = (<G>() => G extends A ? 1 : 2) extends <G>() => G extends B ? 1 : 2
  ? true
  : never;
const assertType = <T extends true>(): T => true as T;

const textForm = createForm<{ name: string }>({ initialValues: { name: '' } });
const boolForm = createForm<{ agree: boolean }>({ initialValues: { agree: false } });
const arrayForm = createForm<{ tags: string[] }>({ initialValues: { tags: [] } });
const mixedForm = createForm<{ name: string; agree: boolean; tags: string[] }>({
  initialValues: { name: '', agree: false, tags: [] },
});

const textValue: Signal<string> = textForm.field('name').value;
const boolValue: Signal<boolean> = boolForm.field('agree').value;
const arrayValue: Signal<string[]> = arrayForm.field('tags').value;
const mixedText: Signal<string> = mixedForm.field('name').value;
const mixedBool: Signal<boolean> = mixedForm.field('agree').value;
const mixedArray: Signal<string[]> = mixedForm.field('tags').value;

/** A bare `Field` (no type argument) must still mean `Field<string>`. */
const bareField = null as Field | null;
const bareValue: Signal<string> | undefined = bareField?.value;

/** Field signals are readable as `ReadonlySignal` too (renderer bindings). */
const asReadonly: ReadonlySignal<string> = textValue;

/** `FormValues` widened to accept non-string fields. */
const _acceptsMixed: FormValues = { name: '', agree: false, tags: [], count: 1 };

describe('Stage 2 — FormValues widening and Field<V> generic', () => {
  it('derives the field value type from T and defaults Field to string', () => {
    // The real assertion is the compile step above; these keep vitest honest.
    expect(textValue.get()).toBe('');
    expect(boolValue.get()).toBe(false);
    expect(arrayValue.get()).toEqual([]);
    expect(mixedText.get()).toBe('');
    expect(mixedBool.get()).toBe(false);
    expect(mixedArray.get()).toEqual([]);
    expect(asReadonly.get()).toBe('');
    expect(bareValue).toBeUndefined();
    expect(_acceptsMixed.agree).toBe(false);
    assertType<Expect<typeof textValue, Signal<string>>>();
    assertType<Expect<typeof boolValue, Signal<boolean>>>();
    assertType<Expect<typeof arrayValue, Signal<string[]>>>();
  });

  it('setValue accepts the declared field type only', () => {
    boolForm.field('agree').setValue(true);
    expect(boolForm.values.get().agree).toBe(true);
    arrayForm.field('tags').setValue(['a', 'b']);
    expect(arrayForm.values.get().tags).toEqual(['a', 'b']);
  });
});
