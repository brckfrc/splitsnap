/**
 * Native-wired hardened auth storage for Supabase (`src/lib/supabase.ts`).
 *
 * Uses iOS Keychain (`expo-secure-store`) with `AFTER_FIRST_UNLOCK` for the
 * 256-bit master encryption key (so background token refresh works while the
 * device is locked), MMKV for the AES-256-GCM ciphertext and fresh-install
 * marker, and AsyncStorage strictly for one-time migration & cleanup of legacy
 * plaintext sessions.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import { mmkv } from '@/lib/storage';
import {
  AUTH_INSTALL_MARKER_KEY,
  createHardenedAuthStorage,
  type SupabaseAuthStorageAdapter,
} from '@/utils/auth-storage';

const KEYCHAIN_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

export const authStorage: SupabaseAuthStorageAdapter = createHardenedAuthStorage({
  secureKeyStore: {
    getItem: (key) => SecureStore.getItemAsync(key, KEYCHAIN_OPTIONS),
    setItem: (key, value) => SecureStore.setItemAsync(key, value, KEYCHAIN_OPTIONS),
    deleteItem: (key) => SecureStore.deleteItemAsync(key, KEYCHAIN_OPTIONS),
  },
  ciphertextStore: {
    getItem: (key) => mmkv.getString(key) ?? null,
    setItem: (key, value) => mmkv.set(key, value),
    removeItem: (key) => {
      mmkv.remove(key);
    },
  },
  legacyStore: {
    getItem: (key) => AsyncStorage.getItem(key),
    removeItem: (key) => AsyncStorage.removeItem(key),
  },
  installMarker: {
    isInitialized: () => mmkv.getString(AUTH_INSTALL_MARKER_KEY) === '1',
    markInitialized: () => mmkv.set(AUTH_INSTALL_MARKER_KEY, '1'),
  },
  getRandomBytes: (length) => Crypto.getRandomBytes(length),
});
