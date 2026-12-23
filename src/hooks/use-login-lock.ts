import { useEffect, useState } from 'react';

import { loginThrottle, type LoginFailure } from '@/utils/login-throttle';

/** Seconds until the login button unlocks (0 = usable), counted against the clock so time in the background counts too. */
export function useLoginLock() {
  const [secondsLeft, setSecondsLeft] = useState(() => loginThrottle.secondsLeft(Date.now()));
  const locked = secondsLeft > 0;

  useEffect(() => {
    if (!locked) return;
    const id = setInterval(() => setSecondsLeft(loginThrottle.secondsLeft(Date.now())), 500);
    return () => clearInterval(id);
  }, [locked]);

  return {
    secondsLeft,
    recordFailure(kind: LoginFailure) {
      loginThrottle.fail(kind, Date.now());
      setSecondsLeft(loginThrottle.secondsLeft(Date.now()));
    },
    recordSuccess() {
      loginThrottle.succeed();
      setSecondsLeft(0);
    },
  };
}
