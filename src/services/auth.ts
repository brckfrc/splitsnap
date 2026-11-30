import type { AuthError, Session, User as SupabaseUser } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';

export type AppAuthUser = {
  id: string;
  email: string;
  name: string;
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
  const email = user.email ?? '';
  return {
    id: user.id,
    email,
    name: nameFromMeta?.trim() || email.split('@')[0] || 'Kullanıcı',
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

export async function signUp(
  email: string,
  password: string,
  fullName: string,
): Promise<{ user: AppAuthUser | null; session: Session | null; error: AuthError | null }> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });
  return { user: mapUser(data.user), session: data.session ?? null, error };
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

/**
 * Saves the new password for the recovery session. The reset screen then signs
 * out globally, which also ends the account's sessions on other devices.
 */
export async function setNewPassword(password: string): Promise<{ error: AuthError | null }> {
  const { error } = await supabase.auth.updateUser({ password });
  return { error };
}

export async function signOut(): Promise<{ error: AuthError | null }> {
  const { error } = await supabase.auth.signOut();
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
