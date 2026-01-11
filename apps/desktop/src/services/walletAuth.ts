/**
 * Wallet Auth Service
 *
 * Bridges Cartridge Controller wallet sessions to sync service authentication.
 * Uses wallet address + session ID for BFF auth verification.
 */

import { getControllerSession, type ControllerSession } from "./membraneService";

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

export interface WalletAuthState {
  isConnected: boolean;
  address: string | null;
  sessionId: string | null;
  session: ControllerSession | null;
}

export type WalletAuthListener = (state: WalletAuthState) => void;

// ─────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────

const SESSION_ID_KEY = "fab_controller_session_id";
const ADDRESS_KEY = "fab_controller_address";

// ─────────────────────────────────────────────────────────────
// State
// ─────────────────────────────────────────────────────────────

let currentState: WalletAuthState = {
  isConnected: false,
  address: null,
  sessionId: null,
  session: null,
};

const listeners = new Set<WalletAuthListener>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener(currentState);
  }
}

// ─────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────

/**
 * Get current wallet auth state
 */
export function getWalletAuthState(): WalletAuthState {
  return { ...currentState };
}

/**
 * Subscribe to wallet auth state changes
 */
export function subscribeToWalletAuth(listener: WalletAuthListener): () => void {
  listeners.add(listener);
  // Immediately notify with current state
  listener(currentState);
  return () => listeners.delete(listener);
}

/**
 * Check if wallet is connected
 */
export function isWalletConnected(): boolean {
  return currentState.isConnected;
}

/**
 * Get auth token for sync service
 *
 * Returns a token string in format: `wallet:<address>:<sessionId>`
 * BFF will verify this by checking the session with membrane service.
 */
export async function getAuthToken(): Promise<string | null> {
  const { sessionId, address, isConnected } = currentState;

  if (!isConnected || !sessionId || !address) {
    return null;
  }

  // Verify session is still valid before returning token
  try {
    const session = await getControllerSession(sessionId);
    if (!session.valid) {
      // Session expired, clear state
      clearWalletAuth();
      return null;
    }

    // Update stored session
    currentState = { ...currentState, session };

    // Return token for BFF auth
    // Format: wallet:<address>:<sessionId>
    return `wallet:${address}:${sessionId}`;
  } catch {
    // Session validation failed
    return null;
  }
}

/**
 * Initialize wallet auth from localStorage
 * Call this at app startup
 */
export async function initWalletAuth(): Promise<WalletAuthState> {
  const sessionId = localStorage.getItem(SESSION_ID_KEY);
  const address = localStorage.getItem(ADDRESS_KEY);

  if (!sessionId || !address) {
    currentState = {
      isConnected: false,
      address: null,
      sessionId: null,
      session: null,
    };
    notifyListeners();
    return currentState;
  }

  // Validate the session
  try {
    const session = await getControllerSession(sessionId);

    if (session.valid) {
      currentState = {
        isConnected: true,
        address,
        sessionId,
        session,
      };
    } else {
      // Session expired, clear localStorage
      localStorage.removeItem(SESSION_ID_KEY);
      localStorage.removeItem(ADDRESS_KEY);
      currentState = {
        isConnected: false,
        address: null,
        sessionId: null,
        session: null,
      };
    }
  } catch {
    // Session validation failed
    currentState = {
      isConnected: false,
      address: null,
      sessionId: null,
      session: null,
    };
  }

  notifyListeners();
  return currentState;
}

/**
 * Update wallet auth state after successful connection
 * Called by WalletConnectButton after connection completes
 */
export function setWalletAuth(address: string, sessionId: string): void {
  currentState = {
    isConnected: true,
    address,
    sessionId,
    session: null, // Will be fetched on next getAuthToken call
  };
  notifyListeners();
}

/**
 * Clear wallet auth state
 * Called on disconnect or session expiry
 */
export function clearWalletAuth(): void {
  localStorage.removeItem(SESSION_ID_KEY);
  localStorage.removeItem(ADDRESS_KEY);
  currentState = {
    isConnected: false,
    address: null,
    sessionId: null,
    session: null,
  };
  notifyListeners();
}

/**
 * Watch for localStorage changes from other tabs/windows
 */
export function watchLocalStorage(): () => void {
  const handler = (event: StorageEvent) => {
    if (event.key === SESSION_ID_KEY || event.key === ADDRESS_KEY) {
      // Re-initialize from localStorage
      initWalletAuth();
    }
  };

  window.addEventListener("storage", handler);
  return () => window.removeEventListener("storage", handler);
}
