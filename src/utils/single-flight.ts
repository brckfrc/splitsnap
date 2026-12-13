/**
 * Coalesces concurrent runs of the same async job, per key.
 *
 * - Nothing running: the job starts.
 * - Running: one more run is queued to start when the current one settles, and
 *   every caller in the meantime gets that queued run. A caller that arrives
 *   mid-run may be reacting to a change the running fetch already missed, so it
 *   must not be handed the running result; but ten such callers need one
 *   refetch, not ten.
 *
 * So at most one run is in flight and at most one waits, whatever the number
 * of callers. App startup used to fire six full reloads in seven seconds
 * (docs/PERF-INVESTIGATION.md, Finding 3).
 */
export function createSingleFlight() {
  const running = new Map<string, Promise<void>>();
  const queued = new Map<string, Promise<void>>();

  function start(key: string, job: () => Promise<void>): Promise<void> {
    const p = Promise.resolve()
      .then(job)
      .finally(() => {
        if (running.get(key) === p) running.delete(key);
      });
    running.set(key, p);
    return p;
  }

  return function run(key: string, job: () => Promise<void>): Promise<void> {
    const current = running.get(key);
    if (!current) return start(key, job);

    const waiting = queued.get(key);
    if (waiting) return waiting;

    const next = current
      .catch(() => {})
      .then(() => {
        queued.delete(key);
        return start(key, job);
      });
    queued.set(key, next);
    return next;
  };
}
