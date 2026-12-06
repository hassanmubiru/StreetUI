/**
 * M18 C6 — `createForm` accepts a named interface, no index signature.
 *
 * COMPILE-TIME assertion: if the generic regresses to
 * `T extends Record<string, unknown>`, the interface below stops compiling and
 * `tsc --noEmit` fails.
 */
import { describe, it, expect } from 'vitest';
import type { Signal } from '@streetui/state';
import { createForm, type Form } from './form.js';

interface SignupValues {
  name: string;
  agree: boolean;
  tags: string[];
}

const form = createForm<SignupValues>({
  initialValues: { name: '', agree: false, tags: [] },
  validators: { name: (v) => (v.length === 0 ? 'required' : undefined) },
});

const nameSignal: Signal<string> = form.field('name').value;

/**
 * The documented C6 limitation: `ReturnType<typeof createForm>` instantiates the
 * unapplied generic with its *constraint* (`Form<object>`), not its default, and
 * `Form<T>` is invariant in `T` through `field()`, so a concrete model is not
 * assignable to it. An unbound `Form<object>` still accepts any field name, but
 * only at `Field<unknown>` precision (`FormKey<object>` falls back to `string`).
 */
type UnboundForm = ReturnType<typeof createForm>;

// The unbound instantiation really is `Form<object>` (constraint, not default).
type UnboundIsObjectForm = UnboundForm extends Form<object> ? true : false;
const unboundIsObjectForm: UnboundIsObjectForm = true;

// @ts-expect-error a concrete model is not assignable to the unbound form type
const notAssignable: UnboundForm = form;

// The loose direction must stay loose-but-untyped rather than precise.
// Never called: this exists only for the compile-time assertion.
function unboundFieldProbe(): Signal<unknown> {
  const loose = null as unknown as UnboundForm;
  return loose.field('name').value;
}

describe('M18 C6 — named-interface form models', () => {
  it('derives typed fields for an interface', () => {
    expect(nameSignal.get()).toBe('');
    form.field('agree').setValue(true);
    expect(form.values.get().agree).toBe(true);
  });

  it('keeps the unbound ReturnType form assignable-incompatible', () => {
    expect(unboundIsObjectForm).toBe(true);
    expect(notAssignable).toBe(form);
    expect(unboundFieldProbe).toBeTypeOf('function');
  });
});
