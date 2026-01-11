/**
 * useThemePreview - WebSocket hook for real-time theme preview
 *
 * Connects to the Cyntra theme preview server and syncs theme changes
 * to Godot renderer in real-time.
 *
 * Usage:
 *   const { connected, selectTheme, patchTheme } = useThemePreview();
 *
 *   // Select a theme
 *   selectTheme("cyntra_sigil");
 *
 *   // Apply partial update
 *   patchTheme({ palette: { dominant: { hex: "#FF0000" } } });
 */

import { useEffect, useRef, useCallback, useState, useMemo } from "react";

export interface ThemePalette {
  dominant: { hex: string; name: string };
  secondary: { hex: string; name: string };
  accent: { hex: string; name: string };
  danger: { hex: string; name: string };
  neutral: { hex: string; name: string };
  temperature: "warm" | "neutral" | "cool";
}

export interface ThemeShapeLanguage {
  geometry_softness: number;
  ornamentation_level: number;
  symmetry_preference: number;
}

export interface ThemeData {
  theme_id: string;
  name: string;
  tagline?: string;
  palette: ThemePalette;
  shape_language: ThemeShapeLanguage;
}

export interface ThemeListItem {
  id: string;
  name: string;
}

interface ThemePreviewState {
  connected: boolean;
  connecting: boolean;
  currentThemeId: string | null;
  currentTheme: ThemeData | null;
  availableThemes: ThemeListItem[];
  error: string | null;
}

interface UseThemePreviewOptions {
  serverUrl?: string;
  autoConnect?: boolean;
  autoReconnect?: boolean;
  reconnectInterval?: number;
  onThemeUpdate?: (theme: ThemeData) => void;
  onConnect?: () => void;
  onDisconnect?: () => void;
  onError?: (error: string) => void;
}

export function useThemePreview(options: UseThemePreviewOptions = {}) {
  const {
    serverUrl = "ws://localhost:9876/theme",
    autoConnect = true,
    autoReconnect = true,
    reconnectInterval = 3000,
    onThemeUpdate,
    onConnect,
    onDisconnect,
    onError,
  } = options;

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const reconnectAttemptsRef = useRef(0);

  const [state, setState] = useState<ThemePreviewState>({
    connected: false,
    connecting: false,
    currentThemeId: null,
    currentTheme: null,
    availableThemes: [],
    error: null,
  });

  // Connect to server
  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    setState((s) => ({ ...s, connecting: true, error: null }));

    try {
      const ws = new WebSocket(serverUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        reconnectAttemptsRef.current = 0;
        setState((s) => ({
          ...s,
          connected: true,
          connecting: false,
          error: null,
        }));
        onConnect?.();
      };

      ws.onclose = () => {
        setState((s) => ({
          ...s,
          connected: false,
          connecting: false,
        }));
        onDisconnect?.();

        // Auto-reconnect
        if (autoReconnect) {
          reconnectAttemptsRef.current += 1;
          const delay = Math.min(
            reconnectInterval * Math.pow(1.5, reconnectAttemptsRef.current - 1),
            30000
          );
          reconnectTimeoutRef.current = window.setTimeout(connect, delay);
        }
      };

      ws.onerror = () => {
        const errorMsg = "WebSocket connection error";
        setState((s) => ({ ...s, error: errorMsg }));
        onError?.(errorMsg);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          handleMessage(data);
        } catch {
          console.error("Failed to parse WebSocket message");
        }
      };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : "Connection failed";
      setState((s) => ({
        ...s,
        connecting: false,
        error: errorMsg,
      }));
      onError?.(errorMsg);
    }
  }, [serverUrl, autoReconnect, reconnectInterval, onConnect, onDisconnect, onError]);

  // Handle incoming messages
  const handleMessage = useCallback(
    (data: { type: string; [key: string]: unknown }) => {
      switch (data.type) {
        case "theme_update": {
          const theme = data.theme as ThemeData;
          setState((s) => ({
            ...s,
            currentThemeId: theme.theme_id,
            currentTheme: theme,
          }));
          onThemeUpdate?.(theme);
          break;
        }

        case "theme_list": {
          const themes = data.themes as ThemeListItem[];
          setState((s) => ({ ...s, availableThemes: themes }));
          break;
        }

        case "error": {
          const errorMsg = data.message as string;
          setState((s) => ({ ...s, error: errorMsg }));
          onError?.(errorMsg);
          break;
        }
      }
    },
    [onThemeUpdate, onError]
  );

  // Disconnect from server
  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    wsRef.current?.close();
    wsRef.current = null;
    setState((s) => ({ ...s, connected: false, connecting: false }));
  }, []);

  // Send message helper
  const sendMessage = useCallback((message: object) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
      return true;
    }
    return false;
  }, []);

  // Select a theme
  const selectTheme = useCallback(
    (themeId: string) => {
      const sent = sendMessage({ type: "select_theme", id: themeId });
      if (sent) {
        setState((s) => ({ ...s, currentThemeId: themeId }));
      }
      return sent;
    },
    [sendMessage]
  );

  // Request a specific theme
  const getTheme = useCallback(
    (themeId: string) => {
      return sendMessage({ type: "get_theme", id: themeId });
    },
    [sendMessage]
  );

  // Apply theme patch
  const patchTheme = useCallback(
    (patch: Partial<ThemeData>) => {
      return sendMessage({ type: "patch_theme", patch });
    },
    [sendMessage]
  );

  // Request theme list
  const refreshThemeList = useCallback(() => {
    return sendMessage({ type: "list_themes" });
  }, [sendMessage]);

  // Auto-connect on mount
  useEffect(() => {
    if (autoConnect) {
      connect();
    }
    return disconnect;
  }, [autoConnect, connect, disconnect]);

  // Memoized return value
  return useMemo(
    () => ({
      // State
      ...state,

      // Actions
      connect,
      disconnect,
      selectTheme,
      getTheme,
      patchTheme,
      refreshThemeList,

      // Helpers
      isConnected: state.connected,
      isConnecting: state.connecting,
    }),
    [
      state,
      connect,
      disconnect,
      selectTheme,
      getTheme,
      patchTheme,
      refreshThemeList,
    ]
  );
}

export default useThemePreview;
