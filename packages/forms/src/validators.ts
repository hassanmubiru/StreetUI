/**
 * A small validation system: synchronous and asynchronous validators.
 *
 * A `Validator` maps a field value to an error message, or `undefined` when the
 * value is acceptable. It may return its verdict synchronously or as a
 * `Promise`. The built-ins cover the common string cases (`required`,
 * `minLength`, `maxLength`, `email`, `pattern`); anything else is a plain
 * function `(value: V) => string | undefined`.
 *
 * Validators for a field run in order and the FIRST error wins, so list
 * `required` first if a field is mandatory.
 *
 * `runValidators()` is the **synchronous** entry point: it calls validators in
 * order and returns the first error. A promise-returning validator is not
 * awaited there — the form model awaits the asynchronous remainder itself and
 * tracks it through `Field.pending` / `Field.asyncError` (see `form.ts`).
 *
 * The built-ins are deliberately string-only (`SyncValidator<string>`): passing
 * `required()` to a `boolean` field is a type error rather than a runtime
 * surprise. A value-aware check for a widened field is just a plain function,
 * e.g. `const pickOne: SyncValidator<string[]> = (v) => (v.length ? undefined : 'Pick one')`.
 */

/** A validator that returns its verdict synchronously. */
export type SyncValidator<V = string> = (value: V) => string | undefined;

/** A validator that returns its verdict asynchronously. */
export type AsyncValidator<V = string> = (value: V) => Promise<string | undefined>;

/**
 * Either flavour. Defaults to `string`, so a bare `Validator` in a form config
 * still means "a validator for a text field".
 */
export type Validator<V = string> = SyncValidator<V> | AsyncValidator<V>;

/** Fails when the trimmed value is empty. String fields only. */
export function required(message = 'This field is required'): SyncValidator<string> {
  return (value) => (value.trim().length === 0 ? message : undefined);
}

/** Fails when the value is shorter than `length` characters. String fields only. */
export function minLength(length: number, message?: string): SyncValidator<string> {
  return (value) =>
    value.length < length
      ? (message ?? `Must be at least ${length} characters`)
      : undefined;
}

/** Fails when the value is longer than `length` characters. String fields only. */
export function maxLength(length: number, message?: string): SyncValidator<string> {
  return (value) =>
    value.length > length
      ? (message ?? `Must be at most ${length} characters`)
      : undefined;
}

// Pragmatic, dependency-free email shape check (not a full RFC 5322 parser).
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Fails when a non-empty value is not a plausible email address. String fields only. */
export function email(message = 'Enter a valid email address'): SyncValidator<string> {
  return (value) => (value.length === 0 || EMAIL_RE.test(value) ? undefined : message);
}

/** Fails when a non-empty value does not match `regex`. String fields only. */
export function pattern(regex: RegExp, message = 'Invalid format'): SyncValidator<string> {
  return (value) => (value.length === 0 || regex.test(value) ? undefined : message);
}

/**
 * Run a validator (or ordered list) and return the first synchronous error.
 *
 * Promise-returning validators are not awaited here: reaching one ends the
 * synchronous pass with `undefined`, because the asynchronous verdict is not
 * knowable without blocking. The form model awaits it and exposes the result as
 * `Field.asyncError` while `Field.pending` is true.
 */
export function runValidators<V>(
  value: V,
  validators: Validator<V> | ReadonlyArray<Validator<V>> | undefined,
): string | undefined {
  if (validators === undefined) return undefined;
  const list = Array.isArray(validators) ? validators : [validators];
  for (const validate of list) {
    const verdict = validate(value);
    if (typeof verdict === 'string') return verdict;
    if (verdict !== undefined) {
      // Promise-returning validator: the form model awaits it. Observe the
      // rejection here so discarding it never becomes an unhandled rejection.
      void (verdict as Promise<string | undefined>).catch(() => undefined);
      return undefined;
    }
  }
  return undefined;
}
