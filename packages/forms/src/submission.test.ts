/**
 * Stage 2 — submission lifecycle (D6).
 *
 * Covers the additive behaviours: the `validationFailed` outcome, the
 * double-submit guard returning the same in-flight promise, waiting for a
 * pending asynchronous validator before deciding validity, and the structured
 * `SubmitResult` on both the success and error paths.
 */

import { describe, it, expect, vi } from 'vitest';
import { createForm } from './form.js';
import { required, minLength } from './validators.js';

/** A manually-resolvable async validator. */
function deferredValidator() {
  const resolvers: Array<(verdict: string | undefined) => void> = [];
  const validate = (): Promise<string | undefined> =>
    new Promise<string | undefined>((resolve) => {
      resolvers.push(resolve);
    });
  return { validate, resolvers };
}

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('submit — validationFailed', () => {
  it('enters validationFailed (not idle) and never calls onSubmit', async () => {
    const onSubmit = vi.fn();
    const form = createForm({
      initialValues: { name: '' },
      validators: { name: required() },
      onSubmit,
    });
    const result = await form.submit();
    expect(result).toEqual({ ok: false, reason: 'invalid' });
    expect(form.status.get()).toBe('validationFailed');
    expect(form.submitting.get()).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(form.field('name').touched.get()).toBe(true);
  });

  it('recovers to success after the invalid value is corrected', async () => {
    const form = createForm({
      initialValues: { name: '' },
      validators: { name: required() },
      onSubmit: () => {},
    });
    await form.submit();
    expect(form.status.get()).toBe('validationFailed');
    form.field('name').value.set('Ada');
    const result = await form.submit();
    expect(result).toEqual({ ok: true, values: { name: 'Ada' } });
    expect(form.status.get()).toBe('success');
  });
});

describe('submit — double-submit guard', () => {
  it('runs onSubmit exactly once and resolves both callers identically', async () => {
    let release!: () => void;
    const onSubmit = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const form = createForm({
      initialValues: { name: 'Ada' },
      onSubmit,
    });

    const first = form.submit();
    const second = form.submit();
    expect(form.submitting.get()).toBe(true);
    release();
    const [a, b] = await Promise.all([first, second]);

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(a).toEqual({ ok: true, values: { name: 'Ada' } });
    expect(b).toEqual(a);
    expect(form.status.get()).toBe('success');
  });

  it('allows a fresh submission after the in-flight one settles', async () => {
    const onSubmit = vi.fn();
    const form = createForm({ initialValues: { name: 'Ada' }, onSubmit });
    await form.submit();
    await form.submit();
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });
});

describe('submit — asynchronous validation', () => {
  it('waits for a pending async validator before deciding', async () => {
    const { validate, resolvers } = deferredValidator();
    const onSubmit = vi.fn();
    const form = createForm({
      initialValues: { handle: 'taken' },
      validators: { handle: validate },
      onSubmit,
    });

    const pending = form.submit();
    await settle();
    // Still deciding: the async verdict has not arrived, so no submit ran.
    expect(onSubmit).not.toHaveBeenCalled();
    expect(form.status.get()).toBe('idle');

    resolvers[0]!('That handle is taken');
    const result = await pending;
    expect(result).toEqual({ ok: false, reason: 'invalid' });
    expect(form.status.get()).toBe('validationFailed');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(form.field('handle').asyncError.get()).toBe('That handle is taken');
  });

  it('submits once the pending async validator passes', async () => {
    const { validate, resolvers } = deferredValidator();
    const onSubmit = vi.fn();
    const form = createForm({
      initialValues: { handle: 'free' },
      validators: { handle: validate },
      onSubmit,
    });

    const pending = form.submit();
    await settle();
    resolvers[0]!(undefined);
    const result = await pending;
    expect(result).toEqual({ ok: true, values: { handle: 'free' } });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe('submit — SubmitResult error path', () => {
  it('returns { ok: false, reason: "error" } and keeps submitError', async () => {
    const boom = new Error('server down');
    const form = createForm({
      initialValues: { name: 'Ada' },
      validators: { name: [required(), minLength(2)] },
      onSubmit: () => {
        throw boom;
      },
    });
    const result = await form.submit();
    expect(result).toEqual({ ok: false, reason: 'error', error: boom });
    expect(form.status.get()).toBe('error');
    expect(form.submitError.get()).toBe(boom);
    expect(form.submitted.get()).toBe(false);
  });

  it('passes the typed values snapshot to onSubmit', async () => {
    const seen: Array<{ name: string; agree: boolean }> = [];
    const form = createForm<{ name: string; agree: boolean }>({
      initialValues: { name: 'Ada', agree: true },
      onSubmit: (values) => {
        seen.push(values);
      },
    });
    const result = await form.submit();
    expect(seen).toEqual([{ name: 'Ada', agree: true }]);
    expect(result).toEqual({ ok: true, values: { name: 'Ada', agree: true } });
  });
});

describe('submit — reset', () => {
  it('clears the submission guard and returns to idle', async () => {
    const form = createForm({
      initialValues: { name: '' },
      validators: { name: required() },
      onSubmit: () => {},
    });
    await form.submit();
    expect(form.status.get()).toBe('validationFailed');
    form.reset();
    expect(form.status.get()).toBe('idle');
    form.field('name').value.set('Ada');
    await expect(form.submit()).resolves.toEqual({ ok: true, values: { name: 'Ada' } });
  });
});
