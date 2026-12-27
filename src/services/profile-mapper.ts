/**
 * Shared profile mapping utilities for Supabase row → domain model conversion.
 * Used by groups-supabase.ts and expenses-supabase.ts.
 */

import { strings } from '@/i18n';
import type { User } from '@/types';

/** What `delete-account` writes in place of the name, whatever language the app is in. */
const DELETED_ACCOUNT_NAME = 'Silinmiş Kullanıcı';

export type ProfileRow = {
  display_name: string;
  /** Optional: group-scoped queries deliberately leave it out of the projection. */
  email?: string | null;
  avatar_url: string | null;
};

export function mapProfileToUser(userId: string, p: ProfileRow | null | undefined): User {
  if (!p) {
    return { id: userId, name: strings.common.user, email: '', avatar: '👤' };
  }
  return {
    id: userId,
    name:
      p.display_name === DELETED_ACCOUNT_NAME
        ? strings.common.deletedUser
        : p.display_name || strings.common.user,
    email: p.email ?? '',
    avatar: p.avatar_url ?? '👤',
  };
}

export function unwrapProfile<T extends ProfileRow>(
  profiles: T | T[] | null | undefined,
): T | null {
  if (!profiles) return null;
  return Array.isArray(profiles) ? profiles[0] ?? null : profiles;
}
