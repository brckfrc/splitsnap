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

/** Shown when a request never got an HTTP response, even after retrying. */
export const NETWORK_ERROR_MESSAGE = 'Bağlantı kurulamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.';

/**
 * Runs a PostgREST call and repeats it while it ends without an HTTP response
 * (`status === 0`: the request threw before the server answered).
 *
 * iOS reports a pooled keep-alive connection the server has already closed as
 * "The network connection was lost" (NSURLErrorNetworkConnectionLost), and this
 * typically hits the first write after the app has sat idle, such as saving an
 * edited expense. postgrest-js only retries GET/HEAD/OPTIONS on such failures,
 * so a POST or PATCH surfaces the raw fetch error.
 *
 * Only wrap calls that are safe to run twice: the first attempt may have
 * reached the server before the connection dropped.
 */
export async function retryOnNetworkFailure<T extends { status: number }>(
  run: () => PromiseLike<T>,
  { retries = 1, delayMs = 300 }: { retries?: number; delayMs?: number } = {},
): Promise<T> {
  let result = await run();
  for (let attempt = 0; attempt < retries && result.status === 0; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    result = await run();
  }
  return result;
}
