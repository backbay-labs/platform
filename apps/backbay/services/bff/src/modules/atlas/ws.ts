/**
 * Atlas WebSocket Handler
 *
 * Handles WebSocket connections for real-time market data streaming.
 * Manages connection lifecycle, message parsing, and heartbeat.
 *
 * Integrates with the Binance data provider to stream real-time market data.
 */

import { Elysia } from "elysia";
import { subscriptionManager } from "./subscriptionManager";
import { binanceProvider } from "./adapters/binanceProvider";
import type {
  ClientMessage,
  ServerMessage,
  ClientConnection,
  Channel,
} from "./types";

// ============================================================================
// Configuration
// ============================================================================

const HEARTBEAT_INTERVAL_MS = 30_000; // Send heartbeat every 30s
const PONG_TIMEOUT_MS = 60_000; // Close connection if no pong for 60s
const MAX_SYMBOLS_PER_REQUEST = 100; // Limit symbols per subscribe request

// ============================================================================
// Connection Registry
// ============================================================================

/** Active WebSocket connections indexed by client ID */
const connections = new Map<string, WebSocket>();

/** Connection metadata indexed by client ID */
const connectionMeta = new Map<string, ClientConnection>();

/** Generate a unique client ID */
function generateClientId(): string {
  return `atlas_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
}

// ============================================================================
// Message Helpers
// ============================================================================

/** Send a typed message to a specific client */
export function sendToClient(clientId: string, message: ServerMessage): boolean {
  const ws = connections.get(clientId);
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    return false;
  }

  try {
    ws.send(JSON.stringify(message));
    return true;
  } catch (error) {
    console.error(`[Atlas WS] Failed to send to ${clientId}:`, error);
    return false;
  }
}

/** Broadcast a message to all clients subscribed to a channel+symbol */
export function broadcastToSubscribers(
  channel: Channel,
  symbol: string,
  message: ServerMessage
): number {
  const clients = subscriptionManager.getClientsForSymbol(channel, symbol);
  let sent = 0;

  for (const clientId of clients) {
    if (sendToClient(clientId, message)) {
      sent++;
    }
  }

  return sent;
}

/** Broadcast a message to all connected clients */
export function broadcastToAll(message: ServerMessage): number {
  let sent = 0;
  for (const clientId of connections.keys()) {
    if (sendToClient(clientId, message)) {
      sent++;
    }
  }
  return sent;
}

// ============================================================================
// Message Validation
// ============================================================================

const VALID_CHANNELS: Channel[] = ["ticker", "depth", "trades", "ohlcv"];

function isValidChannel(channel: unknown): channel is Channel {
  return typeof channel === "string" && VALID_CHANNELS.includes(channel as Channel);
}

function isValidSymbolArray(symbols: unknown): symbols is string[] {
  return (
    Array.isArray(symbols) &&
    symbols.length > 0 &&
    symbols.length <= MAX_SYMBOLS_PER_REQUEST &&
    symbols.every((s) => typeof s === "string" && s.length > 0 && s.length <= 20)
  );
}

function parseClientMessage(data: string): ClientMessage | null {
  try {
    const parsed = JSON.parse(data);

    if (!parsed || typeof parsed !== "object" || !parsed.type) {
      return null;
    }

    switch (parsed.type) {
      case "ping":
        return { type: "ping" };

      case "subscribe":
        if (!isValidChannel(parsed.channel) || !isValidSymbolArray(parsed.symbols)) {
          return null;
        }
        return {
          type: "subscribe",
          channel: parsed.channel,
          symbols: parsed.symbols.map((s: string) => s.toUpperCase()),
        };

      case "unsubscribe":
        if (!isValidChannel(parsed.channel) || !isValidSymbolArray(parsed.symbols)) {
          return null;
        }
        return {
          type: "unsubscribe",
          channel: parsed.channel,
          symbols: parsed.symbols.map((s: string) => s.toUpperCase()),
        };

      default:
        return null;
    }
  } catch {
    return null;
  }
}

// ============================================================================
// Message Handlers
// ============================================================================

function handleSubscribe(
  clientId: string,
  channel: Channel,
  symbols: string[]
): void {
  const subscribed = subscriptionManager.subscribe(clientId, channel, symbols);

  if (subscribed.length > 0) {
    sendToClient(clientId, {
      type: "subscribed",
      channel,
      symbols: subscribed,
    });

    // Notify Binance provider of new subscriptions
    // This triggers upstream subscription sync
    binanceProvider.requestSubscription(channel, subscribed);

    console.log(
      `[Atlas WS] Client ${clientId} subscribed to ${channel}: ${subscribed.join(", ")}`
    );
  }
}

function handleUnsubscribe(
  clientId: string,
  channel: Channel,
  symbols: string[]
): void {
  const unsubscribed = subscriptionManager.unsubscribe(clientId, channel, symbols);

  if (unsubscribed.length > 0) {
    sendToClient(clientId, {
      type: "unsubscribed",
      channel,
      symbols: unsubscribed,
    });

    console.log(
      `[Atlas WS] Client ${clientId} unsubscribed from ${channel}: ${unsubscribed.join(", ")}`
    );
  }
}

function handlePing(clientId: string): void {
  const meta = connectionMeta.get(clientId);
  if (meta) {
    meta.lastPongAt = Date.now();
  }
  sendToClient(clientId, { type: "pong" });
}

// ============================================================================
// Connection Lifecycle
// ============================================================================

function onOpen(ws: WebSocket, clientId: string): void {
  connections.set(clientId, ws);
  connectionMeta.set(clientId, {
    id: clientId,
    connectedAt: Date.now(),
    lastPongAt: Date.now(),
    subscriptions: new Map(),
  });

  console.log(
    `[Atlas WS] Client connected: ${clientId} (total: ${connections.size})`
  );
}

function onMessage(clientId: string, data: string): void {
  const message = parseClientMessage(data);

  if (!message) {
    sendToClient(clientId, {
      type: "error",
      message: "Invalid message format",
      code: "INVALID_MESSAGE",
    });
    return;
  }

  switch (message.type) {
    case "ping":
      handlePing(clientId);
      break;
    case "subscribe":
      handleSubscribe(clientId, message.channel, message.symbols);
      break;
    case "unsubscribe":
      handleUnsubscribe(clientId, message.channel, message.symbols);
      break;
  }
}

function onClose(clientId: string): void {
  subscriptionManager.removeClient(clientId);
  connections.delete(clientId);
  connectionMeta.delete(clientId);

  console.log(
    `[Atlas WS] Client disconnected: ${clientId} (remaining: ${connections.size})`
  );
}

function onError(clientId: string, error: Error): void {
  console.error(`[Atlas WS] Error for client ${clientId}:`, error);
}

// ============================================================================
// Heartbeat System
// ============================================================================

let heartbeatInterval: ReturnType<typeof setInterval> | null = null;

function startHeartbeat(): void {
  if (heartbeatInterval) {
    return;
  }

  heartbeatInterval = setInterval(() => {
    const now = Date.now();
    const staleClientIds: string[] = [];

    // Send heartbeat to all clients and check for stale connections
    for (const [clientId, meta] of connectionMeta) {
      // Check if client has been unresponsive
      if (now - meta.lastPongAt > PONG_TIMEOUT_MS) {
        staleClientIds.push(clientId);
        continue;
      }

      // Send heartbeat
      sendToClient(clientId, {
        type: "heartbeat",
        timestamp: now,
      });
    }

    // Close stale connections
    for (const clientId of staleClientIds) {
      console.log(`[Atlas WS] Closing stale connection: ${clientId}`);
      const ws = connections.get(clientId);
      if (ws) {
        ws.close(1000, "Pong timeout");
      }
      onClose(clientId);
    }

    // Log stats periodically
    if (connections.size > 0) {
      const stats = subscriptionManager.getStats();
      console.log(
        `[Atlas WS] Heartbeat: ${stats.connectedClients} clients, ${stats.totalSubscriptions} subscriptions`
      );
    }
  }, HEARTBEAT_INTERVAL_MS);

  console.log("[Atlas WS] Heartbeat started");
}

function stopHeartbeat(): void {
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
    console.log("[Atlas WS] Heartbeat stopped");
  }
}

// ============================================================================
// Elysia WebSocket Route
// ============================================================================

export const atlasWsRoutes = new Elysia({ name: "atlas-ws" }).ws("/ws/atlas", {
  open(ws) {
    const clientId = generateClientId();
    // Store clientId in ws data for later retrieval
    (ws.data as { clientId?: string }).clientId = clientId;
    onOpen(ws.raw as unknown as WebSocket, clientId);

    // Start heartbeat and Binance provider on first connection
    if (connections.size === 1) {
      startHeartbeat();
      // Start Binance provider (will connect when subscriptions arrive)
      binanceProvider.start().catch((err) => {
        console.error("[Atlas WS] Failed to start Binance provider:", err);
      });
    }
  },

  message(ws, message) {
    const clientId = (ws.data as { clientId?: string }).clientId;
    if (!clientId) {
      return;
    }

    // Handle both string and object messages
    const data = typeof message === "string" ? message : JSON.stringify(message);
    onMessage(clientId, data);
  },

  close(ws) {
    const clientId = (ws.data as { clientId?: string }).clientId;
    if (clientId) {
      onClose(clientId);
    }

    // Stop heartbeat and Binance provider when no connections
    if (connections.size === 0) {
      stopHeartbeat();
      // Stop Binance provider to conserve resources
      binanceProvider.stop().catch((err) => {
        console.error("[Atlas WS] Failed to stop Binance provider:", err);
      });
    }
  },
});

// ============================================================================
// Public API for Data Providers
// ============================================================================

/**
 * Get the subscription manager for external data providers to query.
 */
export function getSubscriptionManager() {
  return subscriptionManager;
}

/**
 * Get connection statistics.
 */
export function getConnectionStats() {
  return {
    ...subscriptionManager.getStats(),
    heartbeatActive: heartbeatInterval !== null,
    binanceProvider: binanceProvider.getStatus(),
  };
}
