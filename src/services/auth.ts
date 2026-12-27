import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import {
  GoogleSignin,
  isCancelledResponse,
  isSuccessResponse,
} from '@react-native-google-signin/google-signin';
import type { AuthError, Session, User as SupabaseUser } from '@supabase/supabase-js';

import { strings } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { settleWithin } from '@/utils/async';
import {
  formatAppleFullName,
  getAuthProviders,
  isSocialAuthCancelled,
} from '@/utils/social-auth';

export type AppAuthUser = {
  id: string;
  email: string;
  name: string;
  hasExplicitName: boolean;
  providers: string[];
  createdAt: string | null;
  onboardingCompletedAt: string | null;
};

export type SocialSignInResult = {
  user: AppAuthUser | null;
  cancelled: boolean;
  error: unknown;
};

let googleConfigured = false;

function getGoogleClientIds() {
  return {
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() || '',
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() || '',
  };
}

function ensureGoogleConfigured(): boolean {
  const { iosClientId, webClientId } = getGoogleClientIds();
  if (!iosClientId) return false;
  if (!googleConfigured) {
    GoogleSignin.configure({
      iosClientId,
      ...(webClientId ? { webClientId } : {}),
    });
    googleConfigured = true;
  }
  return true;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function generateAppleNonce(): Promise<{ rawNonce: string; hashedNonce: string }> {
  const rawNonce = bytesToHex(Crypto.getRandomBytes(32));
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  return { rawNonce, hashedNonce };
}

async function syncProfileDisplayName(userId: string, fullName: string): Promise<void> {
  const trimmed = fullName.trim();
  if (!trimmed) return;
  await supabase.from('profiles').update({ display_name: trimmed }).eq('id', userId);
}

async function syncSocialDisplayNameIfMissing(
  user: SupabaseUser,
  candidateName: string | null,
): Promise<SupabaseUser> {
  const trimmed = candidateName?.trim();
  if (!trimmed) return user;

  const meta = user.user_metadata as Record<string, unknown> | undefined;
  const existingFullName = typeof meta?.full_name === 'string' ? meta.full_name.trim() : '';
  if (existingFullName) return user;

  const { data } = await supabase.auth.updateUser({
    data: { full_name: trimmed },
  });
  await syncProfileDisplayName(user.id, trimmed).catch(() => {});
  return data.user ?? user;
}

function mapUser(user: SupabaseUser | null): AppAuthUser | null {
  if (!user) return null;
  const meta = user.user_metadata as Record<string, unknown> | undefined;
  const nameFromMeta =
    typeof meta?.full_name === 'string'
      ? meta.full_name
      : typeof meta?.name === 'string'
        ? meta.name
        : null;
  const trimmedMetaName = nameFromMeta?.trim() || '';
  const onboardingCompletedAt =
    typeof meta?.onboarding_completed_at === 'string' ? meta.onboarding_completed_at : null;
  const email = user.email ?? '';
  return {
    id: user.id,
    email,
    name: trimmedMetaName || email.split('@')[0] || strings.common.user,
    hasExplicitName: trimmedMetaName.length > 0,
    providers: getAuthProviders(user),
    createdAt: user.created_at ?? null,
    onboardingCompletedAt,
  };
}

export async function getSession(): Promise<Session | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

export async function signIn(email: string, password: string): Promise<{ user: AppAuthUser | null; error: AuthError | null }> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  return { user: mapUser(data.user), error };
}

/**
 * Native Sign in with Apple → Supabase `signInWithIdToken`.
 *
 * Generates a fresh 256-bit nonce, passes its SHA-256 hex digest to Apple, and
 * gives the raw nonce to Supabase so GoTrue validates the `nonce` claim in
 * Apple's identity token. Apple only returns `credential.fullName` on the first
 * authorization; when present, we immediately write `user_metadata.full_name`
 * and `profiles.display_name` so Hide My Email users don't keep a random
 * privaterelay prefix as their profile name.
 */
export async function signInWithApple(): Promise<SocialSignInResult> {
  try {
    const available = await AppleAuthentication.isAvailableAsync();
    if (!available) {
      return { user: null, cancelled: false, error: { code: 'apple_not_available' } };
    }

    const { rawNonce, hashedNonce } = await generateAppleNonce();
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });

    if (!credential.identityToken) {
      return { user: null, cancelled: false, error: { code: 'missing_id_token' } };
    }

    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'apple',
      token: credential.identityToken,
      nonce: rawNonce,
    });

    if (error) {
      return { user: null, cancelled: false, error };
    }

    let finalUser = data.user;
    const appleName = formatAppleFullName(credential.fullName);
    if (finalUser && appleName) {
      finalUser = await syncSocialDisplayNameIfMissing(finalUser, appleName);
    }

    return { user: mapUser(finalUser), cancelled: false, error: null };
  } catch (err) {
    if (isSocialAuthCancelled(err)) {
      return { user: null, cancelled: true, error: null };
    }
    return { user: null, cancelled: false, error: err };
  }
}

/**
 * Prompts native Apple re-authentication to obtain a fresh single-use
 * `authorizationCode` for server-side token revocation during account deletion
 * (App Store Guideline 5.1.1(v)).
 */
export async function requestAppleRevocationCode(): Promise<{
  authorizationCode: string | null;
  cancelled: boolean;
  error: unknown;
}> {
  try {
    const available = await AppleAuthentication.isAvailableAsync();
    if (!available) {
      return { authorizationCode: null, cancelled: false, error: { code: 'apple_not_available' } };
    }

    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [],
    });

    if (!credential.authorizationCode) {
      return { authorizationCode: null, cancelled: false, error: { code: 'missing_id_token' } };
    }

    return { authorizationCode: credential.authorizationCode, cancelled: false, error: null };
  } catch (err) {
    if (isSocialAuthCancelled(err)) {
      return { authorizationCode: null, cancelled: true, error: null };
    }
    return { authorizationCode: null, cancelled: false, error: err };
  }
}

/**
 * Native Google Sign-In (free `@react-native-google-signin/google-signin`) →
 * Supabase `signInWithIdToken`.
 *
 * The free iOS wrapper does not accept a custom nonce, so Supabase's Google
 * provider has `skip_nonce_check` enabled.
 */
export async function signInWithGoogle(): Promise<SocialSignInResult> {
  if (!ensureGoogleConfigured()) {
    return { user: null, cancelled: false, error: { code: 'google_not_configured' } };
  }

  try {
    const response = await GoogleSignin.signIn();
    if (isCancelledResponse(response)) {
      return { user: null, cancelled: true, error: null };
    }
    if (!isSuccessResponse(response) || !response.data.idToken) {
      return { user: null, cancelled: false, error: { code: 'missing_id_token' } };
    }

    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: response.data.idToken,
    });

    if (error) {
      return { user: null, cancelled: false, error };
    }

    let finalUser = data.user;
    if (finalUser && response.data.user.name) {
      finalUser = await syncSocialDisplayNameIfMissing(finalUser, response.data.user.name);
    }

    return { user: mapUser(finalUser), cancelled: false, error: null };
  } catch (err) {
    if (isSocialAuthCancelled(err)) {
      return { user: null, cancelled: true, error: null };
    }
    return { user: null, cancelled: false, error: err };
  }
}

/** Clears cached Google Sign-In state on this device (best effort, never throws). */
export async function signOutGoogleBestEffort(): Promise<void> {
  if (!googleConfigured) return;
  try {
    await GoogleSignin.signOut();
  } catch {
    // Ignore when the user signed in with email or Apple.
  }
}

/** Revokes Google access on this device during account deletion (best effort). */
export async function revokeGoogleBestEffort(): Promise<void> {
  if (!ensureGoogleConfigured()) return;
  try {
    await GoogleSignin.revokeAccess();
  } catch {
    // Best effort: account is already deleted server-side.
  }
  await signOutGoogleBestEffort();
}

/**
 * Where the confirmation email's button points (`{{ .RedirectTo }}` in the
 * confirmation template). Always the universal link, dev builds included, for
 * the same Go html/template reason as PASSWORD_RESET_REDIRECT_URL.
 */
export const EMAIL_VERIFICATION_REDIRECT_URL = 'https://splitsnap.borak.dev/verify-email';

export async function signUp(
  email: string,
  password: string,
  fullName: string,
): Promise<{ user: AppAuthUser | null; session: Session | null; error: AuthError | null }> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: EMAIL_VERIFICATION_REDIRECT_URL,
    },
  });
  return { user: mapUser(data.user), session: data.session ?? null, error };
}

/** Re-sends the sign-up confirmation email (subject to Supabase's 60 s per-user cooldown). */
export async function resendConfirmationEmail(email: string): Promise<{ error: AuthError | null }> {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: EMAIL_VERIFICATION_REDIRECT_URL },
  });
  return { error };
}

/** Verifies the confirmation email button's `token_hash`; on success the user is signed in. */
export async function verifyEmailLink(
  tokenHash: string,
): Promise<{ user: AppAuthUser | null; error: AuthError | null }> {
  const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'email' });
  return { user: mapUser(data.user), error };
}

/** Verifies the confirmation OTP code typed from the email; on success the user is signed in. */
export async function verifyEmailCode(
  email: string,
  code: string,
): Promise<{ user: AppAuthUser | null; error: AuthError | null }> {
  const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
  return { user: mapUser(data.user), error };
}

/** Updates the signed-in user's display name in `user_metadata` and `profiles`. */
export async function updateDisplayName(fullName: string): Promise<{ error: AuthError | null }> {
  const trimmed = fullName.trim();
  const { data, error } = await supabase.auth.updateUser({
    data: { full_name: trimmed },
  });
  if (!error && data.user) {
    await syncProfileDisplayName(data.user.id, trimmed).catch(() => {});
  }
  return { error };
}

/** Marks the first-time onboarding wizard complete in `user_metadata` and syncs `profiles`. */
export async function completeOnboarding(fullName?: string): Promise<{ error: AuthError | null }> {
  const trimmed = fullName?.trim();
  const payload: Record<string, string> = {
    onboarding_completed_at: new Date().toISOString(),
  };
  if (trimmed) {
    payload.full_name = trimmed;
  }
  const { data, error } = await supabase.auth.updateUser({ data: payload });
  if (!error && data.user && trimmed) {
    await syncProfileDisplayName(data.user.id, trimmed).catch(() => {});
  }
  return { error };
}

/**
 * Where the recovery email's button points (`{{ .RedirectTo }}` in the
 * template). Must be in the project's redirect allow-list, or GoTrue falls
 * back to the Site URL. Always the universal link, dev builds included: the
 * template engine (Go html/template) rewrites a `splitsnap://` href to
 * `#ZgotmplZ`, so a custom-scheme button cannot work.
 */
export const PASSWORD_RESET_REDIRECT_URL = 'https://splitsnap.borak.dev/reset-password';

/**
 * Sends the recovery email. Supabase answers the same way whether or not an
 * account exists, so the UI must not say which it was.
 */
export async function requestPasswordReset(email: string): Promise<{ error: AuthError | null }> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: PASSWORD_RESET_REDIRECT_URL,
  });
  return { error };
}

/** Verifies the email button's `token_hash`; on success the user is signed in. */
export async function verifyRecoveryLink(
  tokenHash: string,
): Promise<{ user: AppAuthUser | null; error: AuthError | null }> {
  const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
  return { user: mapUser(data.user), error };
}

/** Verifies the code typed from the email; on success the user is signed in. */
export async function verifyRecoveryCode(
  email: string,
  code: string,
): Promise<{ user: AppAuthUser | null; error: AuthError | null }> {
  const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: 'recovery' });
  return { user: mapUser(data.user), error };
}

/** How long sign-out waits for the server before giving up on it. */
export const SIGN_OUT_TIMEOUT_MS = 5000;

/**
 * Saves the new password for the recovery session, then ends the account's
 * sessions on other devices (best effort: the password is already changed, so
 * a failure or a slow network here must not fail the reset). The reset screen
 * signs this device out afterwards.
 */
export async function setNewPassword(password: string): Promise<{ error: AuthError | null }> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error };
  await signOutOtherDevices();
  return { error: null };
}

/**
 * Revokes the account's sessions on every other device, after a password
 * change or reset. Best effort and bounded: the caller's own step (the new
 * password) has already succeeded, so this must neither fail nor hang it.
 */
export async function signOutOtherDevices(): Promise<void> {
  await settleWithin(supabase.auth.signOut({ scope: 'others' }), SIGN_OUT_TIMEOUT_MS).catch(() => {});
}

/**
 * Signs this device out. `local` scope removes the stored session *before* it
 * asks the server to revoke the refresh token, so signing out never depends on
 * the network. The default `global` scope keeps the session when that request
 * fails (offline, timeout), which left the app half signed in: the auth context
 * had cleared the user and the data, then the next token refresh brought the
 * user back (seen on the 1.3.0 phone check, 2026-12-01).
 */
export async function signOut(): Promise<{ error: AuthError | null }> {
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  return { error };
}

export function subscribeAuth(callback: (session: Session | null) => void) {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(session);
  });
  return () => {
    data.subscription.unsubscribe();
  };
}

export { mapUser };
