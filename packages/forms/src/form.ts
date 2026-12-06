/**
 * Reactive form model built entirely on `@streetui/state` signals.
 *
 * There is no second state system here: every piece of form state (`values`,
 * `errors`, `touched`, `dirty`, `valid`, submission status) is a signal or a
 * derived signal, so it composes with the renderer's existing reactive
 * bindings. A field's `value` is a writable `Signal<V>`, which plugs straight
 * into the DSL's `input({ bind })` — typing updates form state and programmatic
 * updates update the input, through the one binding the renderer already wires.
 *
 * Values are no longer restricted to strings: `FormValues` is
 * `Record<string, unknown>`, and each field's value type is derived from the
 * form's own `T` (`field('agree').value` is `Signal<boolean>` when `agree` is a
 * boolean). Existing `createForm<{ name: string }>` call sites keep
 * `Signal<string>` with no edits.
 *
 * Validation has a synchronous core plus an optional asynchronous layer. The
 * synchronous verdict is always available (and keeps `form.valid` a plain
 * `ReadonlySignal<boolean>`); asynchronous validators run in the background and
 * are tracked per field as `pending` / `asyncError`, with last-run-wins
 * supersession so a slow earlier check can never overwrite a newer verdict.
 */

import {
  signal,
  derived,
  batch,
  DerivedSignal,
  type Signal,
  type ReadonlySignal,
  type Unsubscribe,
} from '@streetui/state';
import { type Validator, runValidators } from './validators.js';
import { runSyncPrefix, validatorList } from './validation-internals.js';

/**
 * Form values are a flat record; each field keeps the type declared in `T`.
 *
 * This is the *loose* public alias (useful for helper signatures). The form
 * factory does not constrain on it — `Record<string, unknown>` rejects a normal
 * `interface Values { name: string }` because interfaces get no implicit index
 * signature (M18 C6). Internal generics use {@link FormModel} instead.
 */
export type FormValues = Record<string, unknown>;

/** A form model: any plain object shape, no index signature required. */
export type FormModel = object;

/**
 * The field names a model exposes.
 *
 * For a concrete model this is `keyof T & string`. When `T` is unbound — e.g.
 * `ReturnType<typeof createForm>`, where TypeScript instantiates the generic
 * with its constraint rather than its default — `keyof object` is `never`, so
 * the name set falls back to `string`: an unknown model can address any field.
 *
 * Prefer naming the model (`Form<MyValues>`); see {@link createForm} for why
 * `ReturnType` is not a portable form type.
 */
export type FormKey<T> = keyof T extends never ? string : keyof T & string;

/**
 * The value type of field `K` on model `T`.
 *
 * Falls back to `unknown` when `K` is not a key of `T` (the unbound-model case
 * above), so a field read through a loose reference stays assignable-safe.
 */
export type FormFieldValue<T, K extends string> = K extends keyof T ? T[K] : unknown;

/** One field's reactive state and setters. `V` defaults to `string` for text fields. */
export interface Field<V = string> {
  readonly name: string;
  /** Writable value signal — pass to `input({ bind: field.value })`. */
  readonly value: Signal<V>;
  /**
   * Current **synchronous** validation error, or `undefined` when the field
   * passes every synchronous validator. Asynchronous verdicts live in
   * `asyncError`; use `error ?? asyncError` for display.
   */
  readonly error: ReadonlySignal<string | undefined>;
  /** Latest asynchronous validation verdict, or `undefined` when there is none. */
  readonly asyncError: ReadonlySignal<string | undefined>;
  /** True while an asynchronous validator for the current value is in flight. */
  readonly pending: ReadonlySignal<boolean>;
  /** True once the field has received a genuine user interaction. */
  readonly touched: ReadonlySignal<boolean>;
  /** True when the value differs from its initial value. */
  readonly dirty: ReadonlySignal<boolean>;
  /** True when the field has neither a synchronous nor an asynchronous error. */
  readonly valid: ReadonlySignal<boolean>;
  /** Programmatically set the value (does not mark the field touched). */
  setValue(next: V): void;
  /** Force the touched flag (defaults to true). */
  markTouched(touched?: boolean): void;
  /** Restore this field's initial value and clear its touched/async state. */
  reset(): void;
}

export type FormValidators<T extends FormModel = FormValues> = {
  readonly [K in keyof T]?: Validator<T[K]> | ReadonlyArray<Validator<T[K]>>;
};

export interface FormConfig<T extends FormModel = FormValues> {
  readonly initialValues: T;
  readonly validators?: FormValidators<T>;
  /** Called by `submit()` once all fields are valid. May be async. */
  readonly onSubmit?: (values: T) => void | Promise<void>;
}

export type SubmitStatus = 'idle' | 'submitting' | 'success' | 'error' | 'validationFailed';

/** Outcome of `submit()`. Awaiting it is optional; ignoring it still compiles. */
export type SubmitResult<T extends FormModel = FormValues> =
  | { readonly ok: true; readonly values: T }
  | { readonly ok: false; readonly reason: 'invalid' | 'error'; readonly error?: unknown };

export interface Form<T extends FormModel> {
  readonly values: ReadonlySignal<T>;
  /**
   * Per-field error map. A field appears when it has a synchronous **or** an
   * asynchronous error; asynchronous verdicts that have not settled yet are
   * absent (they are represented by `field.pending`).
   */
  readonly errors: ReadonlySignal<Partial<Record<keyof T, string>>>;
  readonly touched: ReadonlySignal<Partial<Record<keyof T, boolean>>>;
  readonly dirty: ReadonlySignal<boolean>;
  /** True when no field has a synchronous or settled asynchronous error. */
  readonly valid: ReadonlySignal<boolean>;
  readonly submitting: ReadonlySignal<boolean>;
  readonly submitted: ReadonlySignal<boolean>;
  readonly status: ReadonlySignal<SubmitStatus>;
  readonly submitError: ReadonlySignal<unknown>;
  /** Access the reactive state + setters for one field. */
  field<K extends FormKey<T>>(name: K): Field<FormFieldValue<T, K>>;
  /** Merge a partial set of values in (does not mark fields touched). */
  setValues(partial: Partial<T>): void;
  /**
   * Validate, mark all fields touched, then run `onSubmit` if valid.
   *
   * Awaits any in-flight asynchronous validation first. Concurrent calls while a
   * submission is running return the same promise, so `onSubmit` runs once.
   */
  submit(): Promise<SubmitResult<T>>;
  /** Restore initial values and clear errors/touched/dirty/submission state. */
  reset(): void;
  /** Tear down all field subscriptions and derived signals. */
  dispose(): void;
}

interface FieldInternal<V> {
  readonly api: Field<V>;
  readonly value: Signal<V>;
  readonly touched: Signal<boolean>;
  readonly error: DerivedSignal<string | undefined>;
  readonly asyncError: Signal<string | undefined>;
  readonly pending: Signal<boolean>;
  readonly valid: DerivedSignal<boolean>;
  readonly dirty: DerivedSignal<boolean>;
  readonly initial: V;
  readonly validators: ReadonlyArray<Validator<V>>;
  readonly unsub: Unsubscribe;
  /** Supersede any in-flight asynchronous validation and clear its state. */
  cancelAsync(): void;
  /** Start asynchronous validation for `next` (no-op when none is configured). */
  triggerAsync(next: V): void;
  /** Resolves when the currently in-flight asynchronous check settles. */
  pendingPromise(): Promise<void> | null;
  /**
   * Invalidate any in-flight asynchronous run so a late resolution can never
   * write into a torn-down form. Used by `dispose()` and `reset()`.
   */
  invalidate(): void;
}

/** Structural equality with value comparison for flat arrays (D12). */
function equalValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => Object.is(item, b[index]));
  }
  return Object.is(a, b);
}

/**
 * Create a reactive form.
 *
 * Named interfaces are accepted: the constraint is structural, not an index
 * signature (M18 C6).
 *
 * Note that `ReturnType<typeof createForm>` is **not** a portable form type:
 * TypeScript instantiates an unapplied generic signature with its *constraint*,
 * so it yields `Form<object>` (the default value is not used). `Form<T>` is
 * invariant in `T` through `field`'s generic parameter, so a `Form<{ email:
 * string }>` is not assignable to it, and fields read through it lose precision
 * (`Field<unknown>` via the `FormKey`/`FormFieldValue` fallbacks). Name the model
 * explicitly instead: `Form<MyValues>`.
 */
export function createForm<T extends FormModel = FormValues>(config: FormConfig<T>): Form<T> {
  const names = Object.keys(config.initialValues) as Array<keyof T & string>;
  const validators = config.validators ?? ({} as FormValidators<T>);

  // While true, value changes originate from setValues()/reset() and must NOT
  // mark a field touched. Batch flushes run synchronously inside batch(), i.e.
  // before this flag is reset, so guarding around batch() is sound.
  let programmatic = false;
  let disposed = false;

  const fields = new Map<string, FieldInternal<unknown>>();

  for (const name of names) {
    // Keys come from Object.keys(initialValues), so the value is always present;
    // the assertion defeats noUncheckedIndexedAccess widening to `| undefined`.
    const initial = config.initialValues[name] as unknown;
    const list = validatorList(validators[name]);

    const value = signal<unknown>(initial);
    const touched = signal<boolean>(false);
    const asyncError = signal<string | undefined>(undefined);
    const pending = signal<boolean>(false);

    const error = derived<string | undefined>(() =>
      runValidators(value.get(), list as ReadonlyArray<Validator<unknown>>),
    );
    const valid = derived<boolean>(
      () => error.get() === undefined && asyncError.get() === undefined,
    );
    const dirty = derived<boolean>(() => !equalValue(value.get(), initial));

    // Monotonic run id: only the newest asynchronous check may write state.
    let runId = 0;
    let inFlight: Promise<void> | null = null;

    const cancelAsync = (): void => {
      runId++;
      inFlight = null;
      if (pending.peek()) pending.set(false);
      if (asyncError.peek() !== undefined) asyncError.set(undefined);
    };

    const triggerAsync = (next: unknown): void => {
      if (list.length === 0) return;
      const outcome = runSyncPrefix(next, list as ReadonlyArray<Validator<unknown>>);
      if (outcome.kind !== 'async') {
        cancelAsync();
        return;
      }
      const myRun = ++runId;
      pending.set(true);
      const settled = outcome.verdict.then(
        (verdict) => {
          if (disposed || myRun !== runId) return;
          batch(() => {
            asyncError.set(verdict);
            pending.set(false);
          });
        },
        () => {
          // A rejected validator is a validation failure, never a form crash.
          if (disposed || myRun !== runId) return;
          batch(() => {
            asyncError.set('Validation failed');
            pending.set(false);
          });
        },
      );
      inFlight = settled;
    };

    // Mark touched on the first genuine (non-programmatic) value change and kick
    // off asynchronous validation for the new value. Programmatic writes
    // (`setValues`/`reset`) never start an asynchronous check: `submit()`
    // recomputes it, and `reset()` must leave `pending`/`asyncError` cleared.
    const unsub = value.subscribe((next) => {
      if (!programmatic) touched.set(true);
      if (!programmatic && !disposed) triggerAsync(next);
    });

    const api: Field<unknown> = {
      name,
      value,
      error,
      asyncError,
      pending,
      touched,
      dirty,
      valid,
      setValue(next: unknown): void {
        value.set(next);
      },
      markTouched(next = true): void {
        touched.set(next);
      },
      reset(): void {
        programmatic = true;
        try {
          batch(() => {
            cancelAsync();
            value.set(initial);
            touched.set(false);
          });
        } finally {
          programmatic = false;
        }
      },
    };

    fields.set(name, {
      api,
      value,
      touched,
      error,
      asyncError,
      pending,
      valid,
      dirty,
      initial,
      validators: list as ReadonlyArray<Validator<unknown>>,
      unsub,
      cancelAsync,
      triggerAsync,
      pendingPromise: () => inFlight,
      invalidate: () => {
        runId++;
        inFlight = null;
        if (pending.peek()) pending.set(false);
        if (asyncError.peek() !== undefined) asyncError.set(undefined);
      },
    });
  }

  const field = (name: string): FieldInternal<unknown> => {
    const f = fields.get(name);
    if (f === undefined) throw new Error(`Unknown form field: ${name}`);
    return f;
  };

  const fieldApi = <K extends FormKey<T>>(name: K): Field<FormFieldValue<T, K>> =>
    field(name).api as Field<FormFieldValue<T, K>>;

  const values = derived<T>(() => {
    const out: Record<string, unknown> = {};
    for (const name of names) out[name] = field(name).value.get();
    return out as T;
  });

  const errors = derived<Partial<Record<keyof T, string>>>(() => {
    const out: Partial<Record<keyof T, string>> = {};
    for (const name of names) {
      const f = field(name);
      const message = f.error.get() ?? f.asyncError.get();
      if (message !== undefined) out[name] = message;
    }
    return out;
  });

  const touchedMap = derived<Partial<Record<keyof T, boolean>>>(() => {
    const out: Partial<Record<keyof T, boolean>> = {};
    for (const name of names) out[name] = field(name).touched.get();
    return out;
  });

  const dirty = derived<boolean>(() => names.some((n) => field(n).dirty.get()));
  const valid = derived<boolean>(() => names.every((n) => field(n).valid.get()));

  const status = signal<SubmitStatus>('idle');
  const submitting = derived<boolean>(() => status.get() === 'submitting');
  const submitted = derived<boolean>(() => status.get() === 'success');
  const submitError = signal<unknown>(undefined);

  let submission: Promise<SubmitResult<T>> | null = null;

  function setValues(partial: Partial<T>): void {
    programmatic = true;
    try {
      batch(() => {
        for (const name of names) {
          const next = partial[name];
          if (next !== undefined) field(name).value.set(next);
        }
      });
    } finally {
      programmatic = false;
    }
  }

  function reset(): void {
    programmatic = true;
    try {
      batch(() => {
        for (const name of names) {
          const f = field(name);
          f.cancelAsync();
          f.value.set(f.initial);
          f.touched.set(false);
        }
        status.set('idle');
        submitError.set(undefined);
      });
    } finally {
      programmatic = false;
    }
    submission = null;
  }

  /** Await every in-flight asynchronous validation so validity is final. */
  async function awaitPendingValidations(): Promise<void> {
    for (;;) {
      const waiting = names
        .map((name) => field(name))
        .filter((f) => f.pending.peek())
        .map((f) => f.pendingPromise())
        .filter((p): p is Promise<void> => p !== null);
      if (waiting.length === 0) return;
      await Promise.all(waiting);
    }
  }

  async function runSubmit(release: () => void): Promise<SubmitResult<T>> {
    // Touch every field so validation errors become visible on submit attempts.
    batch(() => {
      for (const name of names) field(name).touched.set(true);
    });
    // Refresh asynchronous validation for the current values, then wait for it
    // so the validity decision below is authoritative (not a stale pass). The
    // await is skipped entirely when nothing is in flight, so a form with only
    // synchronous validators still enters `'submitting'` synchronously.
    for (const name of names) {
      const f = field(name);
      if (f.validators.length > 0) f.triggerAsync(f.value.peek());
    }
    if (names.some((name) => field(name).pending.peek())) {
      await awaitPendingValidations();
    }

    if (!valid.peek()) {
      // Invalid — surface field errors without entering the submitting lifecycle.
      // The guard is released synchronously so a resubmit in the same tick runs
      // a fresh attempt instead of observing this settled promise.
      status.set('validationFailed');
      release();
      return { ok: false, reason: 'invalid' };
    }

    submitError.set(undefined);
    status.set('submitting');
    try {
      await config.onSubmit?.(values.peek());
      status.set('success');
      return { ok: true, values: values.peek() };
    } catch (err) {
      submitError.set(err);
      status.set('error');
      return { ok: false, reason: 'error', error: err };
    } finally {
      release();
    }
  }

  function submit(): Promise<SubmitResult<T>> {
    // Double-submit guard: concurrent calls share the one in-flight run, so
    // `onSubmit` executes exactly once and every caller sees the same result.
    if (submission !== null) return submission;
    let resolveRun: (result: SubmitResult<T>) => void = () => undefined;
    const run = new Promise<SubmitResult<T>>((resolve) => {
      resolveRun = resolve;
    });
    // Publish the guard before the run starts: `runSubmit` executes its
    // synchronous prefix immediately, and may release the guard before it
    // returns a promise (invalid form with sync-only validators).
    const release = (): void => {
      if (submission === run) submission = null;
    };
    submission = run;
    void runSubmit(release).then(
      (result) => {
        release();
        resolveRun(result);
      },
      (err: unknown) => {
        release();
        resolveRun({ ok: false, reason: 'error', error: err });
      },
    );
    return run;
  }

  function dispose(): void {
    disposed = true;
    for (const f of fields.values()) {
      f.unsub();
      f.invalidate();
      f.error.dispose();
      f.valid.dispose();
      f.dirty.dispose();
    }
    values.dispose();
    errors.dispose();
    touchedMap.dispose();
    dirty.dispose();
    valid.dispose();
    submitting.dispose();
    submitted.dispose();
    submission = null;
  }

  return {
    values,
    errors,
    touched: touchedMap,
    dirty,
    valid,
    submitting,
    submitted,
    status,
    submitError,
    field: fieldApi,
    setValues,
    submit,
    reset,
    dispose,
  };
}
