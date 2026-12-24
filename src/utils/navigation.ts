type BackRouter = {
  canGoBack: () => boolean;
  back: () => void;
  replace: (target: never) => void;
};

/**
 * Leaves the screen, also when there is nothing to go back to: a screen opened
 * with `replace` (onboarding) or from a link is the first one in the stack, and
 * `router.back()` alone would do nothing there.
 */
export function goBackOr(router: BackRouter, fallback: string): void {
  if (router.canGoBack()) router.back();
  else router.replace(fallback as never);
}
