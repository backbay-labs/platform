/**
 * React hook for BayChat identity management
 *
 * Local implementation that will be replaced with @glia/baychat-react
 * once packages are properly linked.
 */

import { useCallback, useEffect, useState } from 'react';
import * as ed from '@noble/ed25519';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
import { generateMnemonic, mnemonicToSeedSync, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english';

// =============================================================================
// Types
// =============================================================================

export type SpeakeasySigil =
  | 'diamond'
  | 'eye'
  | 'wave'
  | 'crown'
  | 'spiral'
  | 'key'
  | 'star'
  | 'moon';

export interface BayChatIdentity {
  publicKey: string;
  secretKey?: string;
  fingerprint: string;
  sigil: SpeakeasySigil;
  seedPhrase?: string[];
  nickname?: string;
  createdAt: number;
}

// =============================================================================
// Constants
// =============================================================================

const IDENTITY_DB_NAME = 'baychat-identity';
const IDENTITY_STORE_NAME = 'identity';
const IDENTITY_KEY = 'primary';

const SIGILS: readonly SpeakeasySigil[] = [
  'diamond',
  'eye',
  'wave',
  'crown',
  'spiral',
  'key',
  'star',
  'moon',
];

// =============================================================================
// Helpers
// =============================================================================

function computeFingerprint(publicKey: string): string {
  const hash = sha256(hexToBytes(publicKey));
  return bytesToHex(hash).slice(0, 16);
}

function deriveSigil(fingerprint: string): SpeakeasySigil {
  const index = parseInt(fingerprint.slice(0, 2), 16) % SIGILS.length;
  return SIGILS[index];
}

async function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDENTITY_DB_NAME, 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(IDENTITY_STORE_NAME)) {
        db.createObjectStore(IDENTITY_STORE_NAME);
      }
    };
  });
}

// =============================================================================
// Identity Functions
// =============================================================================

async function generateIdentity(): Promise<BayChatIdentity> {
  const mnemonic = generateMnemonic(wordlist, 256);
  const seedPhrase = mnemonic.split(' ');

  const seed = mnemonicToSeedSync(mnemonic);
  const privateKey = seed.slice(0, 32);
  const publicKey = await ed.getPublicKey(privateKey);

  const secretKey = new Uint8Array(64);
  secretKey.set(privateKey);
  secretKey.set(publicKey, 32);

  const publicKeyHex = bytesToHex(publicKey);
  const fingerprint = computeFingerprint(publicKeyHex);
  const sigil = deriveSigil(fingerprint);

  return {
    publicKey: publicKeyHex,
    secretKey: bytesToHex(secretKey),
    fingerprint,
    sigil,
    seedPhrase,
    createdAt: Date.now(),
  };
}

async function recoverIdentity(seedPhrase: string[]): Promise<BayChatIdentity> {
  const mnemonic = seedPhrase.join(' ');

  if (!validateMnemonic(mnemonic, wordlist)) {
    throw new Error('Invalid seed phrase');
  }

  const seed = mnemonicToSeedSync(mnemonic);
  const privateKey = seed.slice(0, 32);
  const publicKey = await ed.getPublicKey(privateKey);

  const secretKey = new Uint8Array(64);
  secretKey.set(privateKey);
  secretKey.set(publicKey, 32);

  const publicKeyHex = bytesToHex(publicKey);
  const fingerprint = computeFingerprint(publicKeyHex);
  const sigil = deriveSigil(fingerprint);

  return {
    publicKey: publicKeyHex,
    secretKey: bytesToHex(secretKey),
    fingerprint,
    sigil,
    createdAt: Date.now(),
  };
}

async function saveIdentity(identity: BayChatIdentity): Promise<void> {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(IDENTITY_STORE_NAME, 'readwrite');
    const store = transaction.objectStore(IDENTITY_STORE_NAME);

    const toStore: Omit<BayChatIdentity, 'seedPhrase'> = {
      publicKey: identity.publicKey,
      secretKey: identity.secretKey,
      fingerprint: identity.fingerprint,
      sigil: identity.sigil,
      nickname: identity.nickname,
      createdAt: identity.createdAt,
    };

    const request = store.put(toStore, IDENTITY_KEY);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve();
  });
}

async function loadIdentity(): Promise<BayChatIdentity | null> {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(IDENTITY_STORE_NAME, 'readonly');
    const store = transaction.objectStore(IDENTITY_STORE_NAME);

    const request = store.get(IDENTITY_KEY);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result ?? null);
  });
}

async function hasIdentity(): Promise<boolean> {
  const identity = await loadIdentity();
  return identity !== null;
}

async function deleteIdentity(): Promise<void> {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(IDENTITY_STORE_NAME, 'readwrite');
    const store = transaction.objectStore(IDENTITY_STORE_NAME);

    const request = store.delete(IDENTITY_KEY);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve();
  });
}

// =============================================================================
// Hook
// =============================================================================

export interface UseIdentityState {
  identity: BayChatIdentity | null;
  loading: boolean;
  error: Error | null;
  showingSeedPhrase: boolean;
}

export interface UseIdentityActions {
  create: () => Promise<BayChatIdentity>;
  recover: (seedPhrase: string[]) => Promise<BayChatIdentity>;
  setNickname: (nickname: string) => Promise<void>;
  clear: () => Promise<void>;
  acknowledgeSeedPhrase: () => void;
}

export type UseIdentityReturn = UseIdentityState & UseIdentityActions;

export function useIdentity(): UseIdentityReturn {
  const [identity, setIdentity] = useState<BayChatIdentity | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [showingSeedPhrase, setShowingSeedPhrase] = useState(false);

  useEffect(() => {
    let mounted = true;

    async function load() {
      try {
        const exists = await hasIdentity();
        if (exists && mounted) {
          const loaded = await loadIdentity();
          if (mounted) {
            setIdentity(loaded);
          }
        }
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err : new Error('Failed to load identity'));
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      mounted = false;
    };
  }, []);

  const create = useCallback(async (): Promise<BayChatIdentity> => {
    setLoading(true);
    setError(null);

    try {
      const newIdentity = await generateIdentity();
      await saveIdentity(newIdentity);
      setIdentity(newIdentity);
      setShowingSeedPhrase(true);
      return newIdentity;
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to create identity');
      setError(error);
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  const recover = useCallback(async (seedPhrase: string[]): Promise<BayChatIdentity> => {
    setLoading(true);
    setError(null);

    try {
      const recovered = await recoverIdentity(seedPhrase);
      await saveIdentity(recovered);
      setIdentity(recovered);
      setShowingSeedPhrase(false);
      return recovered;
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to recover identity');
      setError(error);
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  const setNickname = useCallback(
    async (nickname: string): Promise<void> => {
      if (!identity) {
        throw new Error('No identity to update');
      }

      const updated = { ...identity, nickname };
      await saveIdentity(updated);
      setIdentity(updated);
    },
    [identity]
  );

  const clear = useCallback(async (): Promise<void> => {
    await deleteIdentity();
    setIdentity(null);
    setShowingSeedPhrase(false);
  }, []);

  const acknowledgeSeedPhrase = useCallback(() => {
    setShowingSeedPhrase(false);
  }, []);

  return {
    identity,
    loading,
    error,
    showingSeedPhrase,
    create,
    recover,
    setNickname,
    clear,
    acknowledgeSeedPhrase,
  };
}
