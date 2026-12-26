import { describe, expect, it, jest } from '@jest/globals';

import {
  AUTH_ENCRYPTED_KEY_PREFIX,
  AUTH_INSTALL_MARKER_KEY,
  AUTH_MASTER_KEY_NAME,
  createHardenedAuthStorage,
  type AesGcmCipher,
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

type NodeGcm = {
  update: (data: Uint8Array) => Uint8Array;
  final: () => Uint8Array;
  getAuthTag: () => Uint8Array;
  setAuthTag: (tag: Uint8Array) => void;
};
type NodeGcmFactory = (algorithm: 'aes-256-gcm', key: Uint8Array, iv: Uint8Array) => NodeGcm;
const nodeCrypto = jest.requireActual<{ createCipheriv: NodeGcmFactory; createDecipheriv: NodeGcmFactory }>(
  'node:crypto',
);
const concat = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((part) => [...part]));

/** The standard algorithm from Node; the app uses CryptoKit's. */
const nodeCipher: AesGcmCipher = {
  async encrypt(key, iv, plaintext) {
    const c = nodeCrypto.createCipheriv('aes-256-gcm', key, iv);
    return concat(c.update(plaintext), c.final(), c.getAuthTag());
  },
  async decrypt(key, iv, ciphertext) {
    const d = nodeCrypto.createDecipheriv('aes-256-gcm', key, iv);
    d.setAuthTag(ciphertext.slice(-16));
    return concat(d.update(ciphertext.slice(0, -16)), d.final());
  },
};

function makeHarness(opts?: {
  cipher?: AesGcmCipher;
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
    cipher: opts?.cipher ?? nodeCipher,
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

  it('reads a session that 1.4.0 stored with its JavaScript library', async () => {
    // Written by @noble/ciphers 2.5.0 with 1.4.0's code, before it was removed.
    const { storage, mmkvMap } = makeHarness({
      initialKeychain: {
        [AUTH_MASTER_KEY_NAME]: '0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20',
      },
      initialMmkv: {
        [AUTH_INSTALL_MARKER_KEY]: '1',
        [`${AUTH_ENCRYPTED_KEY_PREFIX}${SESSION_KEY}`]:
          'v1:a0a1a2a3a4a5a6a7a8a9aaab:c2f35c059ed02977207acd0094eb02be75b2c95376abd6f6493ebedf7e6cad4654a3bbf294f0de554013e2a384f3d05275d350007cf59db068141c7e4b147a153cebe29c64c85e959f0fbeae3d8f7070',
      },
    });

    expect(await storage.getItem(SESSION_KEY)).toBe(
      '{"access_token":"eyJ.örnek","user":{"name":"Şule İnce 🎉"}}',
    );
    expect(mmkvMap.size).toBe(2);
  });

  it('keeps the order of calls when encryption is slow', async () => {
    let delay = 20;
    const slowThenFast: AesGcmCipher = {
      ...nodeCipher,
      async encrypt(...args) {
        const wait = delay;
        delay = 0;
        await new Promise((resolve) => setTimeout(resolve, wait));
        return nodeCipher.encrypt(...args);
      },
    };
    const { storage, mmkvMap } = makeHarness({ cipher: slowThenFast });
    await Promise.all([storage.setItem(SESSION_KEY, 'older'), storage.setItem(SESSION_KEY, 'newer')]);
    expect(await storage.getItem(SESSION_KEY)).toBe('newer');

    // A sign-out right after a token refresh must not bring the session back.
    delay = 20;
    await Promise.all([storage.setItem(SESSION_KEY, 'refreshed'), storage.removeItem(SESSION_KEY)]);
    expect(await storage.getItem(SESSION_KEY)).toBeNull();
    expect(mmkvMap.has(`${AUTH_ENCRYPTED_KEY_PREFIX}${SESSION_KEY}`)).toBe(false);
  });

  it('keeps working after a call that failed', async () => {
    let fail = true;
    const { storage } = makeHarness({
      cipher: {
        ...nodeCipher,
        async encrypt(...args) {
          if (fail) throw new Error('native call failed');
          return nodeCipher.encrypt(...args);
        },
      },
    });
    await expect(storage.setItem(SESSION_KEY, 'a')).rejects.toThrow('native call failed');
    fail = false;
    await storage.setItem(SESSION_KEY, 'b');
    expect(await storage.getItem(SESSION_KEY)).toBe('b');
  });

  it('signs out on tampered ciphertext instead of throwing, and a new session replaces it', async () => {
    const { storage, mmkvMap } = makeHarness();
    await storage.setItem(SESSION_KEY, '{"access_token":"valid"}');

    // Tamper with the stored ciphertext tag/bytes.
    const encKey = `${AUTH_ENCRYPTED_KEY_PREFIX}${SESSION_KEY}`;
    const original = mmkvMap.get(encKey)!;
    const tampered = original.slice(0, -2) + (original.endsWith('ff') ? '00' : 'ff');
    mmkvMap.set(encKey, tampered);

    expect(await storage.getItem(SESSION_KEY)).toBeNull();

    await storage.setItem(SESSION_KEY, '{"access_token":"new"}');
    expect(await storage.getItem(SESSION_KEY)).toBe('{"access_token":"new"}');
  });

  it('removes a stored value that is not in our format', async () => {
    const encKey = `${AUTH_ENCRYPTED_KEY_PREFIX}${SESSION_KEY}`;
    for (const broken of ['', 'v1:xx:yy', 'v2:00:00', 'v1:a0a1:00', '{"access_token":"plain"}']) {
      const { storage, mmkvMap } = makeHarness({
        initialKeychain: { [AUTH_MASTER_KEY_NAME]: '01'.repeat(32) },
        initialMmkv: { [AUTH_INSTALL_MARKER_KEY]: '1', [encKey]: broken },
      });
      expect(await storage.getItem(SESSION_KEY)).toBeNull();
      expect(mmkvMap.has(encKey)).toBe(false);
    }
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
