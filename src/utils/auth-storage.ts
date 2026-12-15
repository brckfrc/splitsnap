/**
 * Hardened auth session storage adapter (LargeSecureStore pattern with
 * authenticated AES-256-GCM encryption).
 *
 * Why this architecture:
 * - `expo-secure-store` (iOS Keychain) enforces a ~2 KB per-item limit, which
 *   Supabase JWT + multi-provider session payloads can exceed.
 * - We store only a 256-bit (32-byte) master encryption key in Keychain
 *   (`AFTER_FIRST_UNLOCK` so background token refresh works while locked) and
 *   store the AES-256-GCM ciphertext (fresh random 96-bit IV per write) in
 *   app-sandbox storage (MMKV), which has no 2 KB limit and is wiped by iOS on
 *   uninstall.
 * - Reinstall protection: iOS Keychain survives app uninstall, while MMKV does
 *   not. On first access, if the MMKV install marker is absent, we delete any
 *   stale master key from Keychain before continuing so a reinstalled app never
 *   inherits an old Keychain key.
 * - Zero-logout migration: existing users upgrading from plaintext AsyncStorage
 *   also lack the MMKV install marker on first launch, so we do NOT delete
 *   legacy AsyncStorage during initialization. On the first `getItem(key)`, if
 *   no encrypted entry exists yet, we read the legacy AsyncStorage value,
 *   encrypt it into the new store, delete the legacy plaintext entry, and
 *   return the session seamlessly.
 */

import { gcm } from '@noble/ciphers/aes.js';
import { bytesToHex, bytesToUtf8, hexToBytes, utf8ToBytes } from '@noble/ciphers/utils.js';

export const AUTH_MASTER_KEY_NAME = 'splitsnap.auth.encryption_key.v1';
export const AUTH_INSTALL_MARKER_KEY = 'splitsnap.auth.install_initialized.v1';
export const AUTH_ENCRYPTED_KEY_PREFIX = 'auth_enc:v1:';

const PAYLOAD_VERSION = 'v1';
const KEY_BYTES = 32; // AES-256
const IV_BYTES = 12; // 96-bit GCM nonce

export type SecureKeyStore = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  deleteItem: (key: string) => Promise<void>;
};

export type CiphertextStore = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

export type LegacyPlaintextStore = {
  getItem: (key: string) => Promise<string | null>;
  removeItem: (key: string) => Promise<void>;
};

export type InstallMarkerStore = {
  isInitialized: () => boolean;
  markInitialized: () => void;
};

export type HardenedAuthStorageDeps = {
  secureKeyStore: SecureKeyStore;
  ciphertextStore: CiphertextStore;
  legacyStore: LegacyPlaintextStore;
  installMarker: InstallMarkerStore;
  getRandomBytes: (length: number) => Uint8Array;
};

export type SupabaseAuthStorageAdapter = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

function encryptValue(
  masterKey: Uint8Array,
  plaintext: string,
  getRandomBytes: (length: number) => Uint8Array,
): string {
  const iv = getRandomBytes(IV_BYTES);
  const cipher = gcm(masterKey, iv);
  const encrypted = cipher.encrypt(utf8ToBytes(plaintext));
  return `${PAYLOAD_VERSION}:${bytesToHex(iv)}:${bytesToHex(encrypted)}`;
}

function decryptValue(masterKey: Uint8Array, serialized: string): string | null {
  const parts = serialized.split(':');
  if (parts.length !== 3 || parts[0] !== PAYLOAD_VERSION) return null;
  try {
    const iv = hexToBytes(parts[1]);
    const ciphertext = hexToBytes(parts[2]);
    if (iv.length !== IV_BYTES || ciphertext.length < 16) return null;
    const cipher = gcm(masterKey, iv);
    const decrypted = cipher.decrypt(ciphertext);
    return bytesToUtf8(decrypted);
  } catch {
    return null;
  }
}

export function createHardenedAuthStorage(
  deps: HardenedAuthStorageDeps,
): SupabaseAuthStorageAdapter {
  const { secureKeyStore, ciphertextStore, legacyStore, installMarker, getRandomBytes } = deps;

  let initPromise: Promise<void> | null = null;
  let cachedMasterKey: Uint8Array | null = null;
  let keyLoadPromise: Promise<Uint8Array | null> | null = null;

  async function ensureInitialized(): Promise<void> {
    if (!initPromise) {
      initPromise = (async () => {
        if (!installMarker.isInitialized()) {
          // Fresh install, reinstall, or first boot upgrading from AsyncStorage.
          // Purge any stale Keychain master key left behind from a prior install;
          // legacy AsyncStorage is intentionally left untouched so upgrading
          // users migrate seamlessly on their first `getItem`.
          cachedMasterKey = null;
          await secureKeyStore.deleteItem(AUTH_MASTER_KEY_NAME).catch(() => {});
          installMarker.markInitialized();
        }
      })();
    }
    await initPromise;
  }

  async function readExistingMasterKey(): Promise<Uint8Array | null> {
    if (cachedMasterKey) return cachedMasterKey;
    if (!keyLoadPromise) {
      keyLoadPromise = (async () => {
        const hex = await secureKeyStore.getItem(AUTH_MASTER_KEY_NAME);
        if (!hex) return null;
        try {
          const bytes = hexToBytes(hex);
          if (bytes.length !== KEY_BYTES) return null;
          cachedMasterKey = bytes;
          return bytes;
        } catch {
          return null;
        }
      })().finally(() => {
        keyLoadPromise = null;
      });
    }
    return keyLoadPromise;
  }

  async function getOrCreateMasterKey(): Promise<Uint8Array> {
    const existing = await readExistingMasterKey();
    if (existing) return existing;

    if (!keyLoadPromise) {
      keyLoadPromise = (async () => {
        // Re-check inside the single-flight lock in case another caller just created it.
        const rechecked = await secureKeyStore.getItem(AUTH_MASTER_KEY_NAME);
        if (rechecked) {
          try {
            const bytes = hexToBytes(rechecked);
            if (bytes.length === KEY_BYTES) {
              cachedMasterKey = bytes;
              return bytes;
            }
          } catch {
            // Fall through and rotate corrupted key.
          }
        }
        const fresh = getRandomBytes(KEY_BYTES);
        await secureKeyStore.setItem(AUTH_MASTER_KEY_NAME, bytesToHex(fresh));
        cachedMasterKey = fresh;
        return fresh;
      })().finally(() => {
        keyLoadPromise = null;
      });
    }

    const resolved = await keyLoadPromise;
    if (!resolved) {
      throw new Error('Failed to initialize auth encryption key');
    }
    return resolved;
  }

  async function writeEncrypted(key: string, value: string): Promise<void> {
    const masterKey = await getOrCreateMasterKey();
    const serialized = encryptValue(masterKey, value, getRandomBytes);
    ciphertextStore.setItem(`${AUTH_ENCRYPTED_KEY_PREFIX}${key}`, serialized);
  }

  return {
    async getItem(key: string): Promise<string | null> {
      await ensureInitialized();

      const encKey = `${AUTH_ENCRYPTED_KEY_PREFIX}${key}`;
      const encrypted = ciphertextStore.getItem(encKey);
      if (encrypted !== null) {
        const masterKey = await readExistingMasterKey();
        if (!masterKey) {
          ciphertextStore.removeItem(encKey);
          return null;
        }
        const decrypted = decryptValue(masterKey, encrypted);
        if (decrypted === null) {
          ciphertextStore.removeItem(encKey);
          return null;
        }
        return decrypted;
      }

      // One-time transparent migration from legacy plaintext AsyncStorage.
      const legacy = await legacyStore.getItem(key);
      if (legacy !== null) {
        try {
          await writeEncrypted(key, legacy);
          await legacyStore.removeItem(key).catch(() => {});
        } catch {
          // If encryption fails unexpectedly, still return the legacy session
          // rather than forcibly logging the user out; next launch retries.
        }
        return legacy;
      }

      return null;
    },

    async setItem(key: string, value: string): Promise<void> {
      await ensureInitialized();
      await writeEncrypted(key, value);
      // Ensure no legacy plaintext copy lingers in AsyncStorage.
      await legacyStore.removeItem(key).catch(() => {});
    },

    async removeItem(key: string): Promise<void> {
      await ensureInitialized();
      ciphertextStore.removeItem(`${AUTH_ENCRYPTED_KEY_PREFIX}${key}`);
      await legacyStore.removeItem(key).catch(() => {});
    },
  };
}
