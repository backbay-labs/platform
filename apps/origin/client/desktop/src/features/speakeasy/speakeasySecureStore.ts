import type { SpeakeasyDeviceSecretProvider, SpeakeasyStorage, Verifier } from "@backbay/bb-ui/speakeasy";
import { createDefaultDeviceSecretProvider, createDefaultSpeakeasyStorage } from "@backbay/bb-ui/speakeasy";

function isTauriAvailable(): boolean {
  return typeof window !== "undefined" && "__TAURI__" in window;
}

async function invokeTauri<T>(command: string, args: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(command, args);
}

async function getKeychainItem(service: string, key: string): Promise<string | null> {
  try {
    return await invokeTauri<string | null>("get_keychain_item", { service, key });
  } catch {
    return null;
  }
}

async function setKeychainItem(service: string, key: string, value: string): Promise<void> {
  await invokeTauri("set_keychain_item", { service, key, value });
}

async function deleteKeychainItem(service: string, key: string): Promise<void> {
  await invokeTauri("delete_keychain_item", { service, key });
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex: string): Uint8Array {
  const normalized = hex.trim();
  if (normalized.length % 2 !== 0) {
    throw new Error("Invalid hex length");
  }
  const out = new Uint8Array(normalized.length / 2);
  for (let i = 0; i < normalized.length; i += 2) {
    out[i / 2] = Number.parseInt(normalized.slice(i, i + 2), 16);
  }
  return out;
}

export interface OriginSpeakeasyKeychainOptions {
  serviceName?: string;
  verifierKey?: string;
  deviceSecretKey?: string;
  fallbackStorage?: SpeakeasyStorage;
  fallbackDeviceSecretProvider?: SpeakeasyDeviceSecretProvider;
}

export function createOriginSpeakeasyKeychainBackends(options?: OriginSpeakeasyKeychainOptions): {
  storage: SpeakeasyStorage;
  deviceSecretProvider: SpeakeasyDeviceSecretProvider;
} {
  const serviceName = options?.serviceName ?? "com.cyntra.desktop";
  const verifierKey = options?.verifierKey ?? "speakeasy:verifier:v1";
  const deviceSecretKey = options?.deviceSecretKey ?? "speakeasy:device-secret:v1";

  const fallbackStorage = options?.fallbackStorage ?? createDefaultSpeakeasyStorage();
  const fallbackDeviceSecretProvider =
    options?.fallbackDeviceSecretProvider ?? createDefaultDeviceSecretProvider();

  if (!isTauriAvailable()) {
    return {
      storage: fallbackStorage,
      deviceSecretProvider: fallbackDeviceSecretProvider,
    };
  }

  const storage: SpeakeasyStorage = {
    async getVerifier() {
      const raw = await getKeychainItem(serviceName, verifierKey);
      if (!raw) {
        return fallbackStorage.getVerifier();
      }
      try {
        return JSON.parse(raw) as Verifier;
      } catch {
        return fallbackStorage.getVerifier();
      }
    },
    async setVerifier(verifier) {
      try {
        await setKeychainItem(serviceName, verifierKey, JSON.stringify(verifier));
      } catch {
        await fallbackStorage.setVerifier(verifier);
      }
    },
    async clearVerifier() {
      try {
        await deleteKeychainItem(serviceName, verifierKey);
      } catch {
        await fallbackStorage.clearVerifier();
      }
    },
  };

  const deviceSecretProvider: SpeakeasyDeviceSecretProvider = {
    async getOrCreateDeviceSecret() {
      const raw = await getKeychainItem(serviceName, deviceSecretKey);
      if (raw) {
        try {
          return hexToBytes(raw);
        } catch {
          // fall through
        }
      }

      if (typeof globalThis.crypto === "undefined" || typeof globalThis.crypto.getRandomValues !== "function") {
        return fallbackDeviceSecretProvider.getOrCreateDeviceSecret();
      }

      const secret = new Uint8Array(32);
      globalThis.crypto.getRandomValues(secret);

      try {
        await setKeychainItem(serviceName, deviceSecretKey, bytesToHex(secret));
        return secret;
      } catch {
        return fallbackDeviceSecretProvider.getOrCreateDeviceSecret();
      }
    },
    async clearDeviceSecret() {
      try {
        await deleteKeychainItem(serviceName, deviceSecretKey);
      } catch {
        await fallbackDeviceSecretProvider.clearDeviceSecret();
      }
    },
  };

  return { storage, deviceSecretProvider };
}

