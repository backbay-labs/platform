/**
 * Aegis Key Storage
 *
 * Secure storage for Aegis keypairs. Attempts to use OS keychain first,
 * falls back to encrypted file storage in ~/.aegis/
 */

import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto"
import { homedir } from "node:os"
import { join } from "node:path"
import { mkdir, readFile, writeFile, access, chmod } from "node:fs/promises"

// Storage constants
const AEGIS_DIR = join(homedir(), ".aegis")
const PRIVATE_KEY_FILE = join(AEGIS_DIR, "private.key.enc")
const PUBLIC_KEY_FILE = join(AEGIS_DIR, "public.key")
const NODE_ID_FILE = join(AEGIS_DIR, "node_id")
const KEYCHAIN_SERVICE = "aegis-node"
const KEYCHAIN_ACCOUNT = "default"

// Encryption constants
const ALGORITHM = "aes-256-gcm"
const KEY_LENGTH = 32
const IV_LENGTH = 16
const AUTH_TAG_LENGTH = 16
const SALT_LENGTH = 32
const SCRYPT_N = 2 ** 14
const SCRYPT_R = 8
const SCRYPT_P = 1

/**
 * Storage interface for Aegis keys.
 */
export interface AegisStorage {
  /** Store private key securely */
  storePrivateKey(privateKey: string): Promise<void>
  /** Retrieve private key */
  getPrivateKey(): Promise<string | null>
  /** Store public key */
  storePublicKey(publicKey: string): Promise<void>
  /** Retrieve public key */
  getPublicKey(): Promise<string | null>
  /** Store node_id */
  storeNodeId(nodeId: string): Promise<void>
  /** Retrieve node_id */
  getNodeId(): Promise<string | null>
  /** Check if identity exists */
  hasIdentity(): Promise<boolean>
  /** Clear all stored data */
  clear(): Promise<void>
}

/**
 * Get or derive encryption passphrase.
 * In production, this would integrate with OS-level secrets or prompts.
 * For now, derive from machine-specific data.
 */
function getEncryptionPassphrase(): string {
  // Combine machine-specific values for a deterministic passphrase
  // In production, prompt user or use secure enclave
  const machineId = `${homedir()}-${process.env.USER || "aegis"}`
  return machineId
}

/**
 * Encrypt data with AES-256-GCM.
 */
function encrypt(plaintext: string, passphrase: string): Buffer {
  const salt = randomBytes(SALT_LENGTH)
  const key = scryptSync(passphrase, salt, KEY_LENGTH, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  })
  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv(ALGORITHM, key, iv)

  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()])
  const authTag = cipher.getAuthTag()

  // Format: salt (32) + iv (16) + authTag (16) + encrypted
  return Buffer.concat([salt, iv, authTag, encrypted])
}

/**
 * Decrypt data with AES-256-GCM.
 */
function decrypt(data: Buffer, passphrase: string): string {
  const salt = data.subarray(0, SALT_LENGTH)
  const iv = data.subarray(SALT_LENGTH, SALT_LENGTH + IV_LENGTH)
  const authTag = data.subarray(
    SALT_LENGTH + IV_LENGTH,
    SALT_LENGTH + IV_LENGTH + AUTH_TAG_LENGTH
  )
  const encrypted = data.subarray(SALT_LENGTH + IV_LENGTH + AUTH_TAG_LENGTH)

  const key = scryptSync(passphrase, salt, KEY_LENGTH, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  })
  const decipher = createDecipheriv(ALGORITHM, key, iv)
  decipher.setAuthTag(authTag)

  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8")
}

/**
 * Try to use OS keychain via keytar.
 */
async function tryKeytar(): Promise<typeof import("keytar") | null> {
  try {
    // Dynamic import to handle missing native module gracefully
    const keytar = await import("keytar")
    // Test that it works
    await keytar.findCredentials(KEYCHAIN_SERVICE)
    return keytar
  } catch {
    return null
  }
}

/**
 * Create file-based storage implementation.
 */
function createFileStorage(): AegisStorage {
  const passphrase = getEncryptionPassphrase()

  async function ensureDir(): Promise<void> {
    try {
      await access(AEGIS_DIR)
    } catch {
      await mkdir(AEGIS_DIR, { recursive: true, mode: 0o700 })
    }
  }

  return {
    async storePrivateKey(privateKey: string): Promise<void> {
      await ensureDir()
      const encrypted = encrypt(privateKey, passphrase)
      await writeFile(PRIVATE_KEY_FILE, encrypted)
      await chmod(PRIVATE_KEY_FILE, 0o600)
    },

    async getPrivateKey(): Promise<string | null> {
      try {
        const data = await readFile(PRIVATE_KEY_FILE)
        return decrypt(data, passphrase)
      } catch {
        return null
      }
    },

    async storePublicKey(publicKey: string): Promise<void> {
      await ensureDir()
      await writeFile(PUBLIC_KEY_FILE, publicKey, "utf8")
      await chmod(PUBLIC_KEY_FILE, 0o644)
    },

    async getPublicKey(): Promise<string | null> {
      try {
        return (await readFile(PUBLIC_KEY_FILE, "utf8")).trim()
      } catch {
        return null
      }
    },

    async storeNodeId(nodeId: string): Promise<void> {
      await ensureDir()
      await writeFile(NODE_ID_FILE, nodeId, "utf8")
      await chmod(NODE_ID_FILE, 0o644)
    },

    async getNodeId(): Promise<string | null> {
      try {
        return (await readFile(NODE_ID_FILE, "utf8")).trim()
      } catch {
        return null
      }
    },

    async hasIdentity(): Promise<boolean> {
      try {
        await access(PRIVATE_KEY_FILE)
        await access(PUBLIC_KEY_FILE)
        return true
      } catch {
        return false
      }
    },

    async clear(): Promise<void> {
      const { unlink } = await import("node:fs/promises")
      const files = [PRIVATE_KEY_FILE, PUBLIC_KEY_FILE, NODE_ID_FILE]
      await Promise.all(
        files.map(async (file) => {
          try {
            await unlink(file)
          } catch {
            // Ignore if file doesn't exist
          }
        })
      )
    },
  }
}

/**
 * Create keychain-based storage implementation.
 */
function createKeychainStorage(keytar: typeof import("keytar")): AegisStorage {
  // Fall back to file storage for public key and node_id
  const fileStorage = createFileStorage()

  return {
    async storePrivateKey(privateKey: string): Promise<void> {
      await keytar.setPassword(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT, privateKey)
    },

    async getPrivateKey(): Promise<string | null> {
      return keytar.getPassword(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT)
    },

    // Public key and node_id stored in files (not secret)
    storePublicKey: fileStorage.storePublicKey,
    getPublicKey: fileStorage.getPublicKey,
    storeNodeId: fileStorage.storeNodeId,
    getNodeId: fileStorage.getNodeId,

    async hasIdentity(): Promise<boolean> {
      const privateKey = await keytar.getPassword(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT)
      if (!privateKey) return false
      // Check for public key file (node_id is optional but expected)
      try {
        await access(PUBLIC_KEY_FILE)
        return true
      } catch {
        return false
      }
    },

    async clear(): Promise<void> {
      await keytar.deletePassword(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT)
      await fileStorage.clear()
    },
  }
}

/**
 * Storage singleton.
 */
let storageInstance: AegisStorage | null = null

/**
 * Get the storage implementation.
 * Tries keychain first, falls back to encrypted file.
 */
export async function getStorage(): Promise<AegisStorage> {
  if (storageInstance) return storageInstance

  const keytar = await tryKeytar()
  if (keytar) {
    storageInstance = createKeychainStorage(keytar)
  } else {
    storageInstance = createFileStorage()
  }

  return storageInstance
}

/**
 * Get the storage directory path.
 */
export function getStorageDir(): string {
  return AEGIS_DIR
}
