/**
 * Stage 2 — asynchronous validation with last-run-wins staleness protection (D5).
 *
 * The critical property is supersession: when a newer value supersedes an
 * in-flight check, the older resolution must be discarded even if it settles
 * *after* the newer one. The reversed-resolution case below proves the guard is
 * a run id, not "the last promise to settle wins".
 */

import { describe, it, expect } from 'vitest';
import { createForm } from './form.js';
import { required } from './validators.js';

/** A manually-resolvable async validator. */
function deferredValidator() {
  const resolvers: Array<(verdict: string | undefined) => void> = [];
  const calls: string[] = [];
  const validate = (value: string): Promise<string | undefined> => {
    calls.push(value);
    return new Promise<string | undefined>((resolve) => {
      resolvers.push(resolve);
    });
  };
  return { validate, resolvers, calls };
}

/** Let queued microtasks (promise `.then`s) run. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('async validation — pending and asyncError', () => {
  it('never becomes pending when every validator is synchronous', async () => {
    const form = createForm({
      initialValues: { name: '' },
      validators: { name: required() },
    });
    form.field('name').value.set('Ada');
    expect(form.field('name').pending.get()).toBe(false);
    expect(form.field('name').asyncError.get()).toBeUndefined();
    await settle();
    expect(form.field('name').pending.get()).toBe(false);
  });

  it('sets pending while an async validator runs, then records its error', async () => {
    const { validate, resolvers } = deferredValidator();
    const form = createForm({
      initialValues: { handle: '' },
      validators: { handle: validate },
    });
    form.field('handle').value.set('taken');
    expect(form.field('handle').pending.get()).toBe(true);
    expect(form.field('handle').asyncError.get()).toBeUndefined();
    expect(form.field('handle').valid.get()).toBe(true); // not yet known

    resolvers[0]!('That handle is taken');
    await settle();
    expect(form.field('handle').pending.get()).toBe(false);
    expect(form.field('handle').asyncError.get()).toBe('That handle is taken');
    expect(form.field('handle').valid.get()).toBe(false);
    expect(form.errors.get().handle).toBe('That handle is taken');
    expect(form.valid.get()).toBe(false);
  });

  it('clears asyncError when a later value passes', async () => {
    const { validate, resolvers } = deferredValidator();
    const form = createForm({
      initialValues: { handle: '' },
      validators: { handle: validate },
    });
    form.field('handle').value.set('taken');
    resolvers[0]!('That handle is taken');
    await settle();
    expect(form.field('handle').asyncError.get()).toBe('That handle is taken');

    form.field('handle').value.set('free');
    resolvers[1]!(undefined);
    await settle();
    expect(form.field('handle').asyncError.get()).toBeUndefined();
    expect(form.field('handle').valid.get()).toBe(true);
  });

  it('does not run async validators when a synchronous one already failed', async () => {
    const { validate, calls } = deferredValidator();
    const form = createForm({
      initialValues: { handle: '' },
      validators: { handle: [required(), validate] },
    });
    form.field('handle').value.set('');
    expect(form.field('handle').error.get()).toBe('This field is required');
    expect(calls).toEqual([]);
    expect(form.field('handle').pending.get()).toBe(false);
  });

  it('treats a rejected validator as a validation failure, not a crash', async () => {
    const form = createForm({
      initialValues: { handle: '' },
      validators: {
        handle: () => Promise.reject(new Error('network down')),
      },
    });
    form.field('handle').value.set('x');
    await settle();
    expect(form.field('handle').pending.get()).toBe(false);
    expect(form.field('handle').asyncError.get()).toBe('Validation failed');
    expect(form.field('handle').valid.get()).toBe(false);
  });
});

describe('async validation — staleness (last run wins)', () => {
  it('discards an older resolution that settles after a newer one', async () => {
    const { validate, resolvers } = deferredValidator();
    const form = createForm({
      initialValues: { handle: '' },
      validators: { handle: validate },
    });

    form.field('handle').value.set('first');
    form.field('handle').value.set('second');

    // Deliberately reversed: the NEWER run resolves first, the older one later.
    resolvers[1]!('second is bad');
    await settle();
    expect(form.field('handle').asyncError.get()).toBe('second is bad');

    resolvers[0]!('first is bad');
    await settle();
    // The stale verdict must NOT overwrite the newer one.
    expect(form.field('handle').asyncError.get()).toBe('second is bad');
    expect(form.field('handle').pending.get()).toBe(false);
  });

  it('keeps the newest verdict when the newest run is the one that passes', async () => {
    const { validate, resolvers } = deferredValidator();
    const form = createForm({
      initialValues: { handle: '' },
      validators: { handle: validate },
    });

    form.field('handle').value.set('first');
    form.field('handle').value.set('second');

    resolvers[1]!(undefined); // newer passes first
    await settle();
    expect(form.field('handle').asyncError.get()).toBeUndefined();
    expect(form.field('handle').pending.get()).toBe(false);

    resolvers[0]!('first is bad'); // stale failure arrives late
    await settle();
    expect(form.field('handle').asyncError.get()).toBeUndefined();
    expect(form.field('handle').valid.get()).toBe(true);
  });

  it('does not throw or write when disposed mid-flight', async () => {
    const { validate, resolvers } = deferredValidator();
    const form = createForm({
      initialValues: { handle: '' },
      validators: { handle: validate },
    });
    form.field('handle').value.set('pending');
    expect(form.field('handle').pending.get()).toBe(true);

    expect(() => form.dispose()).not.toThrow();
    resolvers[0]!('late verdict');
    await expect(settle()).resolves.toBeUndefined();
    // The disposed form's state must not have been written by the late verdict.
    expect(form.field('handle').asyncError.get()).toBeUndefined();
    expect(form.field('handle').pending.get()).toBe(false);
  });
});

describe('async validation — reset', () => {
  it('clears pending and asyncError', async () => {
    const { validate, resolvers } = deferredValidator();
    const form = createForm({
      initialValues: { handle: 'seed' },
      validators: { handle: validate },
    });
    form.field('handle').value.set('taken');
    resolvers[0]!('taken');
    await settle();
    expect(form.field('handle').asyncError.get()).toBe('taken');

    form.reset();
    expect(form.field('handle').pending.get()).toBe(false);
    expect(form.field('handle').asyncError.get()).toBeUndefined();
    expect(form.field('handle').value.get()).toBe('seed');
  });
});
