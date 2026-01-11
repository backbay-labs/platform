/**
 * WalletAuthContext - Provides wallet authentication state and configures sync service
 *
 * This context:
 * 1. Initializes wallet auth from localStorage on mount
 * 2. Configures sync service to use wallet-based auth tokens
 * 3. Watches for wallet connection/disconnection events
 * 4. Provides wallet state to the component tree
 */

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";
import {
  initWalletAuth,
  getAuthToken,
  getWalletAuthState,
  subscribeToWalletAuth,
  setWalletAuth,
  clearWalletAuth,
  watchLocalStorage,
  type WalletAuthState,
} from "@/services/walletAuth";
import { configureSyncService } from "@/services/syncService";

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

interface WalletAuthContextValue {
  /** Whether wallet is connected */
  isConnected: boolean;
  /** Connected wallet address (null if not connected) */
  address: string | null;
  /** Session ID (null if not connected) */
  sessionId: string | null;
  /** Whether wallet auth is initializing */
  isInitializing: boolean;
  /** Update wallet auth after successful connection */
  onWalletConnected: (address: string, sessionId: string) => void;
  /** Clear wallet auth on disconnect */
  onWalletDisconnected: () => void;
}

const WalletAuthContext = createContext<WalletAuthContextValue | null>(null);

// ─────────────────────────────────────────────────────────────
// Provider
// ─────────────────────────────────────────────────────────────

interface WalletAuthProviderProps {
  children: React.ReactNode;
}

export function WalletAuthProvider({ children }: WalletAuthProviderProps) {
  const [authState, setAuthState] = useState<WalletAuthState>(getWalletAuthState);
  const [isInitializing, setIsInitializing] = useState(true);

  // Initialize wallet auth and configure sync service on mount
  useEffect(() => {
    // Configure sync service to use wallet auth
    configureSyncService({
      getAuthToken,
    });

    // Initialize wallet auth from localStorage
    initWalletAuth()
      .then((state) => {
        setAuthState(state);
        setIsInitializing(false);
      })
      .catch((err) => {
        console.error("Failed to initialize wallet auth:", err);
        setIsInitializing(false);
      });

    // Subscribe to auth state changes
    const unsubscribe = subscribeToWalletAuth((state) => {
      setAuthState(state);
    });

    // Watch for localStorage changes from other windows/tabs
    const unwatchStorage = watchLocalStorage();

    return () => {
      unsubscribe();
      unwatchStorage();
    };
  }, []);

  // Callbacks for wallet connection events
  const onWalletConnected = useCallback((address: string, sessionId: string) => {
    setWalletAuth(address, sessionId);
  }, []);

  const onWalletDisconnected = useCallback(() => {
    clearWalletAuth();
  }, []);

  // Context value
  const value = useMemo<WalletAuthContextValue>(
    () => ({
      isConnected: authState.isConnected,
      address: authState.address,
      sessionId: authState.sessionId,
      isInitializing,
      onWalletConnected,
      onWalletDisconnected,
    }),
    [authState, isInitializing, onWalletConnected, onWalletDisconnected]
  );

  return (
    <WalletAuthContext.Provider value={value}>
      {children}
    </WalletAuthContext.Provider>
  );
}

// ─────────────────────────────────────────────────────────────
// Hook
// ─────────────────────────────────────────────────────────────

/**
 * Hook to access wallet auth state and actions
 */
export function useWalletAuth(): WalletAuthContextValue {
  const context = useContext(WalletAuthContext);
  if (!context) {
    throw new Error("useWalletAuth must be used within a WalletAuthProvider");
  }
  return context;
}

/**
 * Optional hook that returns null if outside provider (for optional usage)
 */
export function useWalletAuthOptional(): WalletAuthContextValue | null {
  return useContext(WalletAuthContext);
}
