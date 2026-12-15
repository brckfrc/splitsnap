import { describe, expect, it } from '@jest/globals';

import {
  emailVerificationErrorMessage,
  isEmailNotConfirmedError,
  ONBOARDING_CUTOFF_ISO,
  parseEmailVerificationParams,
  shouldShowOnboarding,
} from './onboarding';

describe('shouldShowOnboarding', () => {
  it('shows onboarding for new accounts created after the cutoff without a completion marker', () => {
    expect(
      shouldShowOnboarding({
        createdAt: '2026-12-15T10:00:00Z',
        onboardingCompletedAt: null,
      }),
    ).toBe(true);
  });

  it('skips onboarding for existing accounts created before or exactly at the cutoff', () => {
    expect(
      shouldShowOnboarding({
        createdAt: '2026-12-13T23:59:59Z',
        onboardingCompletedAt: null,
      }),
    ).toBe(false);
    expect(
      shouldShowOnboarding({
        createdAt: ONBOARDING_CUTOFF_ISO,
        onboardingCompletedAt: null,
      }),
    ).toBe(false);
  });

  it('skips onboarding once onboarding_completed_at is recorded', () => {
    expect(
      shouldShowOnboarding({
        createdAt: '2026-12-20T12:00:00Z',
        onboardingCompletedAt: '2026-12-20T12:02:00Z',
      }),
    ).toBe(false);
  });

  it('treats blank onboardingCompletedAt as incomplete', () => {
    expect(
      shouldShowOnboarding({
        createdAt: '2026-12-20T12:00:00Z',
        onboardingCompletedAt: '   ',
      }),
    ).toBe(true);
  });

  it('safely skips onboarding when createdAt is missing or unparseable', () => {
    expect(shouldShowOnboarding({ createdAt: null, onboardingCompletedAt: null })).toBe(false);
    expect(shouldShowOnboarding({ createdAt: 'not-a-date', onboardingCompletedAt: null })).toBe(false);
  });

  it('routes new Apple/Google accounts to onboarding and keeps linked pre-cutoff accounts out of it', () => {
    // Brand-new social sign-up after cutoff without completion marker → wizard
    expect(
      shouldShowOnboarding({
        createdAt: '2026-12-16T08:30:00Z',
        onboardingCompletedAt: null,
      }),
    ).toBe(true);
    // Existing pre-cutoff email account that later links Google/Apple keeps its original created_at → skip wizard
    expect(
      shouldShowOnboarding({
        createdAt: '2026-06-01T12:00:00Z',
        onboardingCompletedAt: null,
      }),
    ).toBe(false);
  });
});

describe('parseEmailVerificationParams', () => {
  it('reads token_hash for type=email and type=signup', () => {
    expect(parseEmailVerificationParams({ token_hash: 'tok123', type: 'email' })).toEqual({
      tokenHash: 'tok123',
    });
    expect(parseEmailVerificationParams({ token_hash: ['tok456', 'extra'], type: ['signup'] })).toEqual({
      tokenHash: 'tok456',
    });
  });

  it('ignores recovery links or missing/blank tokens', () => {
    expect(parseEmailVerificationParams({ token_hash: 'tok123', type: 'recovery' })).toBeNull();
    expect(parseEmailVerificationParams({ type: 'email' })).toBeNull();
    expect(parseEmailVerificationParams({ token_hash: '   ', type: 'email' })).toBeNull();
    expect(parseEmailVerificationParams({})).toBeNull();
  });
});

describe('isEmailNotConfirmedError', () => {
  it('detects Supabase email_not_confirmed by code or fallback message', () => {
    expect(isEmailNotConfirmedError({ code: 'email_not_confirmed' })).toBe(true);
    expect(isEmailNotConfirmedError({ message: 'Email not confirmed' })).toBe(true);
    expect(isEmailNotConfirmedError({ code: 'invalid_credentials', message: 'Invalid login credentials' })).toBe(
      false,
    );
    expect(isEmailNotConfirmedError(null)).toBe(false);
  });
});

describe('emailVerificationErrorMessage', () => {
  it('maps expired tokens, rate limits, and network errors to Turkish', () => {
    expect(emailVerificationErrorMessage({ code: 'otp_expired' })).toMatch(/süresi dolmuş/);
    expect(emailVerificationErrorMessage({ code: 'over_email_send_rate_limit' })).toMatch(/Çok fazla deneme/);
    expect(emailVerificationErrorMessage({ name: 'AuthRetryableFetchError', status: 0 })).toMatch(
      /Bağlantı kurulamadı/,
    );
    expect(emailVerificationErrorMessage(null)).toBe('Bir hata oluştu. Lütfen tekrar deneyin.');
  });
});
