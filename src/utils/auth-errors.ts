import { passwordResetErrorMessage } from '@/utils/password-reset';

type AuthErrorLike = { code?: string; status?: number; name?: string; message?: string } | null | undefined;

export function isInvalidCredentials(error: AuthErrorLike): boolean {
  return error?.code === 'invalid_credentials';
}

/** The server refused the request because too many came from here (HTTP 429). */
export function isAuthRateLimited(error: AuthErrorLike): boolean {
  return error?.status === 429 || error?.code === 'over_request_rate_limit';
}

/** Turkish message for a failed e-mail and password sign-in. */
export function signInErrorMessage(error: AuthErrorLike): string {
  if (isInvalidCredentials(error)) return 'E-posta veya şifre hatalı.';
  return passwordResetErrorMessage(error);
}

/** Turkish message for a failed sign-up. */
export function signUpErrorMessage(error: AuthErrorLike): string {
  if (error?.code === 'user_already_exists' || error?.code === 'email_exists') {
    return 'Bu e-posta adresiyle bir hesap zaten var. Giriş yapmayı deneyin.';
  }
  return passwordResetErrorMessage(error);
}
