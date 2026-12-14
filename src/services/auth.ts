import type { AuthError, Session, User as SupabaseUser } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';
import { settleWithin } from '@/utils/async';

export type AppAuthUser = {
  id: string;
  email: string;
  name: string;
  createdAt: string | null;
  onboardingCompletedAt: string | null;
};

function mapUser(user: SupabaseUser | null): AppAuthUser | null {
  if (!user) return null;
  const meta = user.user_metadata as Record<string, unknown> | undefined;
  const nameFromMeta =
    typeof meta?.full_name === 'string'
      ? meta.full_name
      : typeof meta?.name === 'string'
        ? meta.name
        : null;
  const onboardingCompletedAt =
    typeof meta?.onboarding_completed_at === 'string' ? meta.onboarding_completed_at : null;
  const email = user.email ?? '';
  return {
    id: user.id,
    email,
    name: nameFromMeta?.trim() || email.split('@')[0] || 'Kullanıcı',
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

/** Updates the signed-in user's display name in `user_metadata` (synced to `profiles` by trigger). */
export async function updateDisplayName(fullName: string): Promise<{ error: AuthError | null }> {
  const { error } = await supabase.auth.updateUser({
    data: { full_name: fullName.trim() },
  });
  return { error };
}

/** Marks the first-time onboarding wizard complete in `user_metadata`. */
export async function completeOnboarding(fullName?: string): Promise<{ error: AuthError | null }> {
  const data: Record<string, string> = {
    onboarding_completed_at: new Date().toISOString(),
  };
  if (fullName?.trim()) {
    data.full_name = fullName.trim();
  }
  const { error } = await supabase.auth.updateUser({ data });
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
