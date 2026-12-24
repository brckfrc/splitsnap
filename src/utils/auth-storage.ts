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
 * - The cipher is injected: the app passes Apple's CryptoKit (`expo-crypto`), the
 *   tests pass Node's. 1.4.0 used a JavaScript library; the stored format is the
 *   same standard AES-256-GCM (`v1:<iv>:<ciphertext + 16-byte tag>`, hex), so
 *   either version reads what the other wrote.
 * - Zero-logout migration: existing users upgrading from plaintext AsyncStorage
 *   also lack the MMKV install marker on first launch, so we do NOT delete
 *   legacy AsyncStorage during initialization. On the first `getItem(key)`, if
 *   no encrypted entry exists yet, we read the legacy AsyncStorage value,
 *   encrypt it into the new store, delete the legacy plaintext entry, and
 *   return the session seamlessly.
 */

export const AUTH_MASTER_KEY_NAME = 'splitsnap.auth.encryption_key.v1';
export const AUTH_INSTALL_MARKER_KEY = 'splitsnap.auth.install_initialized.v1';
export const AUTH_ENCRYPTED_KEY_PREFIX = 'auth_enc:v1:';

const PAYLOAD_VERSION = 'v1';
const KEY_BYTES = 32; // AES-256
const IV_BYTES = 12; // 96-bit GCM nonce
const TAG_BYTES = 16;

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (const byte of bytes) hex += byte.toString(16).padStart(2, '0');
  return hex;
}

/** Throws on anything that is not whole hex bytes. */
function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(hex)) throw new Error('invalid hex');
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

/** AES-256-GCM. The 16-byte tag is the end of the ciphertext, as CryptoKit and WebCrypto have it. */
export type AesGcmCipher = {
  encrypt: (key: Uint8Array, iv: Uint8Array, plaintext: Uint8Array) => Promise<Uint8Array>;
  /** Rejects when the key is wrong or the data was changed. */
  decrypt: (key: Uint8Array, iv: Uint8Array, ciphertext: Uint8Array) => Promise<Uint8Array>;
};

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
  cipher: AesGcmCipher;
  getRandomBytes: (length: number) => Uint8Array;
};

export type SupabaseAuthStorageAdapter = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

async function encryptValue(
  cipher: AesGcmCipher,
  masterKey: Uint8Array,
  plaintext: string,
  getRandomBytes: (length: number) => Uint8Array,
): Promise<string> {
  const iv = getRandomBytes(IV_BYTES);
  const encrypted = await cipher.encrypt(masterKey, iv, new TextEncoder().encode(plaintext));
  return `${PAYLOAD_VERSION}:${bytesToHex(iv)}:${bytesToHex(encrypted)}`;
}

/** Splits a stored value; `null` when it is not one of ours. */
function parsePayload(serialized: string): { iv: Uint8Array; ciphertext: Uint8Array } | null {
  const parts = serialized.split(':');
  if (parts.length !== 3 || parts[0] !== PAYLOAD_VERSION) return null;
  try {
    const iv = hexToBytes(parts[1]);
    const ciphertext = hexToBytes(parts[2]);
    return iv.length === IV_BYTES && ciphertext.length >= TAG_BYTES ? { iv, ciphertext } : null;
  } catch {
    return null;
  }
}

export function createHardenedAuthStorage(
  deps: HardenedAuthStorageDeps,
): SupabaseAuthStorageAdapter {
  const { secureKeyStore, ciphertextStore, legacyStore, installMarker, cipher, getRandomBytes } = deps;

  /**
   * Encryption is asynchronous, so two calls could finish in the wrong order: an
   * older session written over a newer one, or a session written back after the
   * sign-out that removed it. Every call waits for the one before it.
   */
  let queue: Promise<unknown> = Promise.resolve();
  function inOrder<T>(run: () => Promise<T>): Promise<T> {
    const result = queue.then(run);
    queue = result.catch(() => {});
    return result;
  }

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
    const serialized = await encryptValue(cipher, masterKey, value, getRandomBytes);
    ciphertextStore.setItem(`${AUTH_ENCRYPTED_KEY_PREFIX}${key}`, serialized);
  }

  async function getItem(key: string): Promise<string | null> {
    await ensureInitialized();

    const encKey = `${AUTH_ENCRYPTED_KEY_PREFIX}${key}`;
    const encrypted = ciphertextStore.getItem(encKey);
    if (encrypted !== null) {
      const masterKey = await readExistingMasterKey();
      if (!masterKey) {
        ciphertextStore.removeItem(encKey);
        return null;
      }
      const payload = parsePayload(encrypted);
      if (!payload) {
        ciphertextStore.removeItem(encKey);
        return null;
      }
      try {
        const plaintext = await cipher.decrypt(masterKey, payload.iv, payload.ciphertext);
        return new TextDecoder().decode(plaintext);
      } catch {
        // Changed data or the wrong key: signed out. The value stays, because
        // the failure can also be the native call's own and the next launch
        // may read it; a new sign-in writes over it either way.
        return null;
      }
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
  }

  async function setItem(key: string, value: string): Promise<void> {
    await ensureInitialized();
    await writeEncrypted(key, value);
    // Ensure no legacy plaintext copy lingers in AsyncStorage.
    await legacyStore.removeItem(key).catch(() => {});
  }

  async function removeItem(key: string): Promise<void> {
    await ensureInitialized();
    ciphertextStore.removeItem(`${AUTH_ENCRYPTED_KEY_PREFIX}${key}`);
    await legacyStore.removeItem(key).catch(() => {});
  }

  return {
    getItem: (key) => inOrder(() => getItem(key)),
    setItem: (key, value) => inOrder(() => setItem(key, value)),
    removeItem: (key) => inOrder(() => removeItem(key)),
  };
}
