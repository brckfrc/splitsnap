import { strings } from '@/i18n';

/**
 * Pure helpers for the password-reset flow (no Supabase client, no React),
 * so they can be unit-tested.
 */

/** Supabase's email OTP length is configurable (6 by default, up to 10). */
export const OTP_MIN_LENGTH = 6;
export const OTP_MAX_LENGTH = 10;

/** Matches Supabase's per-user minimum interval between auth emails (60 s). */
export const RESEND_COOLDOWN_SECONDS = 60;

export function sanitizeOtpInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, OTP_MAX_LENGTH);
}

export function validateOtpCode(code: string): string | null {
  if (!code) return strings.auth.codeRequired;
  if (!/^\d+$/.test(code) || code.length < OTP_MIN_LENGTH || code.length > OTP_MAX_LENGTH) {
    return strings.auth.codeIncomplete;
  }
  return null;
}

type SearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Reads the recovery link's query (`?token_hash=…&type=recovery`).
 * Returns null when the screen was opened without a usable link.
 */
export function parseRecoveryParams(params: SearchParams): { tokenHash: string } | null {
  const type = firstParam(params.type);
  const tokenHash = firstParam(params.token_hash)?.trim();
  if (type !== 'recovery' || !tokenHash) return null;
  return { tokenHash };
}

type AuthErrorLike = { code?: string; status?: number; name?: string; message?: string } | null | undefined;

/** Turkish message for the auth errors the reset flow can hit. */
export function passwordResetErrorMessage(error: AuthErrorLike): string {
  if (!error) return strings.common.somethingWentWrong;
  switch (error.code) {
    case 'otp_expired':
      return strings.auth.resetExpired;
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return strings.auth.tooManyAttempts;
    case 'same_password':
      return strings.auth.passwordSameAsOld;
    case 'weak_password':
      return strings.auth.passwordTooWeak;
    case 'email_address_invalid':
    case 'validation_failed':
      return strings.validation.emailInvalid;
    case 'email_address_not_authorized':
      return strings.auth.emailCannotBeSent;
    case 'session_not_found':
    case 'session_expired':
      return strings.auth.resetSessionExpired;
    default:
      break;
  }
  if (error.status === 429) {
    return strings.auth.tooManyAttempts;
  }
  if (error.name === 'AuthRetryableFetchError' || error.status === 0) {
    return strings.common.noConnection;
  }
  return strings.common.somethingWentWrong;
}
