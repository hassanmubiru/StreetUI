/**
 * StreetUI async resources — framework-native asynchronous data.
 *
 * A `resource` wraps a Promise-returning loader and exposes its lifecycle as
 * ordinary StreetUI signals (status / data / error), so it composes with
 * `derived`, `effect`, `when()`, `listOf` and the renderer with no second
 * reactive system.
 *
 * State machine:
 *
 *   idle ──(load)──▶ loading ──(resolve)──▶ success
 *                      │
 *                      └────(reject)──────▶ error
 *
 * Refetch keeps the previously-loaded `data` visible while `status` is
 * `'loading'` again (see `isRefetching`) — there is no separate `'refetching'`
 * status; it is expressed through `status === 'loading'` with `data` still set.
 *
 * The resource is transport-agnostic: the loader is any function returning a
 * value or a Promise. When it accepts the provided `AbortSignal`, in-flight
 * work is cancelled on `dispose()` or when a newer request supersedes it.
 */

import { signal, derived, batch, type ReadonlySignal, type Unsubscribe } from './signal.js';

export type ResourceStatus = 'idle' | 'loading' | 'success' | 'error';

/** Context handed to the loader; carries an AbortSignal for cancellation. */
export interface ResourceLoaderContext {
  readonly signal: AbortSignal;
}

/**
 * Retry policy for a {@link Resource}.
 *
 * Only loader *throws* are retried. A self-initiated `AbortError` (from
 * `dispose()` or a superseding request) ends the run silently and is never
 * retried. Backoff is exponential — `baseDelayMs * 2^(attempt - 1)` where
 * `attempt` starts at 1 — capped at `maxDelayMs`. `jitter` spreads the delay
 * across `[0, delay]` (full jitter) to avoid synchronised retries.
 */
export interface ResourceRetryOptions {
  /** Total attempts including the first. Defaults to `3`. Must be ≥ 1. */
  readonly maxAttempts?: number | undefined;
  /** Delay before the second attempt, doubled each time. Defaults to `250`. */
  readonly baseDelayMs?: number | undefined;
  /** Upper bound on a single backoff delay. Defaults to `30_000`. */
  readonly maxDelayMs?: number | undefined;
  /** Apply full jitter (random in `[0, delay]`). Defaults to `false`. */
  readonly jitter?: boolean | undefined;
  /** Additional predicate — return `false` to stop retrying this error. */
  readonly retryOn?: ((error: unknown) => boolean) | undefined;
}

/** Any value-or-Promise producing function. Receives an abort-aware context. */
export type ResourceLoader<T> = (ctx: ResourceLoaderContext) => Promise<T> | T;

export interface ResourceOptions<T = unknown> {
  /** Load immediately on creation. Defaults to `true`. When `false`, stays `idle` until `refetch()`. */
  readonly immediate?: boolean;
  /**
   * Retry policy for failed loads. When omitted, a failing load sets `'error'`
   * on the first attempt — exactly the pre-retry behaviour. Retries apply only to
   * loader throws; a self-initiated abort is never retried.
   */
  readonly retry?: ResourceRetryOptions | undefined;
  /**
   * Explicit reactive dependencies. When any listed signal changes, the
   * resource refetches. Dependencies are explicit (not auto-tracked from the
   * loader body) so there is no risk of an accidental infinite refetch loop.
   */
  readonly watch?: ReadonlyArray<ReadonlySignal<unknown>>;
  /**
   * Optional teardown registrar (e.g. a route's `ctx.onCleanup`). When given,
   * the resource registers its own `dispose` so it is cleaned up automatically
   * when its owner is removed.
   */
  readonly onCleanup?: (fn: () => void) => void;
  /**
   * Server-provided initial value for hydration. When present the resource
   * starts in `'success'` with this data already visible, and the initial
   * auto-load is skipped (so the client does not refetch data the server
   * already resolved). This is the client half of SSR resource transfer; the
   * server side awaits `refetch()` before serializing. Set `immediate: true`
   * explicitly to force a client refetch anyway.
   */
  readonly initialData?: T;
  /** Server-provided initial error for hydration (mirrors `initialData`). */
  readonly initialError?: unknown;
  /**
   * Explicit initial status override. Rarely needed — inferred as `'success'`
   * from `initialData` or `'error'` from `initialError`.
   */
  readonly initialStatus?: ResourceStatus;
}

export interface Resource<T> {
  /** Reactive lifecycle status. */
  readonly status: ReadonlySignal<ResourceStatus>;
  /** The last successfully-loaded value, or `undefined` before first success. */
  readonly data: ReadonlySignal<T | undefined>;
  /** The most recent error, or `undefined` when there is none. Typed `unknown` — never `any`. */
  readonly error: ReadonlySignal<unknown>;
  /** Convenience: `status === 'loading'`. */
  readonly loading: ReadonlySignal<boolean>;
  /** Convenience: loading while previously-loaded data is still present (a refetch). */
  readonly isRefetching: ReadonlySignal<boolean>;
  /** Trigger a new request. Resolves when the request settles (or is superseded). */
  refetch(): Promise<void>;
  /** Cancel in-flight work, drop watchers, and ignore any late results. Idempotent. */
  dispose(): void;
}

/** True for an abort we initiated (so it is not surfaced as a real error). */
function isAbortError(err: unknown): boolean {
  return (
    err instanceof Error && err.name === 'AbortError'
  ) || (
    typeof DOMException !== 'undefined' && err instanceof DOMException && err.name === 'AbortError'
  );
}

export function resource<T>(loader: ResourceLoader<T>, options: ResourceOptions<T> = {}): Resource<T> {
  // Seed hydrated initial state (SSR transfer). `initialStatus` wins if given,
  // otherwise infer success/error from the provided value.
  const hasInitial =
    options.initialData !== undefined ||
    options.initialError !== undefined ||
    options.initialStatus !== undefined;

  const seededStatus: ResourceStatus =
    options.initialStatus ??
    (options.initialData !== undefined
      ? 'success'
      : options.initialError !== undefined
        ? 'error'
        : 'idle');

  const status = signal<ResourceStatus>(seededStatus);
  const data = signal<T | undefined>(options.initialData);
  const error = signal<unknown>(options.initialError);

  const loading = derived<boolean>(() => status.get() === 'loading');
  const isRefetching = derived<boolean>(() => status.get() === 'loading' && data.get() !== undefined);

  let disposed = false;
  /** Monotonic request id — only the newest request may write state (race guard). */
  let runId = 0;
  let controller: AbortController | null = null;
  /** Pending backoff timer, cleared on dispose/supersede so no run outlives its owner. */
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  // Resolve the retry policy once. No `retry` option ⇒ exactly one attempt
  // (today's behaviour, byte-identical). With `retry` present, `maxAttempts`
  // defaults to 3 and is clamped to ≥ 1 so an accidental 0 still runs the
  // initial attempt; `maxDelayMs` is clamped to ≥ 0.
  const maxAttempts =
    options.retry === undefined
      ? 1
      : Math.max(1, Math.floor(options.retry.maxAttempts ?? 3));
  const baseDelayMs = Math.max(0, options.retry?.baseDelayMs ?? 250);
  const maxDelayMs = Math.max(0, options.retry?.maxDelayMs ?? 30_000);
  const useJitter = options.retry?.jitter ?? false;
  const retryOn = options.retry?.retryOn;

  /** Backoff delay before `attempt` (attempt ≥ 2): base * 2^(attempt-2), capped. */
  const backoffMs = (attempt: number): number => {
    const raw = baseDelayMs * 2 ** Math.max(0, attempt - 2);
    const capped = Math.min(raw, maxDelayMs);
    return useJitter ? Math.random() * capped : capped;
  };

  const clearRetryTimer = (): void => {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const load = async (): Promise<void> => {
    if (disposed) return;

    // Supersede any in-flight request: abort it, cancel a pending backoff, and
    // bump the run id so any late resolution from the old run is ignored.
    controller?.abort();
    clearRetryTimer();
    const myRun = ++runId;
    const myController = new AbortController();
    controller = myController;

    // Enter loading. Preserve `data` (so a refetch keeps showing the old value)
    // and clear any previous error.
    batch(() => {
      error.set(undefined);
      status.set('loading');
    });

    for (let attempt = 1; ; attempt++) {
      try {
        const result = await loader({ signal: myController.signal });
        // Ignore stale or cancelled resolutions.
        if (disposed || myRun !== runId) return;
        batch(() => {
          data.set(result);
          error.set(undefined);
          status.set('success');
        });
        return;
      } catch (err) {
        if (disposed || myRun !== runId) return;
        // A self-initiated abort is not a user-visible error and is never retried.
        if (isAbortError(err)) return;

        const canRetry =
          attempt < maxAttempts &&
          (retryOn === undefined || retryOn(err) === true);

        if (!canRetry) {
          batch(() => {
            error.set(err);
            status.set('error');
          });
          return;
        }

        // Wait out the backoff, then loop for the next attempt. Awaiting a timer
        // keeps `refetch()`'s promise pending until the final attempt settles —
        // which is what a caller awaiting `refetch()` expects. The wait resolves
        // (never rejects) on abort; the guards below end the run instead.
        await new Promise<void>((resolve) => {
          retryTimer = setTimeout(() => {
            retryTimer = null;
            resolve();
          }, backoffMs(attempt + 1));
          myController.signal.addEventListener(
            'abort',
            () => {
              clearRetryTimer();
              resolve();
            },
            { once: true },
          );
        });

        // Re-check after the wait: a dispose/supersede during backoff must not
        // start another attempt.
        if (disposed || myRun !== runId) return;
        if (myController.signal.aborted) return;
      }
    }
  };

  const refetch = (): Promise<void> => load();

  // Explicit reactive dependencies: refetch when any watched signal changes.
  const watchUnsubs: Unsubscribe[] = [];
  if (options.watch !== undefined) {
    for (const dep of options.watch) {
      watchUnsubs.push(
        dep.subscribe(() => {
          if (!disposed) void load();
        }),
      );
    }
  }

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    clearRetryTimer();
    controller?.abort();
    controller = null;
    for (const unsub of watchUnsubs) unsub();
    watchUnsubs.length = 0;
  };

  if (options.onCleanup !== undefined) {
    options.onCleanup(dispose);
  }

  // Auto-load on creation unless disabled. When hydrated initial state is
  // present we skip the initial load by default (the server already resolved
  // it); an explicit `immediate: true` still forces a refetch.
  if (options.immediate === true || (options.immediate !== false && !hasInitial)) {
    void load();
  }

  return {
    status,
    data,
    error,
    loading,
    isRefetching,
    refetch,
    dispose,
  };
}
