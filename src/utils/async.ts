/**
 * Waits for `promise` at most `ms` milliseconds. Resolves to the promise's
 * value, or to `'timeout'` if it has not settled by then; a rejection is
 * passed through. The promise keeps running after a timeout.
 */
export async function settleWithin<T>(promise: Promise<T>, ms: number): Promise<T | 'timeout'> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
