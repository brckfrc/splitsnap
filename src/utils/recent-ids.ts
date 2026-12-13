/**
 * Remembers ids for a short time. Used to recognise the Realtime echo of this
 * device's own write: the save already refreshes the data, so the `expenses` /
 * `settlements` event that the same write produces must not start a second
 * full reload (docs/PERF-INVESTIGATION.md, Finding 3).
 *
 * The window is short on purpose: another member's later change to the same
 * row has to get through.
 */
export function createRecentIds(ttlMs: number, now: () => number = Date.now) {
  const seen = new Map<string, number>();

  return {
    add(id: string) {
      seen.set(id, now() + ttlMs);
    },
    has(id: string | null | undefined): boolean {
      if (!id) return false;
      const until = seen.get(id);
      if (until === undefined) return false;
      if (now() > until) {
        seen.delete(id);
        return false;
      }
      return true;
    },
  };
}
