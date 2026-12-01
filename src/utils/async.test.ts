import { describe, expect, it, jest } from '@jest/globals';

import { settleWithin } from './async';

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
