import { describe, expect, it } from '@jest/globals';

import { isAuthRateLimited, signInErrorMessage, signUpErrorMessage } from '@/utils/auth-errors';
import {
  createLoginThrottle,
  FIRST_LOCK_SECONDS,
  FREE_ATTEMPTS,
  LONG_LOCK_SECONDS,
} from '@/utils/login-throttle';

const T0 = 1_000_000;

describe('login throttle', () => {
  it('locks on the fifth wrong password in a row, and longer after that', () => {
    const t = createLoginThrottle();
    for (let i = 1; i < FREE_ATTEMPTS; i++) expect(t.fail('wrong-password', T0)).toBe(0);
    t.fail('wrong-password', T0);
    expect(t.secondsLeft(T0)).toBe(FIRST_LOCK_SECONDS);

    const later = T0 + FIRST_LOCK_SECONDS * 1000;
    expect(t.secondsLeft(later)).toBe(0);
    t.fail('wrong-password', later);
    expect(t.secondsLeft(later)).toBe(LONG_LOCK_SECONDS);
  });

  it('locks at once when the server reports too many requests', () => {
    const t = createLoginThrottle();
    t.fail('rate-limited', T0);
    expect(t.secondsLeft(T0)).toBe(LONG_LOCK_SECONDS);
    expect(t.secondsLeft(T0 + 59_500)).toBe(1);
  });

  it('starts over after a successful sign-in', () => {
    const t = createLoginThrottle();
    for (let i = 0; i < FREE_ATTEMPTS; i++) t.fail('wrong-password', T0);
    t.succeed();
    expect(t.secondsLeft(T0)).toBe(0);
    expect(t.fail('wrong-password', T0)).toBe(0);
  });
});

describe('sign-in and sign-up messages', () => {
  it('never shows the server text', () => {
    const raw = { code: 'invalid_credentials', status: 400, message: 'Invalid login credentials' };
    expect(signInErrorMessage(raw)).toBe('E-posta veya şifre hatalı.');
    expect(signInErrorMessage({ status: 0, name: 'AuthRetryableFetchError' })).toMatch(/Bağlantı kurulamadı/);
    expect(signInErrorMessage({ status: 500, message: 'Database error' })).toMatch(/Bir hata oluştu/);
    expect(signUpErrorMessage({ code: 'user_already_exists', status: 422 })).toMatch(/zaten var/);
    expect(signUpErrorMessage({ code: 'weak_password', status: 422 })).toMatch(/çok zayıf/);
  });

  it('recognises a rate limit by code or by status', () => {
    expect(isAuthRateLimited({ code: 'over_request_rate_limit' })).toBe(true);
    expect(isAuthRateLimited({ status: 429 })).toBe(true);
    expect(isAuthRateLimited({ status: 400 })).toBe(false);
    expect(signInErrorMessage({ status: 429 })).toMatch(/Çok fazla deneme/);
  });
});
