/**
 * Atlas Subscription Manager
 *
 * Manages WebSocket client subscriptions to market data channels.
 * Provides efficient lookups for broadcasting updates to interested clients.
 */

import type { Channel } from "./types";

/** Composite key for channel+symbol subscriptions */
type SubscriptionKey = `${Channel}:${string}`;

/**
 * Manages market data subscriptions for WebSocket clients.
 *
 * Maintains bidirectional mappings:
 * - clientId -> Set of subscriptionKeys (for cleanup on disconnect)
 * - subscriptionKey -> Set of clientIds (for efficient broadcast)
 */
export class SubscriptionManager {
  /** Map of clientId to their subscribed keys */
  private clientSubscriptions: Map<string, Set<SubscriptionKey>> = new Map();

  /** Map of subscription key to subscribed clientIds */
  private keyClients: Map<SubscriptionKey, Set<string>> = new Map();

  /** Statistics for monitoring */
  private stats = {
    totalSubscriptions: 0,
    peakClients: 0,
  };

  /**
   * Subscribe a client to symbols on a specific channel.
   */
  subscribe(clientId: string, channel: Channel, symbols: string[]): string[] {
    const subscribed: string[] = [];

    // Ensure client has a subscription set
    if (!this.clientSubscriptions.has(clientId)) {
      this.clientSubscriptions.set(clientId, new Set());
      // Update peak clients stat
      const clientCount = this.clientSubscriptions.size;
      if (clientCount > this.stats.peakClients) {
        this.stats.peakClients = clientCount;
      }
    }

    const clientSubs = this.clientSubscriptions.get(clientId)!;

    for (const symbol of symbols) {
      const key: SubscriptionKey = `${channel}:${symbol}`;

      // Skip if already subscribed
      if (clientSubs.has(key)) {
        continue;
      }

      // Add to client's subscriptions
      clientSubs.add(key);

      // Add to key's clients
      if (!this.keyClients.has(key)) {
        this.keyClients.set(key, new Set());
      }
      this.keyClients.get(key)!.add(clientId);

      subscribed.push(symbol);
      this.stats.totalSubscriptions++;
    }

    return subscribed;
  }

  /**
   * Unsubscribe a client from symbols on a specific channel.
   */
  unsubscribe(clientId: string, channel: Channel, symbols: string[]): string[] {
    const unsubscribed: string[] = [];
    const clientSubs = this.clientSubscriptions.get(clientId);

    if (!clientSubs) {
      return unsubscribed;
    }

    for (const symbol of symbols) {
      const key: SubscriptionKey = `${channel}:${symbol}`;

      // Skip if not subscribed
      if (!clientSubs.has(key)) {
        continue;
      }

      // Remove from client's subscriptions
      clientSubs.delete(key);

      // Remove from key's clients
      const keyClientSet = this.keyClients.get(key);
      if (keyClientSet) {
        keyClientSet.delete(clientId);
        // Clean up empty sets
        if (keyClientSet.size === 0) {
          this.keyClients.delete(key);
        }
      }

      unsubscribed.push(symbol);
      this.stats.totalSubscriptions--;
    }

    return unsubscribed;
  }

  /**
   * Get all client IDs subscribed to a specific channel+symbol.
   */
  getClientsForSymbol(channel: Channel, symbol: string): Set<string> {
    const key: SubscriptionKey = `${channel}:${symbol}`;
    return this.keyClients.get(key) || new Set();
  }

  /**
   * Get all subscriptions for a client.
   * Returns a map of channel -> symbols.
   */
  getClientSubscriptions(clientId: string): Map<Channel, string[]> {
    const result = new Map<Channel, string[]>();
    const clientSubs = this.clientSubscriptions.get(clientId);

    if (!clientSubs) {
      return result;
    }

    for (const key of clientSubs) {
      const [channel, symbol] = key.split(":") as [Channel, string];
      if (!result.has(channel)) {
        result.set(channel, []);
      }
      result.get(channel)!.push(symbol);
    }

    return result;
  }

  /**
   * Remove a client and all their subscriptions.
   * Called on disconnect to clean up.
   */
  removeClient(clientId: string): void {
    const clientSubs = this.clientSubscriptions.get(clientId);

    if (!clientSubs) {
      return;
    }

    // Remove client from all subscription keys
    for (const key of clientSubs) {
      const keyClientSet = this.keyClients.get(key);
      if (keyClientSet) {
        keyClientSet.delete(clientId);
        if (keyClientSet.size === 0) {
          this.keyClients.delete(key);
        }
      }
      this.stats.totalSubscriptions--;
    }

    // Remove client's subscription set
    this.clientSubscriptions.delete(clientId);
  }

  /**
   * Check if a client is subscribed to a specific channel+symbol.
   */
  isSubscribed(clientId: string, channel: Channel, symbol: string): boolean {
    const clientSubs = this.clientSubscriptions.get(clientId);
    if (!clientSubs) {
      return false;
    }
    const key: SubscriptionKey = `${channel}:${symbol}`;
    return clientSubs.has(key);
  }

  /**
   * Get all unique symbols subscribed across all clients for a channel.
   * Useful for knowing what upstream data to request.
   */
  getActiveSymbols(channel: Channel): string[] {
    const symbols = new Set<string>();

    for (const key of this.keyClients.keys()) {
      if (key.startsWith(`${channel}:`)) {
        const symbol = key.slice(channel.length + 1);
        symbols.add(symbol);
      }
    }

    return Array.from(symbols);
  }

  /**
   * Get all active channels and their symbols.
   */
  getAllActiveSubscriptions(): Map<Channel, string[]> {
    const result = new Map<Channel, string[]>();
    const channels: Channel[] = ["ticker", "depth", "trades", "ohlcv"];

    for (const channel of channels) {
      const symbols = this.getActiveSymbols(channel);
      if (symbols.length > 0) {
        result.set(channel, symbols);
      }
    }

    return result;
  }

  /**
   * Get statistics about subscriptions.
   */
  getStats(): {
    connectedClients: number;
    totalSubscriptions: number;
    uniqueKeys: number;
    peakClients: number;
  } {
    return {
      connectedClients: this.clientSubscriptions.size,
      totalSubscriptions: this.stats.totalSubscriptions,
      uniqueKeys: this.keyClients.size,
      peakClients: this.stats.peakClients,
    };
  }
}

/** Singleton instance for the application */
export const subscriptionManager = new SubscriptionManager();
