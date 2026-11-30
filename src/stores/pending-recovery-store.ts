/**
 * Pending password recovery — marks a session that came from a reset link or
 * code and has not set a new password yet.
 *
 * Verifying a recovery link signs the user in. Without this flag they could
 * leave the reset screen (or kill the app) and land in the app with a password
 * they still don't know. While it is set for the signed-in user, the (app)
 * layout redirects to /reset-password. Cleared when the new password is saved
 * or the session ends.
 */

import { mmkv } from '@/lib/storage';

const KEY = 'pendingPasswordRecoveryUserId';

export const pendingRecoveryStore = {
  set(userId: string): void {
    mmkv.set(KEY, userId);
  },
  isPendingFor(userId: string | undefined | null): boolean {
    if (!userId) return false;
    return mmkv.getString(KEY) === userId;
  },
  clear(): void {
    mmkv.remove(KEY);
  },
};
