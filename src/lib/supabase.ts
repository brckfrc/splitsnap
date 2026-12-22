import 'react-native-url-polyfill/auto';

import { createClient } from '@supabase/supabase-js';

import { authStorage } from '@/lib/auth-storage';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

if (!isSupabaseConfigured) {
  // Surfaced instead of crashing: `createClient` throws synchronously on an empty
  // URL, which would otherwise abort the whole app at startup (SIGABRT) on builds
  // where the EXPO_PUBLIC_SUPABASE_* env vars weren't provided (e.g. EAS without
  // the production environment variables set).
  console.error(
    '[supabase] Missing EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_KEY. ' +
      'Supabase calls will fail until these are configured for this build.',
  );
}

// supabase-js derives this name from the URL's hostname by default. It is pinned to
// the value production already uses, so existing sessions are still found and a
// later change of backend URL does not orphan the stored session.
const AUTH_STORAGE_KEY = 'sb-vlrbkplylwoejnkwnaab-auth-token';

// Use harmless placeholders when unconfigured so module evaluation never throws.
// Requests will fail gracefully and `isSupabaseConfigured` lets the UI react.
export const supabase = createClient(
  supabaseUrl || 'https://unconfigured.supabase.co',
  supabaseKey || 'unconfigured-anon-key',
  {
    auth: {
      storage: authStorage,
      storageKey: AUTH_STORAGE_KEY,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);
