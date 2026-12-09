import { describe, expect, it, jest } from '@jest/globals';

import { retryOnNetworkFailure, settleWithin } from './async';

describe('settleWithin', () => {
  it('returns the value when the promise settles in time', async () => {
    await expect(settleWithin(Promise.resolve('ok'), 50)).resolves.toBe('ok');
  });

  it("returns 'timeout' when the promise hangs", async () => {
    jest.useFakeTimers();
    const pending = settleWithin(new Promise<never>(() => {}), 5000);
    jest.advanceTimersByTime(5000);
    await expect(pending).resolves.toBe('timeout');
    jest.useRealTimers();
  });

  it('passes a rejection through', async () => {
    await expect(settleWithin(Promise.reject(new Error('boom')), 50)).rejects.toThrow('boom');
  });
});

describe('retryOnNetworkFailure', () => {
  it('does not repeat a call that got an HTTP response', async () => {
    const run = jest.fn(async () => ({ status: 400 }));
    await expect(retryOnNetworkFailure(run, { delayMs: 0 })).resolves.toEqual({ status: 400 });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('repeats a call that ended without a response', async () => {
    const run = jest
      .fn<() => Promise<{ status: number }>>()
      .mockResolvedValueOnce({ status: 0 })
      .mockResolvedValueOnce({ status: 204 });
    await expect(retryOnNetworkFailure(run, { delayMs: 0 })).resolves.toEqual({ status: 204 });
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('gives up after the allowed retries', async () => {
    const run = jest.fn(async () => ({ status: 0 }));
    await expect(retryOnNetworkFailure(run, { retries: 2, delayMs: 0 })).resolves.toEqual({ status: 0 });
    expect(run).toHaveBeenCalledTimes(3);
  });
});
