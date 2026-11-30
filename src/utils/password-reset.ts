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
  if (!code) return 'Kod gerekli.';
  if (!/^\d+$/.test(code) || code.length < OTP_MIN_LENGTH || code.length > OTP_MAX_LENGTH) {
    return 'E-postadaki kodu eksiksiz girin.';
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
  if (!error) return 'Bir hata oluştu. Lütfen tekrar deneyin.';
  switch (error.code) {
    case 'otp_expired':
      return 'Bağlantının ya da kodun süresi dolmuş veya daha önce kullanılmış. Yeni bir e-posta isteyin.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Çok fazla deneme yapıldı. Lütfen biraz bekleyip tekrar deneyin.';
    case 'same_password':
      return 'Yeni şifre eski şifrenizden farklı olmalıdır.';
    case 'weak_password':
      return 'Bu şifre çok zayıf. Daha güçlü bir şifre seçin.';
    case 'email_address_invalid':
    case 'validation_failed':
      return 'Geçerli bir e-posta adresi girin.';
    case 'email_address_not_authorized':
      return 'E-posta şu an gönderilemiyor. Lütfen daha sonra tekrar deneyin.';
    case 'session_not_found':
    case 'session_expired':
      return 'Oturumun süresi doldu. Lütfen yeni bir sıfırlama e-postası isteyin.';
    default:
      break;
  }
  if (error.status === 429) {
    return 'Çok fazla deneme yapıldı. Lütfen biraz bekleyip tekrar deneyin.';
  }
  if (error.name === 'AuthRetryableFetchError' || error.status === 0) {
    return 'Bağlantı kurulamadı. İnternet bağlantınızı kontrol edin.';
  }
  return 'Bir hata oluştu. Lütfen tekrar deneyin.';
}
