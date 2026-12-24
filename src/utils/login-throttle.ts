/**
 * How long the login button stays locked after failed attempts.
 *
 * This is feedback, not protection: it lives in memory and restarting the app
 * clears it. The server's own limit (30 sign-ins per 5 minutes per IP) is what
 * stops guessing; the lock keeps someone who mistypes from running into it and
 * tells them when to try again.
 */
export const FREE_ATTEMPTS = 5;
export const FIRST_LOCK_SECONDS = 30;
export const LONG_LOCK_SECONDS = 60;

export type LoginFailure = 'wrong-password' | 'rate-limited';

export function createLoginThrottle() {
  let wrongPasswords = 0;
  let lockedUntil = 0;

  return {
    /** Records a failure and returns the time (ms) until which login is locked; 0 when it is not. */
    fail(kind: LoginFailure, now: number): number {
      let seconds = 0;
      if (kind === 'rate-limited') {
        seconds = LONG_LOCK_SECONDS;
      } else {
        wrongPasswords += 1;
        if (wrongPasswords === FREE_ATTEMPTS) seconds = FIRST_LOCK_SECONDS;
        else if (wrongPasswords > FREE_ATTEMPTS) seconds = LONG_LOCK_SECONDS;
      }
      if (seconds > 0) lockedUntil = now + seconds * 1000;
      return lockedUntil > now ? lockedUntil : 0;
    },
    succeed() {
      wrongPasswords = 0;
      lockedUntil = 0;
    },
    secondsLeft(now: number): number {
      return Math.max(0, Math.ceil((lockedUntil - now) / 1000));
    },
  };
}

/** Shared by every visit to the login screen, so leaving and coming back does not reset it. */
export const loginThrottle = createLoginThrottle();
