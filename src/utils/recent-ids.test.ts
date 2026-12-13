import { describe, expect, it } from '@jest/globals';

import { createRecentIds } from './recent-ids';

describe('createRecentIds', () => {
  it('knows an id inside the window and forgets it after', () => {
    let t = 1000;
    const ids = createRecentIds(5000, () => t);
    ids.add('a');
    expect(ids.has('a')).toBe(true);
    t += 5000;
    expect(ids.has('a')).toBe(true);
    t += 1;
    expect(ids.has('a')).toBe(false);
  });

  it('does not know ids it was never given, or empty ones', () => {
    const ids = createRecentIds(5000);
    expect(ids.has('b')).toBe(false);
    expect(ids.has(null)).toBe(false);
    expect(ids.has(undefined)).toBe(false);
  });

  it('restarts the window when an id is added again', () => {
    let t = 0;
    const ids = createRecentIds(100, () => t);
    ids.add('a');
    t = 90;
    ids.add('a');
    t = 150;
    expect(ids.has('a')).toBe(true);
  });
});
