'use client';

/**
 * Atlas WebSocket Hook
 *
 * Manages WebSocket connection to the Atlas market data feed.
 * Features:
 * - Singleton connection management
 * - Auto-reconnect with exponential backoff
 * - Message routing to market store
 * - Subscription management
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  useMarketStore,
  type Channel,
  type MarketTick,
  type OrderBookUpdate,
  type Trade,
} from '@/state/marketStore';

// =============================================================================
// Types
// =============================================================================

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

export interface UseAtlasWebSocketOptions {
  /** WebSocket URL (defaults to env variable or localhost) */
  url?: string;
  /** Whether to auto-connect on mount (default: true) */
  autoConnect?: boolean;
  /** Enable debug logging (default: false) */
  debug?: boolean;
}

export interface UseAtlasWebSocketReturn {
  /** Current connection status */
  status: ConnectionStatus;
  /** Subscribe to market data channels for symbols */
  subscribe: (channel: Channel, symbols: string[]) => void;
  /** Unsubscribe from market data channels for symbols */
  unsubscribe: (channel: Channel, symbols: string[]) => void;
  /** Last error message if status is 'error' */
  lastError: string | null;
  /** Manually connect to WebSocket */
  connect: () => void;
  /** Manually disconnect from WebSocket */
  disconnect: () => void;
  /** Reconnect (disconnect then connect) */
  reconnect: () => void;
}

/** Server-side ticker data format (different from client store format) */
interface ServerTickerData {
  symbol: string;
  price: number;
  bid: number;
  ask: number;
  bidSize: number;
  askSize: number;
  volume: number;
  change: number;
  changePercent: number;
  high: number;
  low: number;
  open: number;
  previousClose: number;
  timestamp: number;
}

/** Server-side depth data format (tuples instead of objects) */
interface ServerDepthData {
  symbol: string;
  bids: Array<[number, number]>; // [price, quantity]
  asks: Array<[number, number]>; // [price, quantity]
  timestamp: number;
}

/** Server-side trade data format */
interface ServerTradeData {
  symbol: string;
  id: string;
  price: number;
  quantity: number;
  side: 'buy' | 'sell';
  timestamp: number;
}

/** WebSocket message types from server */
interface WsTickerMessage {
  type: 'ticker';
  data: ServerTickerData;
}

interface WsDepthMessage {
  type: 'depth';
  data: ServerDepthData;
}

interface WsTradeMessage {
  type: 'trade';
  data: ServerTradeData;
}

interface WsSubscribeAck {
  type: 'subscribed';
  channel: Channel;
  symbols: string[];
}

interface WsUnsubscribeAck {
  type: 'unsubscribed';
  channel: Channel;
  symbols: string[];
}

interface WsErrorMessage {
  type: 'error';
  message: string;
  code?: string;
}

interface WsHeartbeat {
  type: 'heartbeat';
  timestamp: number;
}

interface WsPong {
  type: 'pong';
}

type WsMessage =
  | WsTickerMessage
  | WsDepthMessage
  | WsTradeMessage
  | WsSubscribeAck
  | WsUnsubscribeAck
  | WsErrorMessage
  | WsHeartbeat
  | WsPong;

/** Subscribe/unsubscribe command to send to server */
interface WsSubscribeCommand {
  type: 'subscribe' | 'unsubscribe';
  channel: Channel;
  symbols: string[];
}

/** Ping command to send to server */
interface WsPingCommand {
  type: 'ping';
}

// =============================================================================
// Constants
// =============================================================================

const DEFAULT_WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:3001/ws/atlas';
const INITIAL_RECONNECT_DELAY = 1000;
const MAX_RECONNECT_DELAY = 30000;
const RECONNECT_BACKOFF_MULTIPLIER = 2;
const HEARTBEAT_INTERVAL = 30000;
const HEARTBEAT_TIMEOUT = 10000;

// =============================================================================
// Singleton WebSocket Manager
// =============================================================================

/** Pending subscriptions to send after connection */
interface PendingSubscription {
  channel: Channel;
  symbols: string[];
  action: 'subscribe' | 'unsubscribe';
}

class AtlasWebSocketManager {
  private ws: WebSocket | null = null;
  private status: ConnectionStatus = 'disconnected';
  private listeners: Set<(status: ConnectionStatus, error: string | null) => void> = new Set();
  private reconnectTimeout: number | null = null;
  private reconnectDelay = INITIAL_RECONNECT_DELAY;
  private heartbeatInterval: number | null = null;
  private heartbeatTimeout: number | null = null;
  private pendingSubscriptions: PendingSubscription[] = [];
  private url: string = DEFAULT_WS_URL;
  private debug = false;
  private isManuallyClosed = false;

  setUrl(url: string) {
    this.url = url;
  }

  setDebug(debug: boolean) {
    this.debug = debug;
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }

  addListener(listener: (status: ConnectionStatus, error: string | null) => void) {
    this.listeners.add(listener);
    // Immediately notify of current status
    listener(this.status, null);
  }

  removeListener(listener: (status: ConnectionStatus, error: string | null) => void) {
    this.listeners.delete(listener);
  }

  private notifyListeners(status: ConnectionStatus, error: string | null) {
    this.status = status;
    for (const listener of this.listeners) {
      listener(status, error);
    }
  }

  private log(...args: unknown[]) {
    if (this.debug) {
      console.log('[AtlasWebSocket]', ...args);
    }
  }

  connect() {
    if (this.ws?.readyState === WebSocket.OPEN || this.ws?.readyState === WebSocket.CONNECTING) {
      this.log('Already connected or connecting');
      return;
    }

    this.isManuallyClosed = false;
    this.clearReconnectTimeout();
    this.notifyListeners('connecting', null);
    this.log('Connecting to', this.url);

    try {
      this.ws = new WebSocket(this.url);

      this.ws.onopen = () => {
        this.log('Connected');
        this.reconnectDelay = INITIAL_RECONNECT_DELAY;
        this.notifyListeners('connected', null);
        this.startHeartbeat();
        this.flushPendingSubscriptions();
      };

      this.ws.onmessage = (event) => {
        this.resetHeartbeatTimeout();
        try {
          const message = JSON.parse(event.data) as WsMessage;
          this.handleMessage(message);
        } catch (err) {
          this.log('Failed to parse message:', err);
        }
      };

      this.ws.onerror = (event) => {
        this.log('WebSocket error:', event);
        this.notifyListeners('error', 'WebSocket connection error');
      };

      this.ws.onclose = (event) => {
        this.log('Connection closed:', event.code, event.reason);
        this.stopHeartbeat();
        this.ws = null;

        if (!this.isManuallyClosed) {
          this.notifyListeners('disconnected', null);
          this.scheduleReconnect();
        } else {
          this.notifyListeners('disconnected', null);
        }
      };
    } catch (err) {
      this.log('Failed to create WebSocket:', err);
      this.notifyListeners('error', err instanceof Error ? err.message : 'Failed to connect');
      this.scheduleReconnect();
    }
  }

  disconnect() {
    this.isManuallyClosed = true;
    this.clearReconnectTimeout();
    this.stopHeartbeat();

    if (this.ws) {
      this.ws.close(1000, 'Client disconnected');
      this.ws = null;
    }

    this.notifyListeners('disconnected', null);
  }

  reconnect() {
    this.disconnect();
    this.isManuallyClosed = false;
    this.reconnectDelay = INITIAL_RECONNECT_DELAY;
    this.connect();
  }

  subscribe(channel: Channel, symbols: string[]) {
    if (symbols.length === 0) return;

    const command: WsSubscribeCommand = {
      type: 'subscribe',
      channel,
      symbols,
    };

    if (this.ws?.readyState === WebSocket.OPEN) {
      this.log('Subscribing:', channel, symbols);
      this.ws.send(JSON.stringify(command));
    } else {
      // Queue for when connected
      this.pendingSubscriptions.push({ channel, symbols, action: 'subscribe' });
    }
  }

  unsubscribe(channel: Channel, symbols: string[]) {
    if (symbols.length === 0) return;

    const command: WsSubscribeCommand = {
      type: 'unsubscribe',
      channel,
      symbols,
    };

    if (this.ws?.readyState === WebSocket.OPEN) {
      this.log('Unsubscribing:', channel, symbols);
      this.ws.send(JSON.stringify(command));
    } else {
      // Queue for when connected
      this.pendingSubscriptions.push({ channel, symbols, action: 'unsubscribe' });
    }
  }

  private handleMessage(message: WsMessage) {
    const store = useMarketStore.getState();

    switch (message.type) {
      case 'ticker': {
        // Convert server ticker format to client store format
        const serverData = message.data;
        const clientTick: MarketTick = {
          symbol: serverData.symbol,
          bid: serverData.bid,
          bidQty: serverData.bidSize,
          ask: serverData.ask,
          askQty: serverData.askSize,
          last: serverData.price,
          lastQty: 0, // Not provided by server
          volume24h: serverData.volume,
          high24h: serverData.high,
          low24h: serverData.low,
          change24h: serverData.change,
          changePercent24h: serverData.changePercent,
          timestamp: serverData.timestamp,
        };
        store.updateTicker(clientTick);
        break;
      }

      case 'depth': {
        // Convert server depth format (tuples) to client store format (objects)
        const serverDepth = message.data;
        const clientDepth: OrderBookUpdate = {
          symbol: serverDepth.symbol,
          bids: serverDepth.bids.map(([price, quantity]) => ({ price, quantity })),
          asks: serverDepth.asks.map(([price, quantity]) => ({ price, quantity })),
          lastUpdateId: serverDepth.timestamp, // Use timestamp as lastUpdateId
          timestamp: serverDepth.timestamp,
        };
        store.updateOrderBook(clientDepth);
        break;
      }

      case 'trade': {
        // Convert server trade format to client store format
        const serverTrade = message.data;
        const clientTrade: Trade = {
          symbol: serverTrade.symbol,
          id: serverTrade.id,
          price: serverTrade.price,
          quantity: serverTrade.quantity,
          buyerMaker: serverTrade.side === 'sell', // seller initiated = buyer is maker
          timestamp: serverTrade.timestamp,
        };
        store.addTrade(clientTrade);
        break;
      }

      case 'subscribed':
        this.log('Subscribed to', message.channel, message.symbols);
        break;

      case 'unsubscribed':
        this.log('Unsubscribed from', message.channel, message.symbols);
        break;

      case 'error':
        this.log('Server error:', message.message, message.code);
        break;

      case 'heartbeat':
        this.log('Heartbeat received:', message.timestamp);
        break;

      case 'pong':
        this.log('Pong received');
        break;
    }
  }

  private flushPendingSubscriptions() {
    const pending = this.pendingSubscriptions;
    this.pendingSubscriptions = [];

    for (const sub of pending) {
      if (sub.action === 'subscribe') {
        this.subscribe(sub.channel, sub.symbols);
      } else {
        this.unsubscribe(sub.channel, sub.symbols);
      }
    }
  }

  private scheduleReconnect() {
    if (this.isManuallyClosed) return;

    this.clearReconnectTimeout();

    this.log(`Scheduling reconnect in ${this.reconnectDelay}ms`);
    this.reconnectTimeout = window.setTimeout(() => {
      this.connect();
    }, this.reconnectDelay);

    // Exponential backoff
    this.reconnectDelay = Math.min(
      this.reconnectDelay * RECONNECT_BACKOFF_MULTIPLIER,
      MAX_RECONNECT_DELAY
    );
  }

  private clearReconnectTimeout() {
    if (this.reconnectTimeout !== null) {
      window.clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
  }

  private startHeartbeat() {
    this.stopHeartbeat();

    this.heartbeatInterval = window.setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        const pingCommand: WsPingCommand = { type: 'ping' };
        this.ws.send(JSON.stringify(pingCommand));
        this.startHeartbeatTimeout();
      }
    }, HEARTBEAT_INTERVAL);
  }

  private stopHeartbeat() {
    if (this.heartbeatInterval !== null) {
      window.clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    if (this.heartbeatTimeout !== null) {
      window.clearTimeout(this.heartbeatTimeout);
      this.heartbeatTimeout = null;
    }
  }

  private startHeartbeatTimeout() {
    if (this.heartbeatTimeout !== null) {
      window.clearTimeout(this.heartbeatTimeout);
    }

    this.heartbeatTimeout = window.setTimeout(() => {
      this.log('Heartbeat timeout, reconnecting...');
      this.ws?.close();
    }, HEARTBEAT_TIMEOUT);
  }

  private resetHeartbeatTimeout() {
    if (this.heartbeatTimeout !== null) {
      window.clearTimeout(this.heartbeatTimeout);
      this.heartbeatTimeout = null;
    }
  }
}

// Singleton instance
const wsManager = new AtlasWebSocketManager();

// =============================================================================
// Hook Implementation
// =============================================================================

export function useAtlasWebSocket(options: UseAtlasWebSocketOptions = {}): UseAtlasWebSocketReturn {
  const {
    url = DEFAULT_WS_URL,
    autoConnect = true,
    debug = false,
  } = options;

  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [lastError, setLastError] = useState<string | null>(null);
  const isMountedRef = useRef(true);

  // Configure manager
  useEffect(() => {
    wsManager.setUrl(url);
    wsManager.setDebug(debug);
  }, [url, debug]);

  // Listen to status changes
  useEffect(() => {
    isMountedRef.current = true;

    const listener = (newStatus: ConnectionStatus, error: string | null) => {
      if (isMountedRef.current) {
        setStatus(newStatus);
        setLastError(error);
      }
    };

    wsManager.addListener(listener);

    return () => {
      isMountedRef.current = false;
      wsManager.removeListener(listener);
    };
  }, []);

  // Auto-connect on mount
  useEffect(() => {
    if (autoConnect) {
      wsManager.connect();
    }

    // Don't disconnect on unmount - let the manager persist
    // This allows the connection to stay open when switching between components
  }, [autoConnect]);

  const connect = useCallback(() => {
    wsManager.connect();
  }, []);

  const disconnect = useCallback(() => {
    wsManager.disconnect();
  }, []);

  const reconnect = useCallback(() => {
    wsManager.reconnect();
  }, []);

  const subscribe = useCallback((channel: Channel, symbols: string[]) => {
    wsManager.subscribe(channel, symbols);
  }, []);

  const unsubscribe = useCallback((channel: Channel, symbols: string[]) => {
    wsManager.unsubscribe(channel, symbols);
  }, []);

  return {
    status,
    subscribe,
    unsubscribe,
    lastError,
    connect,
    disconnect,
    reconnect,
  };
}

// =============================================================================
// Utility Exports
// =============================================================================

/** Get the singleton WebSocket manager (for advanced use cases) */
export function getAtlasWebSocketManager(): AtlasWebSocketManager {
  return wsManager;
}
