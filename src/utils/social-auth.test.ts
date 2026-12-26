import { describe, expect, it } from '@jest/globals';

import {
  buildOnboardingInitialName,
  deleteAccountErrorMessage,
  deriveGoogleIosUrlScheme,
  formatAppleFullName,
  getAuthProviders,
  hasAppleProvider,
  hasGoogleProvider,
  hasPasswordProvider,
  isApplePrivateRelayEmail,
  isSocialAuthCancelled,
  socialAuthErrorMessage,
} from './social-auth';

describe('formatAppleFullName', () => {
  it('joins non-empty name parts cleanly', () => {
    expect(formatAppleFullName({ givenName: 'Deniz', familyName: 'Kaya' })).toBe('Deniz Kaya');
    expect(formatAppleFullName({ givenName: ' Ali ', middleName: ' Can ', familyName: ' Yılmaz ' })).toBe(
      'Ali Can Yılmaz',
    );
    expect(formatAppleFullName({ givenName: 'Sude', familyName: null })).toBe('Sude');
  });

  it('returns null when Apple omits or sends empty name fields', () => {
    expect(formatAppleFullName(null)).toBeNull();
    expect(formatAppleFullName(undefined)).toBeNull();
    expect(formatAppleFullName({ givenName: '  ', middleName: null, familyName: '' })).toBeNull();
  });
});

describe('deriveGoogleIosUrlScheme', () => {
  it('reverses a valid Google iOS client ID', () => {
    expect(deriveGoogleIosUrlScheme('123456789-abcDEF.apps.googleusercontent.com')).toBe(
      'com.googleusercontent.apps.123456789-abcDEF',
    );
  });

  it('rejects empty or malformed values', () => {
    expect(deriveGoogleIosUrlScheme('')).toBeNull();
    expect(deriveGoogleIosUrlScheme('not-a-client-id')).toBeNull();
    expect(deriveGoogleIosUrlScheme('.apps.googleusercontent.com')).toBeNull();
  });
});

describe('isApplePrivateRelayEmail', () => {
  it('detects Apple Hide My Email relay addresses case-insensitively', () => {
    expect(isApplePrivateRelayEmail('abc123xyz@privaterelay.appleid.com')).toBe(true);
    expect(isApplePrivateRelayEmail('ABC@PRIVATERELAY.APPLEID.COM')).toBe(true);
    expect(isApplePrivateRelayEmail('abc123xyz@private.icloud.com')).toBe(true);
    expect(isApplePrivateRelayEmail('deniz@icloud.com')).toBe(false);
    expect(isApplePrivateRelayEmail('deniz@borak.dev')).toBe(false);
    expect(isApplePrivateRelayEmail(null)).toBe(false);
  });
});

describe('provider detection helpers', () => {
  it('collects unique providers from app_metadata and identities', () => {
    const providers = getAuthProviders({
      app_metadata: { provider: 'email', providers: ['email', 'google'] },
      identities: [{ provider: 'email' }, { provider: 'google' }, { provider: 'apple' }],
    });
    expect(providers).toEqual(['email', 'google', 'apple']);
    expect(hasAppleProvider(providers)).toBe(true);
    expect(hasGoogleProvider(providers)).toBe(true);
    expect(hasPasswordProvider(providers)).toBe(true);
  });

  it('identifies social-only accounts without a password', () => {
    const appleOnly = getAuthProviders({
      app_metadata: { provider: 'apple', providers: ['apple'] },
      identities: [{ provider: 'apple' }],
    });
    expect(hasAppleProvider(appleOnly)).toBe(true);
    expect(hasGoogleProvider(appleOnly)).toBe(false);
    expect(hasPasswordProvider(appleOnly)).toBe(false);
  });

  it('defaults hasPasswordProvider to true when provider metadata is missing', () => {
    expect(hasPasswordProvider([])).toBe(true);
  });
});

describe('buildOnboardingInitialName', () => {
  it('prefills explicit Apple/Google names', () => {
    expect(
      buildOnboardingInitialName({
        name: 'Deniz Kaya',
        email: 'abc123@privaterelay.appleid.com',
        hasExplicitName: true,
      }),
    ).toBe('Deniz Kaya');
  });

  it('leaves name empty for Apple Private Relay accounts without an explicit name', () => {
    expect(
      buildOnboardingInitialName({
        name: 'abc123xyz',
        email: 'abc123xyz@privaterelay.appleid.com',
        hasExplicitName: false,
      }),
    ).toBe('');
  });

  it('keeps non-relay fallback name unless it is the generic placeholder', () => {
    expect(
      buildOnboardingInitialName({
        name: 'deniz',
        email: 'deniz@borak.dev',
        hasExplicitName: false,
      }),
    ).toBe('deniz');
    expect(
      buildOnboardingInitialName({
        name: 'Kullanıcı',
        email: '',
        hasExplicitName: false,
      }),
    ).toBe('');
  });
});

describe('isSocialAuthCancelled', () => {
  it('recognizes Apple and Google cancellation errors and responses', () => {
    expect(isSocialAuthCancelled({ code: 'ERR_REQUEST_CANCELED' })).toBe(true);
    expect(isSocialAuthCancelled({ code: 'SIGN_IN_CANCELLED' })).toBe(true);
    expect(isSocialAuthCancelled({ code: '-5' })).toBe(true);
    expect(isSocialAuthCancelled({ type: 'cancelled', data: null })).toBe(true);
  });

  it('does not treat real failures as cancellations', () => {
    expect(isSocialAuthCancelled({ code: 'ERR_REQUEST_FAILED' })).toBe(false);
    expect(isSocialAuthCancelled({ code: 'over_request_rate_limit' })).toBe(false);
    expect(isSocialAuthCancelled(null)).toBe(false);
  });
});

describe('socialAuthErrorMessage', () => {
  it('maps social-specific and Supabase errors to formal Turkish messages', () => {
    expect(socialAuthErrorMessage({ code: 'google_not_configured' })).toMatch(/yapılandırılmamış/);
    expect(socialAuthErrorMessage({ code: 'provider_disabled' })).toMatch(/kullanılamıyor/);
    expect(socialAuthErrorMessage({ code: 'user_banned' })).toMatch(/kapatılmış/);
    expect(socialAuthErrorMessage({ code: 'over_request_rate_limit' })).toMatch(/Çok fazla deneme/);
    expect(socialAuthErrorMessage({ code: 'validation_failed' })).toMatch(/Kimlik doğrulaması tamamlanamadı/);
    expect(socialAuthErrorMessage({ name: 'AuthRetryableFetchError', status: 0 })).toMatch(/Bağlantı kurulamadı/);
    expect(socialAuthErrorMessage({ message: 'Passed nonce and nonce in id_token mismatch' })).toMatch(
      /Güvenlik doğrulaması/,
    );
  });
});

describe('deleteAccountErrorMessage', () => {
  it('maps Apple revocation errors cleanly', () => {
    expect(deleteAccountErrorMessage('apple_revoke_failed')).toMatch(/Apple bağlantısı iptal edilemedi/);
    expect(deleteAccountErrorMessage('apple_authorization_code_required')).toMatch(/Apple doğrulaması/);
    expect(deleteAccountErrorMessage('unknown')).toMatch(/silinemedi/);
  });
});
