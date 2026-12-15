import { describe, expect, it, jest } from '@jest/globals';

import {
  AUTH_ENCRYPTED_KEY_PREFIX,
  AUTH_INSTALL_MARKER_KEY,
  AUTH_MASTER_KEY_NAME,
  createHardenedAuthStorage,
  type CiphertextStore,
  type InstallMarkerStore,
  type LegacyPlaintextStore,
  type SecureKeyStore,
} from './auth-storage';

let entropyCounter = 1;
function randomBytes(length: number): Uint8Array {
  const buf = new Uint8Array(length);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(buf);
    return buf;
  }
  for (let i = 0; i < length; i++) {
    entropyCounter = (entropyCounter * 1664525 + 1013904223) >>> 0;
    buf[i] = entropyCounter & 0xff;
  }
  return buf;
}

function makeHarness(opts?: {
  initialKeychain?: Record<string, string>;
  initialMmkv?: Record<string, string>;
  initialLegacyAsyncStorage?: Record<string, string>;
}) {
  const keychain = new Map<string, string>(Object.entries(opts?.initialKeychain ?? {}));
  const mmkvMap = new Map<string, string>(Object.entries(opts?.initialMmkv ?? {}));
  const legacyMap = new Map<string, string>(Object.entries(opts?.initialLegacyAsyncStorage ?? {}));

  const secureKeyStore: SecureKeyStore = {
    getItem: jest.fn(async (k: string) => keychain.get(k) ?? null),
    setItem: jest.fn(async (k: string, v: string) => {
      keychain.set(k, v);
    }),
    deleteItem: jest.fn(async (k: string) => {
      keychain.delete(k);
    }),
  };

  const ciphertextStore: CiphertextStore = {
    getItem: (k) => mmkvMap.get(k) ?? null,
    setItem: (k, v) => {
      mmkvMap.set(k, v);
    },
    removeItem: (k) => {
      mmkvMap.delete(k);
    },
  };

  const legacyStore: LegacyPlaintextStore = {
    getItem: jest.fn(async (k: string) => legacyMap.get(k) ?? null),
    removeItem: jest.fn(async (k: string) => {
      legacyMap.delete(k);
    }),
  };

  const installMarker: InstallMarkerStore = {
    isInitialized: () => mmkvMap.get(AUTH_INSTALL_MARKER_KEY) === '1',
    markInitialized: () => {
      mmkvMap.set(AUTH_INSTALL_MARKER_KEY, '1');
    },
  };

  const storage = createHardenedAuthStorage({
    secureKeyStore,
    ciphertextStore,
    legacyStore,
    installMarker,
    getRandomBytes: randomBytes,
  });

  return { storage, keychain, mmkvMap, legacyMap, secureKeyStore, legacyStore };
}

describe('createHardenedAuthStorage', () => {
  const SESSION_KEY = 'sb-vlrbkplylwoejnkwnaab-auth-token';

  it('encrypts and decrypts large (>2 KB) Supabase sessions while keeping Keychain values tiny', async () => {
    const { storage, keychain, mmkvMap } = makeHarness();
    const largeSession = JSON.stringify({
      access_token: 'eyJ' + 'a'.repeat(4000),
      refresh_token: 'rt_' + 'b'.repeat(512),
      user: { id: 'user-1', email: 'deniz@borak.dev', user_metadata: { full_name: 'Deniz Kaya' } },
    });
    expect(largeSession.length).toBeGreaterThan(4096);

    await storage.setItem(SESSION_KEY, largeSession);

    // Keychain stores ONLY the 256-bit hex key (64 bytes << 2048-byte SecureStore limit).
    const storedKeyHex = keychain.get(AUTH_MASTER_KEY_NAME);
    expect(storedKeyHex).toBeDefined();
    expect(storedKeyHex!.length).toBe(64);

    // Ciphertext store does NOT contain plaintext session data.
    const storedCiphertext = mmkvMap.get(`${AUTH_ENCRYPTED_KEY_PREFIX}${SESSION_KEY}`);
    expect(storedCiphertext).toBeDefined();
    expect(storedCiphertext!.startsWith('v1:')).toBe(true);
    expect(storedCiphertext).not.toContain('deniz@borak.dev');
    expect(storedCiphertext).not.toContain('eyJaaaa');

    // Reading back returns the exact original session.
    const loaded = await storage.getItem(SESSION_KEY);
    expect(loaded).toBe(largeSession);
  });

  it('migrates an existing plaintext AsyncStorage session on first launch and deletes the old copy', async () => {
    const legacySession = JSON.stringify({ access_token: 'legacy-jwt', refresh_token: 'legacy-rt' });
    const { storage, keychain, mmkvMap, legacyMap } = makeHarness({
      initialLegacyAsyncStorage: { [SESSION_KEY]: legacySession },
    });

    // Upgrading user has no install marker yet, but legacy AsyncStorage holds their session.
    expect(mmkvMap.has(AUTH_INSTALL_MARKER_KEY)).toBe(false);

    const migrated = await storage.getItem(SESSION_KEY);
    expect(migrated).toBe(legacySession);

    // Legacy plaintext copy is deleted from AsyncStorage.
    expect(legacyMap.has(SESSION_KEY)).toBe(false);
    // Encrypted copy now lives in MMKV and master key is in Keychain.
    expect(mmkvMap.has(`${AUTH_ENCRYPTED_KEY_PREFIX}${SESSION_KEY}`)).toBe(true);
    expect(keychain.has(AUTH_MASTER_KEY_NAME)).toBe(true);
    expect(mmkvMap.get(AUTH_INSTALL_MARKER_KEY)).toBe('1');

    // Subsequent launch (fresh adapter instance with existing MMKV + Keychain) still decrypts it.
    const secondLaunch = makeHarness({
      initialKeychain: Object.fromEntries(keychain),
      initialMmkv: Object.fromEntries(mmkvMap),
    });
    expect(await secondLaunch.storage.getItem(SESSION_KEY)).toBe(legacySession);
    expect(secondLaunch.secureKeyStore.deleteItem).not.toHaveBeenCalled();
  });

  it('clears stale Keychain state on a fresh reinstall when MMKV install marker is absent', async () => {
    // 1. Simulate a previous install that wrote a session and master key.
    const firstInstall = makeHarness();
    await firstInstall.storage.setItem(SESSION_KEY, '{"access_token":"old-secret"}');
    const survivingKeychain = Object.fromEntries(firstInstall.keychain);
    expect(survivingKeychain[AUTH_MASTER_KEY_NAME]).toBeDefined();

    // 2. Simulate iOS uninstall + reinstall: MMKV & AsyncStorage are wiped, Keychain survives.
    const reinstall = makeHarness({
      initialKeychain: survivingKeychain,
      initialMmkv: {},
      initialLegacyAsyncStorage: {},
    });

    const session = await reinstall.storage.getItem(SESSION_KEY);
    expect(session).toBeNull();
    expect(reinstall.secureKeyStore.deleteItem).toHaveBeenCalledWith(AUTH_MASTER_KEY_NAME);
    expect(reinstall.keychain.has(AUTH_MASTER_KEY_NAME)).toBe(false);
    expect(reinstall.mmkvMap.get(AUTH_INSTALL_MARKER_KEY)).toBe('1');
  });

  it('fails closed and removes corrupted or tampered ciphertext instead of throwing', async () => {
    const { storage, mmkvMap } = makeHarness();
    await storage.setItem(SESSION_KEY, '{"access_token":"valid"}');

    // Tamper with the stored ciphertext tag/bytes.
    const encKey = `${AUTH_ENCRYPTED_KEY_PREFIX}${SESSION_KEY}`;
    const original = mmkvMap.get(encKey)!;
    const tampered = original.slice(0, -2) + (original.endsWith('ff') ? '00' : 'ff');
    mmkvMap.set(encKey, tampered);

    expect(await storage.getItem(SESSION_KEY)).toBeNull();
    expect(mmkvMap.has(encKey)).toBe(false);
  });

  it('removes both encrypted and legacy entries on removeItem', async () => {
    const { storage, mmkvMap, legacyMap } = makeHarness({
      initialLegacyAsyncStorage: { [SESSION_KEY]: 'old-plaintext' },
    });
    await storage.setItem(SESSION_KEY, 'new-encrypted');
    await storage.removeItem(SESSION_KEY);

    expect(mmkvMap.has(`${AUTH_ENCRYPTED_KEY_PREFIX}${SESSION_KEY}`)).toBe(false);
    expect(legacyMap.has(SESSION_KEY)).toBe(false);
    expect(await storage.getItem(SESSION_KEY)).toBeNull();
  });

  it('shares a single master key creation across concurrent setItem calls', async () => {
    const { storage, secureKeyStore } = makeHarness();

    await Promise.all([
      storage.setItem('key-1', 'value-1'),
      storage.setItem('key-2', 'value-2'),
    ]);

    expect(secureKeyStore.setItem).toHaveBeenCalledTimes(1);
    expect(await storage.getItem('key-1')).toBe('value-1');
    expect(await storage.getItem('key-2')).toBe('value-2');
  });
});
