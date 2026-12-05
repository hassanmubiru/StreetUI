/**
 * Resource retry policy (M16).
 *
 * `resource({ retry })` retries loader throws with exponential backoff, capped
 * attempts, optional full jitter, and an optional `retryOn` predicate. A
 * self-initiated abort is never retried. With no `retry` option the behaviour is
 * byte-identical to before (single attempt) — covered by the existing suite.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { resource } from './index.js';

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

afterEach(() => {
  vi.useRealTimers();
});

describe('resource — retry policy', () => {
  it('retries a transient failure then succeeds', async () => {
    let calls = 0;
    const loader = vi.fn(async () => {
      calls++;
      if (calls === 1) throw new Error('flaky');
      return 'ok';
    });

    const r = resource(loader, {
      immediate: false,
      retry: { maxAttempts: 3, baseDelayMs: 0 },
    });

    await r.refetch();
    expect(loader).toHaveBeenCalledTimes(2);
    expect(r.status.get()).toBe('success');
    expect(r.data.get()).toBe('ok');
    expect(r.error.get()).toBeUndefined();
    r.dispose();
  });

  it('gives up after maxAttempts and reports the final error once', async () => {
    const loader = vi.fn(async () => {
      throw new Error('always');
    });

    const r = resource(loader, {
      immediate: false,
      retry: { maxAttempts: 3, baseDelayMs: 0 },
    });

    await r.refetch();
    expect(loader).toHaveBeenCalledTimes(3);
    expect(r.status.get()).toBe('error');
    expect((r.error.get() as Error).message).toBe('always');
    expect(r.data.get()).toBeUndefined();
    r.dispose();
  });

  it('defaults to three attempts when retry is present without maxAttempts', async () => {
    const loader = vi.fn(async () => {
      throw new Error('nope');
    });

    const r = resource(loader, { immediate: false, retry: { baseDelayMs: 0 } });
    await r.refetch();
    expect(loader).toHaveBeenCalledTimes(3);
    r.dispose();
  });

  it('does not retry when no retry option is supplied (single attempt)', async () => {
    const loader = vi.fn(async () => {
      throw new Error('once');
    });

    const r = resource(loader, { immediate: false });
    await r.refetch();
    expect(loader).toHaveBeenCalledTimes(1);
    expect(r.status.get()).toBe('error');
    r.dispose();
  });

  it('stops retrying when retryOn returns false', async () => {
    const loader = vi.fn(async () => {
      throw new Error('fatal');
    });
    const retryOn = vi.fn(() => false);

    const r = resource(loader, {
      immediate: false,
      retry: { maxAttempts: 5, baseDelayMs: 0, retryOn },
    });

    await r.refetch();
    expect(loader).toHaveBeenCalledTimes(1);
    expect(retryOn).toHaveBeenCalledTimes(1);
    expect(r.status.get()).toBe('error');
    r.dispose();
  });

  it('honours retryOn returning true to allow the retry', async () => {
    let calls = 0;
    const loader = vi.fn(async () => {
      calls++;
      if (calls < 3) throw new Error('retryable');
      return 42;
    });
    const retryOn = vi.fn(() => true);

    const r = resource(loader, {
      immediate: false,
      retry: { maxAttempts: 5, baseDelayMs: 0, retryOn },
    });

    await r.refetch();
    expect(loader).toHaveBeenCalledTimes(3);
    expect(r.data.get()).toBe(42);
    expect(retryOn).toHaveBeenCalledTimes(2);
    r.dispose();
  });

  it('never retries a self-initiated abort', async () => {
    const loader = vi.fn(({ signal }: { signal: AbortSignal }) => {
      return new Promise<number>((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    });

    const r = resource(loader, {
      immediate: false,
      retry: { maxAttempts: 3, baseDelayMs: 0 },
    });

    const p = r.refetch();
    expect(loader).toHaveBeenCalledTimes(1);
    r.dispose();
    await p;
    expect(loader).toHaveBeenCalledTimes(1);
    expect(r.status.get()).not.toBe('error');
  });

  it('dispose() during backoff stops further attempts and writes nothing', async () => {
    vi.useFakeTimers();
    const loader = vi.fn(async () => {
      throw new Error('boom');
    });

    const r = resource(loader, {
      immediate: false,
      retry: { maxAttempts: 5, baseDelayMs: 1000 },
    });

    const p = r.refetch();
    await vi.advanceTimersByTimeAsync(0); // let the first attempt reject
    expect(loader).toHaveBeenCalledTimes(1);

    r.dispose();
    await vi.advanceTimersByTimeAsync(10_000);
    await p;

    expect(loader).toHaveBeenCalledTimes(1);
    expect(r.status.get()).not.toBe('error');
  });

  it('refetch() during backoff supersedes the pending retry', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const loader = vi.fn(async () => {
      calls++;
      if (calls === 1) throw new Error('first fails');
      return 'second ok';
    });

    const r = resource(loader, {
      immediate: false,
      retry: { maxAttempts: 5, baseDelayMs: 1000 },
    });

    const first = r.refetch();
    await vi.advanceTimersByTimeAsync(0);
    expect(loader).toHaveBeenCalledTimes(1);

    // A fresh refetch cancels the backoff timer and starts attempt 1 again.
    const second = r.refetch();
    await vi.advanceTimersByTimeAsync(0);
    expect(loader).toHaveBeenCalledTimes(2);
    await second;

    expect(r.data.get()).toBe('second ok');
    expect(r.status.get()).toBe('success');

    // The superseded run must never fire another attempt.
    await vi.advanceTimersByTimeAsync(10_000);
    await first;
    expect(loader).toHaveBeenCalledTimes(2);
    r.dispose();
  });

  it('keeps status loading across retries, then success', async () => {
    const statuses: string[] = [];
    let calls = 0;
    const loader = vi.fn(async () => {
      calls++;
      if (calls < 2) throw new Error('again');
      return 'done';
    });

    const r = resource(loader, {
      immediate: false,
      retry: { maxAttempts: 3, baseDelayMs: 0 },
    });
    const unsub = r.status.subscribe((s) => statuses.push(s));

    await r.refetch();
    expect(statuses).toEqual(['loading', 'success']);
    unsub();
    r.dispose();
  });

  it('exponential backoff grows the delay between attempts', async () => {
    vi.useFakeTimers();
    const timestamps: number[] = [];
    const start = Date.now();
    const loader = vi.fn(async () => {
      timestamps.push(Date.now() - start);
      throw new Error('x');
    });

    const r = resource(loader, {
      immediate: false,
      retry: { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 10_000 },
    });

    const p = r.refetch();
    await vi.advanceTimersByTimeAsync(0);   // attempt 1 at t=0
    await vi.advanceTimersByTimeAsync(100); // attempt 2 after 100ms
    await vi.advanceTimersByTimeAsync(200); // attempt 3 after another 200ms
    await p;

    expect(loader).toHaveBeenCalledTimes(3);
    expect(timestamps[1]! - timestamps[0]!).toBe(100);
    expect(timestamps[2]! - timestamps[1]!).toBe(200);
    r.dispose();
  });

  it('caps the backoff delay at maxDelayMs', async () => {
    vi.useFakeTimers();
    const timestamps: number[] = [];
    const start = Date.now();
    const loader = vi.fn(async () => {
      timestamps.push(Date.now() - start);
      throw new Error('x');
    });

    const r = resource(loader, {
      immediate: false,
      retry: { maxAttempts: 3, baseDelayMs: 1000, maxDelayMs: 500 },
    });

    const p = r.refetch();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(500);
    await vi.advanceTimersByTimeAsync(500);
    await p;

    expect(loader).toHaveBeenCalledTimes(3);
    expect(timestamps[1]! - timestamps[0]!).toBe(500);
    expect(timestamps[2]! - timestamps[1]!).toBe(500);
    r.dispose();
  });

  it('retries work through the automatic initial load too', async () => {
    let calls = 0;
    const loader = vi.fn(async () => {
      calls++;
      if (calls === 1) throw new Error('cold start');
      return 'warm';
    });

    const r = resource(loader, { retry: { maxAttempts: 2, baseDelayMs: 0 } });
    await tick();
    await tick();
    expect(loader).toHaveBeenCalledTimes(2);
    expect(r.data.get()).toBe('warm');
    r.dispose();
  });
});
