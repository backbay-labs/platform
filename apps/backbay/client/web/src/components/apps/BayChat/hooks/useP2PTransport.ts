/**
 * React hook for P2P transport in BayChat
 *
 * Mock implementation that simulates realistic P2P behavior including:
 * - Connection delays and occasional disconnects
 * - Peer discovery and presence tracking
 * - Message gossip (echoing)
 * - Exponential backoff reconnection
 *
 * Will be replaced with libp2p integration in production.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AnyMessage, ChatMessage } from './useMessages';

// =============================================================================
// Types
// =============================================================================

export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface Peer {
  id: string;
  publicKey: string;
  nickname?: string;
  connectedAt: number;
  speakeasies: string[];
}

export interface TransportConfig {
  /** Auto-connect on mount (default: false) */
  autoConnect?: boolean;
  /** Base delay for reconnection in ms (default: 1000) */
  reconnectBaseDelay?: number;
  /** Max reconnection delay in ms (default: 30000) */
  reconnectMaxDelay?: number;
  /** Enable mock disconnects for testing (default: true in mock) */
  simulateDisconnects?: boolean;
  /** Disconnect interval range in ms (default: [30000, 60000]) */
  disconnectIntervalRange?: [number, number];
}

export interface TransportMessage {
  speakeasyId: string;
  message: AnyMessage;
  fromPeer: string;
  receivedAt: number;
}

export type MessageCallback = (transportMessage: TransportMessage) => void;

export interface UseP2PTransportState {
  connectionState: ConnectionState;
  peers: Peer[];
  joinedSpeakeasies: string[];
  error: Error | null;
}

export interface UseP2PTransportActions {
  connect: () => Promise<void>;
  disconnect: () => void;
  joinSpeakeasy: (id: string) => void;
  leaveSpeakeasy: (id: string) => void;
  publish: (speakeasyId: string, message: AnyMessage) => void;
  onMessage: (callback: MessageCallback) => () => void;
}

export type UseP2PTransportReturn = UseP2PTransportState & UseP2PTransportActions;

// =============================================================================
// Mock Data
// =============================================================================

const MOCK_PEERS: Omit<Peer, 'connectedAt' | 'speakeasies'>[] = [
  {
    id: 'peer-alpha-7f3a',
    publicKey: 'a1b2c3d4e5f67890abcdef1234567890abcdef1234567890abcdef1234567890',
    nickname: 'Wanderer',
  },
  {
    id: 'peer-beta-9c2e',
    publicKey: 'b2c3d4e5f6789012bcdef01234567890bcdef01234567890bcdef01234567890',
    nickname: 'Sentinel-7',
  },
  {
    id: 'peer-gamma-1d5f',
    publicKey: 'c3d4e5f678901234cdef012345678901cdef012345678901cdef012345678901',
    // No nickname - anonymous peer
  },
];

const MOCK_ECHO_MESSAGES = [
  'Interesting perspective...',
  'I see what you mean.',
  'The network remembers.',
  '...',
  'Signal received.',
];

// =============================================================================
// Mock Transport Implementation
// =============================================================================

class MockP2PTransport {
  private connectionState: ConnectionState = 'disconnected';
  private peers: Map<string, Peer> = new Map();
  private joinedSpeakeasies: Set<string> = new Set();
  private messageCallbacks: Set<MessageCallback> = new Set();
  private reconnectAttempts = 0;
  private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private disconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private peerJoinTimeouts: ReturnType<typeof setTimeout>[] = [];
  private echoTimeouts: ReturnType<typeof setTimeout>[] = [];
  private destroyed = false;

  private onStateChange: (state: ConnectionState) => void;
  private onPeersChange: (peers: Peer[]) => void;
  private onError: (error: Error) => void;

  private config: Required<TransportConfig>;

  constructor(
    onStateChange: (state: ConnectionState) => void,
    onPeersChange: (peers: Peer[]) => void,
    onError: (error: Error) => void,
    config: TransportConfig = {}
  ) {
    this.onStateChange = onStateChange;
    this.onPeersChange = onPeersChange;
    this.onError = onError;
    this.config = {
      autoConnect: config.autoConnect ?? false,
      reconnectBaseDelay: config.reconnectBaseDelay ?? 1000,
      reconnectMaxDelay: config.reconnectMaxDelay ?? 30000,
      simulateDisconnects: config.simulateDisconnects ?? true,
      disconnectIntervalRange: config.disconnectIntervalRange ?? [30000, 60000],
    };
  }

  private setState(state: ConnectionState) {
    this.connectionState = state;
    // Clear echo timeouts when disconnected or error to prevent memory leaks
    if (state === 'disconnected' || state === 'error') {
      this.echoTimeouts.forEach(clearTimeout);
      this.echoTimeouts = [];
    }
    this.onStateChange(state);
  }

  private updatePeers() {
    this.onPeersChange(Array.from(this.peers.values()));
  }

  async connect(): Promise<void> {
    if (this.connectionState === 'connecting' || this.connectionState === 'connected') {
      return;
    }

    this.clearTimeouts();
    this.setState('connecting');

    // Simulate connection delay (1-2 seconds)
    const connectionDelay = 1000 + Math.random() * 1000;

    return new Promise((resolve, reject) => {
      setTimeout(() => {
        // Small chance of connection failure for realism
        if (Math.random() < 0.05) {
          this.setState('error');
          const error = new Error('Connection failed: peer discovery timeout');
          this.onError(error);
          this.scheduleReconnect();
          reject(error);
          return;
        }

        this.setState('connected');
        this.reconnectAttempts = 0;
        this.simulatePeerDiscovery();
        this.scheduleRandomDisconnect();
        resolve();
      }, connectionDelay);
    });
  }

  disconnect() {
    this.clearTimeouts();
    this.peers.clear();
    this.messageCallbacks.clear();
    this.updatePeers();
    this.setState('disconnected');
  }

  private clearTimeouts() {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.disconnectTimeout) {
      clearTimeout(this.disconnectTimeout);
      this.disconnectTimeout = null;
    }
    this.peerJoinTimeouts.forEach(clearTimeout);
    this.peerJoinTimeouts = [];
    this.echoTimeouts.forEach(clearTimeout);
    this.echoTimeouts = [];
  }

  private simulatePeerDiscovery() {
    // Stagger peer joins over 2-5 seconds
    MOCK_PEERS.forEach((peerData, index) => {
      const delay = 500 + index * 1000 + Math.random() * 1500;
      const timeout = setTimeout(() => {
        if (this.connectionState !== 'connected') return;

        const peer: Peer = {
          ...peerData,
          connectedAt: Date.now(),
          speakeasies: [], // Peers join speakeasies as we see them
        };
        this.peers.set(peer.id, peer);
        this.updatePeers();

        // Have peers "join" our speakeasies
        this.joinedSpeakeasies.forEach((speakeasyId) => {
          if (Math.random() > 0.3) {
            // 70% chance peer is in same speakeasy
            peer.speakeasies.push(speakeasyId);
          }
        });
      }, delay);
      this.peerJoinTimeouts.push(timeout);
    });
  }

  private scheduleRandomDisconnect() {
    if (!this.config.simulateDisconnects) return;

    const [min, max] = this.config.disconnectIntervalRange;
    const delay = min + Math.random() * (max - min);

    this.disconnectTimeout = setTimeout(() => {
      if (this.connectionState !== 'connected') return;

      // Simulate disconnect
      this.peers.clear();
      this.updatePeers();
      this.setState('disconnected');
      this.onError(new Error('Connection lost: network timeout'));
      this.scheduleReconnect();
    }, delay);
  }

  private scheduleReconnect() {
    if (this.reconnectTimeout || this.destroyed) return;

    const delay = Math.min(
      this.config.reconnectBaseDelay * Math.pow(2, this.reconnectAttempts),
      this.config.reconnectMaxDelay
    );

    this.reconnectAttempts++;

    this.reconnectTimeout = setTimeout(async () => {
      this.reconnectTimeout = null;
      if (this.destroyed) return;
      try {
        await this.connect();
      } catch {
        // Error already handled in connect()
      }
    }, delay);
  }

  joinSpeakeasy(id: string) {
    this.joinedSpeakeasies.add(id);

    // Update peers to show them in this speakeasy
    this.peers.forEach((peer) => {
      if (Math.random() > 0.3 && !peer.speakeasies.includes(id)) {
        peer.speakeasies.push(id);
      }
    });
    this.updatePeers();
  }

  leaveSpeakeasy(id: string) {
    this.joinedSpeakeasies.delete(id);
    // Clear pending echo timeouts for this speakeasy to prevent memory leaks
    this.echoTimeouts.forEach(clearTimeout);
    this.echoTimeouts = [];
  }

  getJoinedSpeakeasies(): string[] {
    return Array.from(this.joinedSpeakeasies);
  }

  publish(speakeasyId: string, message: AnyMessage): void {
    if (this.connectionState !== 'connected') {
      throw new Error('Cannot publish: not connected');
    }

    if (!this.joinedSpeakeasies.has(speakeasyId)) {
      throw new Error(`Cannot publish: not joined to speakeasy ${speakeasyId}`);
    }

    // Simulate gossip - echo message back from a random peer after delay
    const peersInSpeakeasy = Array.from(this.peers.values()).filter((p) =>
      p.speakeasies.includes(speakeasyId)
    );

    if (peersInSpeakeasy.length > 0 && Math.random() > 0.5) {
      const echoDelay = 1000 + Math.random() * 3000;
      const timeout = setTimeout(() => {
        if (this.connectionState !== 'connected') return;

        const randomPeer = peersInSpeakeasy[Math.floor(Math.random() * peersInSpeakeasy.length)];
        const echoContent = MOCK_ECHO_MESSAGES[Math.floor(Math.random() * MOCK_ECHO_MESSAGES.length)];

        // Create a mock echo message
        const echoMessage: ChatMessage = {
          id: `echo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          type: 'chat',
          sender: randomPeer.publicKey,
          timestamp: Date.now(),
          nonce: Math.random().toString(36).slice(2, 18),
          signature: 'mock-signature-' + Math.random().toString(36).slice(2, 10),
          content: echoContent,
        };

        const transportMessage: TransportMessage = {
          speakeasyId,
          message: echoMessage,
          fromPeer: randomPeer.id,
          receivedAt: Date.now(),
        };

        this.messageCallbacks.forEach((cb) => cb(transportMessage));
      }, echoDelay);
      this.echoTimeouts.push(timeout);
    }
  }

  onMessage(callback: MessageCallback): () => void {
    this.messageCallbacks.add(callback);
    return () => {
      this.messageCallbacks.delete(callback);
    };
  }

  destroy() {
    this.destroyed = true;
    this.clearTimeouts();
    this.messageCallbacks.clear();
    this.peers.clear();
    this.joinedSpeakeasies.clear();
  }
}

// =============================================================================
// Hook
// =============================================================================

export function useP2PTransport(config: TransportConfig = {}): UseP2PTransportReturn {
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const [peers, setPeers] = useState<Peer[]>([]);
  const [joinedSpeakeasies, setJoinedSpeakeasies] = useState<string[]>([]);
  const [error, setError] = useState<Error | null>(null);

  const transportRef = useRef<MockP2PTransport | null>(null);

  // Initialize transport
  useEffect(() => {
    const transport = new MockP2PTransport(
      setConnectionState,
      setPeers,
      setError,
      config
    );
    transportRef.current = transport;

    if (config.autoConnect) {
      transport.connect().catch(() => {
        // Error already handled via onError callback
      });
    }

    return () => {
      transport.destroy();
      transportRef.current = null;
    };
    // Only re-create transport if config changes meaningfully
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    config.autoConnect,
    config.reconnectBaseDelay,
    config.reconnectMaxDelay,
    config.simulateDisconnects,
  ]);

  const connect = useCallback(async (): Promise<void> => {
    const transport = transportRef.current;
    if (!transport) {
      throw new Error('Transport not initialized');
    }
    setError(null);
    await transport.connect();
  }, []);

  const disconnect = useCallback((): void => {
    const transport = transportRef.current;
    if (!transport) {
      throw new Error('Transport not initialized');
    }
    transport.disconnect();
    setError(null);
  }, []);

  const joinSpeakeasy = useCallback((id: string): void => {
    const transport = transportRef.current;
    if (!transport) {
      throw new Error('Transport not initialized');
    }
    transport.joinSpeakeasy(id);
    setJoinedSpeakeasies(transport.getJoinedSpeakeasies());
  }, []);

  const leaveSpeakeasy = useCallback((id: string): void => {
    const transport = transportRef.current;
    if (!transport) {
      throw new Error('Transport not initialized');
    }
    transport.leaveSpeakeasy(id);
    setJoinedSpeakeasies(transport.getJoinedSpeakeasies());
  }, []);

  const publish = useCallback((speakeasyId: string, message: AnyMessage): void => {
    const transport = transportRef.current;
    if (!transport) {
      throw new Error('Transport not initialized');
    }
    transport.publish(speakeasyId, message);
  }, []);

  const onMessage = useCallback((callback: MessageCallback): (() => void) => {
    const transport = transportRef.current;
    if (!transport) {
      throw new Error('Transport not initialized');
    }
    return transport.onMessage(callback);
  }, []);

  return {
    // State
    connectionState,
    peers,
    joinedSpeakeasies,
    error,
    // Actions
    connect,
    disconnect,
    joinSpeakeasy,
    leaveSpeakeasy,
    publish,
    onMessage,
  };
}
