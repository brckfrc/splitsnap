/**
 * Pure helpers for email confirmation and first-time onboarding
 * (no Supabase client, no React), so they can be unit-tested cleanly.
 */

import { passwordResetErrorMessage } from '@/utils/password-reset';

/**
 * Single cutoff timestamp for the 1.4.0 onboarding wizard (developer decision,
 * 2026-12-14). Accounts created on or before this timestamp predate the wizard
 * and skip it without writing anything to user_metadata or device storage.
 */
export const ONBOARDING_CUTOFF_ISO = '2026-12-14T00:00:00Z';

export type OnboardingEligibilityInput = {
  createdAt: string | null | undefined;
  onboardingCompletedAt: string | null | undefined;
};

/**
 * Returns true only when the account has no `onboarding_completed_at` marker in
 * `user_metadata` AND its auth `created_at` is strictly after
 * `ONBOARDING_CUTOFF_ISO`.
 */
export function shouldShowOnboarding(
  input: OnboardingEligibilityInput,
  cutoffIso: string = ONBOARDING_CUTOFF_ISO,
): boolean {
  if (input.onboardingCompletedAt && input.onboardingCompletedAt.trim().length > 0) {
    return false;
  }
  if (!input.createdAt) return false;
  const createdMs = Date.parse(input.createdAt);
  const cutoffMs = Date.parse(cutoffIso);
  if (!Number.isFinite(createdMs) || !Number.isFinite(cutoffMs)) return false;
  return createdMs > cutoffMs;
}

type SearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Reads the email-confirmation link's query (`?token_hash=…&type=email`).
 * Returns null when the screen was opened without a usable confirmation link.
 */
export function parseEmailVerificationParams(params: SearchParams): { tokenHash: string } | null {
  const type = firstParam(params.type);
  const tokenHash = firstParam(params.token_hash)?.trim();
  if ((type !== 'email' && type !== 'signup') || !tokenHash) return null;
  return { tokenHash };
}

type AuthErrorLike = { code?: string; status?: number; name?: string; message?: string } | null | undefined;

/** True when Supabase rejected a sign-in because the email is not yet confirmed. */
export function isEmailNotConfirmedError(error: AuthErrorLike): boolean {
  if (!error) return false;
  if (error.code === 'email_not_confirmed') return true;
  return typeof error.message === 'string' && error.message.toLowerCase().includes('email not confirmed');
}

/** Turkish message for auth errors during email confirmation and resend. */
export function emailVerificationErrorMessage(error: AuthErrorLike): string {
  if (!error) return 'Bir hata oluştu. Lütfen tekrar deneyin.';
  if (error.code === 'otp_expired') {
    return 'Doğrulama bağlantısının ya da kodunun süresi dolmuş veya daha önce kullanılmış. Yeni bir e-posta isteyin.';
  }
  if (error.code === 'email_not_confirmed') {
    return 'E-posta adresiniz henüz doğrulanmamış. E-postanızdaki bağlantıya dokunun veya kodu girin.';
  }
  return passwordResetErrorMessage(error);
}
