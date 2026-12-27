/**
 * Pure helpers for Apple and Google social sign-in (no native modules, no
 * Supabase client, no React), so every edge case is unit-testable in Jest.
 */

import { passwordResetErrorMessage } from '@/utils/password-reset';

export type AppleFullNameParts = {
  givenName?: string | null;
  middleName?: string | null;
  familyName?: string | null;
} | null | undefined;

/**
 * Formats Apple's `credential.fullName` (returned only on the very first
 * authorization) into a clean display name, or null when empty.
 */
export function formatAppleFullName(fullName: AppleFullNameParts): string | null {
  if (!fullName) return null;
  const parts = [fullName.givenName, fullName.middleName, fullName.familyName]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter((part) => part.length > 0);
  return parts.length > 0 ? parts.join(' ') : null;
}

/**
 * Reverses a Google iOS OAuth Client ID (`<id>.apps.googleusercontent.com`)
 * into the iOS URL scheme (`com.googleusercontent.apps.<id>`).
 */
export function deriveGoogleIosUrlScheme(iosClientId: string | null | undefined): string | null {
  const trimmed = iosClientId?.trim();
  if (!trimmed) return null;
  const suffix = '.apps.googleusercontent.com';
  if (!trimmed.endsWith(suffix)) return null;
  const prefix = trimmed.slice(0, -suffix.length);
  if (!prefix) return null;
  return `com.googleusercontent.apps.${prefix}`;
}

// Apple is moving "Hide My Email" addresses from the first domain to the second.
const APPLE_RELAY_DOMAINS = ['@privaterelay.appleid.com', '@private.icloud.com'];

/** True for Apple's "Hide My Email" relay addresses. */
export function isApplePrivateRelayEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const address = email.trim().toLowerCase();
  return APPLE_RELAY_DOMAINS.some((domain) => address.endsWith(domain));
}

type ProviderUserLike = {
  app_metadata?: {
    provider?: unknown;
    providers?: unknown;
  } | null;
  identities?: { provider?: unknown }[] | null;
} | null | undefined;

/**
 * Extracts the normalized, unique list of linked auth providers (`email`,
 * `apple`, `google`, …) from a Supabase user object.
 */
export function getAuthProviders(user: ProviderUserLike): string[] {
  if (!user) return [];
  const set = new Set<string>();
  const appMeta = user.app_metadata;
  if (Array.isArray(appMeta?.providers)) {
    for (const p of appMeta.providers) {
      if (typeof p === 'string' && p.trim()) set.add(p.trim().toLowerCase());
    }
  }
  if (typeof appMeta?.provider === 'string' && appMeta.provider.trim()) {
    set.add(appMeta.provider.trim().toLowerCase());
  }
  if (Array.isArray(user.identities)) {
    for (const identity of user.identities) {
      if (typeof identity?.provider === 'string' && identity.provider.trim()) {
        set.add(identity.provider.trim().toLowerCase());
      }
    }
  }
  return Array.from(set);
}

export function hasAppleProvider(providers: readonly string[]): boolean {
  return providers.includes('apple');
}

export function hasGoogleProvider(providers: readonly string[]): boolean {
  return providers.includes('google');
}

/**
 * True when the account can sign in with a password (either explicitly has an
 * `email` provider, or provider metadata is absent on an older session).
 */
export function hasPasswordProvider(providers: readonly string[]): boolean {
  return providers.length === 0 || providers.includes('email');
}

export type OnboardingNameUserLike = {
  name: string;
  email: string;
  hasExplicitName: boolean;
} | null | undefined;

/**
 * Initial value for Step 1 of the onboarding wizard.
 *
 * Uses the provider/sign-up name when present. If the user chose Apple "Hide
 * My Email" without sharing a name, leaves the input blank instead of
 * prefilling a random `@privaterelay.appleid.com` prefix.
 */
export function buildOnboardingInitialName(user: OnboardingNameUserLike): string {
  if (!user) return '';
  if (user.hasExplicitName) {
    return user.name.trim();
  }
  if (isApplePrivateRelayEmail(user.email)) {
    return '';
  }
  const fallback = user.name.trim();
  return fallback === 'Kullanıcı' ? '' : fallback;
}

type ErrorLike = {
  code?: string | number;
  status?: number;
  name?: string;
  message?: string;
  type?: string;
};

/**
 * True when the user dismissed or cancelled the native Apple or Google sign-in
 * sheet. Callers treat cancellation silently (no error toast).
 */
export function isSocialAuthCancelled(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as ErrorLike;
  if (e.type === 'cancelled') return true;
  const code = e.code != null ? String(e.code) : '';
  return (
    code === 'ERR_REQUEST_CANCELED' ||
    code === 'ERR_CANCELED' ||
    code === 'SIGN_IN_CANCELLED' ||
    code === '-5' ||
    code === '12501'
  );
}

/**
 * Maps Apple/Google native SDK errors and Supabase `signInWithIdToken` errors
 * into formal Turkish ("siz") messages suitable for a Toast.
 */
export function socialAuthErrorMessage(error: unknown): string {
  if (!error || typeof error !== 'object') {
    return 'Giriş yapılamadı. Lütfen tekrar deneyin.';
  }
  const e = error as ErrorLike;
  const code = e.code != null ? String(e.code) : '';
  const msg = typeof e.message === 'string' ? e.message.toLowerCase() : '';

  switch (code) {
    case 'google_not_configured':
      return 'Google ile giriş bu derlemede yapılandırılmamış.';
    case 'apple_not_available':
      return 'Bu cihazda Apple ile giriş kullanılamıyor.';
    case 'missing_id_token':
      return 'Kimlik doğrulama bilgisi alınamadı. Lütfen tekrar deneyin.';
    case 'IN_PROGRESS':
      return 'Giriş işlemi zaten devam ediyor.';
    case 'provider_disabled':
    case 'oauth_provider_not_supported':
      return 'Bu giriş yöntemi şu anda kullanılamıyor. Lütfen daha sonra tekrar deneyin.';
    case 'user_banned':
      return 'Bu hesap kapatılmış olduğu için giriş yapılamıyor.';
    case 'signup_disabled':
      return 'Yeni hesap oluşturma şu anda kapalı.';
    case 'bad_oauth_state':
    case 'bad_jwt':
    case 'invalid_credentials':
    case 'validation_failed':
      return 'Kimlik doğrulaması tamamlanamadı. Lütfen tekrar deneyin.';
    case 'email_exists':
    case 'identity_already_exists':
      return 'Bu hesap başka bir giriş yöntemiyle eşleştirilemedi. Lütfen e-posta ve şifrenizle giriş yapmayı deneyin.';
    case 'ERR_REQUEST_FAILED':
    case 'ERR_REQUEST_NOT_HANDLED':
    case 'ERR_REQUEST_UNKNOWN':
      return 'Apple ile giriş sırasında bir sorun oluştu. Lütfen tekrar deneyin.';
    default:
      break;
  }

  if (msg.includes('network') || msg.includes('offline') || msg.includes('internet')) {
    return 'Bağlantı kurulamadı. İnternet bağlantınızı kontrol edin.';
  }
  if (msg.includes('provider is not enabled')) {
    return 'Bu giriş yöntemi şu anda kullanılamıyor. Lütfen daha sonra tekrar deneyin.';
  }
  if (msg.includes('nonce')) {
    return 'Güvenlik doğrulaması başarısız oldu. Lütfen tekrar deneyin.';
  }

  return passwordResetErrorMessage({
    code: code || undefined,
    status: e.status,
    name: e.name,
    message: e.message,
  });
}

/** Maps `delete-account` Edge Function error codes to formal Turkish messages. */
export function deleteAccountErrorMessage(codeOrMessage: string | null | undefined): string {
  switch (codeOrMessage) {
    case 'apple_authorization_code_required':
      return 'Apple hesabınızı silmek için Apple doğrulaması gereklidir.';
    case 'apple_revoke_not_configured':
      return 'Apple oturum iptali şu anda sunucuda yapılandırılmamış. Lütfen daha sonra tekrar deneyin.';
    case 'apple_revoke_failed':
      return 'Apple bağlantısı iptal edilemedi. Lütfen tekrar deneyin.';
    case 'unauthorized':
      return 'Oturumunuz doğrulanamadı. Lütfen tekrar giriş yapıp deneyin.';
    case 'profile_anonymize_failed':
    case 'auth_disable_failed':
      return 'Hesap silme işlemi tamamlanamadı. Lütfen tekrar deneyin.';
    default:
      return 'Hesabınız silinemedi. Lütfen internet bağlantınızı kontrol edip tekrar deneyin.';
  }
}
