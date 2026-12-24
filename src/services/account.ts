/**
 * Account service — sensitive account-level operations.
 */

import { supabase } from '@/lib/supabase';
import { UserFacingError } from '@/utils/api-errors';
import { deleteAccountErrorMessage } from '@/utils/social-auth';

export type DeleteAccountOptions = {
  /** Fresh single-use Apple authorizationCode for server-side token revocation (App Store 5.1.1(v)). */
  appleAuthorizationCode?: string;
};

/**
 * Permanently deletes the current user's account via the `delete-account`
 * Edge Function. The function revokes Apple tokens (when the account uses Sign
 * in with Apple), anonymizes the profile, and disables login so the account can
 * never be accessed again, while shared expense history is retained in
 * anonymized form (Apple Guideline 5.1.1(v)).
 *
 * The caller is responsible for signing out afterwards.
 */
export async function deleteAccount(options?: DeleteAccountOptions): Promise<void> {
  const body = options?.appleAuthorizationCode
    ? { appleAuthorizationCode: options.appleAuthorizationCode }
    : undefined;

  const { data, error } = await supabase.functions.invoke('delete-account', {
    method: 'POST',
    ...(body ? { body } : {}),
  });

  if (error) {
    // When the Edge Function returns a non-2xx JSON payload `{ error: code }`,
    // FunctionsHttpError exposes the Response on `error.context`.
    let errorCode: string | null = null;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === 'function') {
        const parsed = (await ctx.json()) as { error?: unknown };
        if (typeof parsed?.error === 'string') {
          errorCode = parsed.error;
        }
      }
    } catch {
      // Ignore response parsing errors and fall back to generic message.
    }
    throw new UserFacingError(deleteAccountErrorMessage(errorCode ?? error.message));
  }

  if (data && typeof data === 'object' && 'error' in data) {
    const code = String((data as { error: unknown }).error);
    throw new UserFacingError(deleteAccountErrorMessage(code));
  }
}
