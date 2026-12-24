import { describe, expect, it, jest } from '@jest/globals';


import { goBackOr } from './navigation';

function fakeRouter(canGoBack: boolean) {
  return { canGoBack: () => canGoBack, back: jest.fn(), replace: jest.fn() };
}

describe('goBackOr', () => {
  it('goes back when there is a previous screen', () => {
    const router = fakeRouter(true);
    goBackOr(router, '/groups');
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('opens the fallback when the screen is the first one', () => {
    const router = fakeRouter(false);
    goBackOr(router, '/groups');
    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/groups');
  });
});
