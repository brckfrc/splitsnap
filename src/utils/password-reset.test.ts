import { describe, expect, it } from '@jest/globals';

import {
  OTP_MAX_LENGTH,
  parseRecoveryParams,
  passwordResetErrorMessage,
  sanitizeOtpInput,
  validateOtpCode,
} from './password-reset';

describe('sanitizeOtpInput', () => {
  it('keeps digits only, as pasted codes often carry spaces', () => {
    expect(sanitizeOtpInput(' 123 456 ')).toBe('123456');
    expect(sanitizeOtpInput('12-34ab56')).toBe('123456');
  });

  it('caps the length at the longest code Supabase can send', () => {
    expect(sanitizeOtpInput('1'.repeat(20))).toHaveLength(OTP_MAX_LENGTH);
  });
});

describe('validateOtpCode', () => {
  it('accepts 6 to 10 digit codes', () => {
    expect(validateOtpCode('123456')).toBeNull();
    expect(validateOtpCode('12345678')).toBeNull();
  });

  it('rejects empty, short or non-numeric codes', () => {
    expect(validateOtpCode('')).toBe('Kod gerekli.');
    expect(validateOtpCode('12345')).not.toBeNull();
    expect(validateOtpCode('12345a')).not.toBeNull();
  });
});

describe('parseRecoveryParams', () => {
  it('reads the token from a recovery link', () => {
    expect(parseRecoveryParams({ token_hash: 'abc', type: 'recovery' })).toEqual({ tokenHash: 'abc' });
    expect(parseRecoveryParams({ token_hash: ['abc', 'x'], type: ['recovery'] })).toEqual({ tokenHash: 'abc' });
  });

  it('ignores links of another type or without a token', () => {
    expect(parseRecoveryParams({ token_hash: 'abc', type: 'signup' })).toBeNull();
    expect(parseRecoveryParams({ type: 'recovery' })).toBeNull();
    expect(parseRecoveryParams({ token_hash: '  ', type: 'recovery' })).toBeNull();
    expect(parseRecoveryParams({})).toBeNull();
  });
});

describe('passwordResetErrorMessage', () => {
  it('explains an expired or used link', () => {
    expect(passwordResetErrorMessage({ code: 'otp_expired', status: 403 })).toMatch(/süresi dolmuş/);
  });

  it('maps rate limits by code and by status', () => {
    expect(passwordResetErrorMessage({ code: 'over_email_send_rate_limit' })).toMatch(/Çok fazla deneme/);
    expect(passwordResetErrorMessage({ status: 429 })).toMatch(/Çok fazla deneme/);
  });

  it('asks for a different password when the new one equals the old', () => {
    expect(passwordResetErrorMessage({ code: 'same_password' })).toMatch(/farklı olmalıdır/);
  });

  it('reports network failures and falls back to a generic message', () => {
    expect(passwordResetErrorMessage({ name: 'AuthRetryableFetchError', status: 0 })).toMatch(/Bağlantı kurulamadı/);
    expect(passwordResetErrorMessage({ code: 'something_new', status: 500 })).toBe(
      'Bir hata oluştu. Lütfen tekrar deneyin.',
    );
    expect(passwordResetErrorMessage(null)).toBe('Bir hata oluştu. Lütfen tekrar deneyin.');
  });
});
