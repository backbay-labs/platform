/**
 * Ledger Relic - Mock Provider
 *
 * Provides simulated metrics data with periodic updates.
 * Persists state to localStorage for development.
 */

import type {
  LedgerProvider,
  LedgerMetrics,
  LedgerState,
  ConnectionStatus,
  StallConfig,
  MetricsListener,
  StateListener,
  ConnectionListener,
} from './types';
import { STORAGE_KEYS } from './types';

// =============================================================================
// Default Values
// =============================================================================

function createDefaultMetrics(): LedgerMetrics {
  return {
    production: {
      sessionPRD: 0,
      user24hPRD: 18_200,
      net24hPRD: 12_400_000,
    },
    commerce: {
      liveListings: 4,
      openOrders: 3,
      revenue24h: 0.42,
      revenueCurrency: 'SOL',
    },
    trust: {
      tier: 'SILVER',
      flagCount: 0,
      score: 72,
    },
    lastUpdated: Date.now(),
  };
}

// =============================================================================
// Mock Provider Implementation
// =============================================================================

export class MockLedgerProvider implements LedgerProvider {
  private metrics: LedgerMetrics;
  private state: LedgerState;
  private connectionStatus: ConnectionStatus;
  private stallConfig: StallConfig | null;

  private metricsListeners: Set<MetricsListener> = new Set();
  private stateListeners: Set<StateListener> = new Set();
  private connectionListeners: Set<ConnectionListener> = new Set();

  private updateInterval: ReturnType<typeof setInterval> | null = null;
  private updateIntervalMs: number;

  constructor(options: { updateIntervalMs?: number } = {}) {
    this.updateIntervalMs = options.updateIntervalMs ?? 5000;
    this.metrics = createDefaultMetrics();
    this.connectionStatus = 'connected';

    // Load persisted state from localStorage
    this.state = this.loadState();
    this.stallConfig = this.loadStallConfig();
  }

  // ===========================================================================
  // Persistence
  // ===========================================================================

  private loadState(): LedgerState {
    if (typeof window === 'undefined') return 'dormant';
    const stored = localStorage.getItem(STORAGE_KEYS.LEDGER_STATUS);
    if (stored === 'active' || stored === 'dormant' || stored === 'restricted') {
      return stored;
    }
    return 'dormant';
  }

  private saveState(): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.LEDGER_STATUS, this.state);
  }

  private loadStallConfig(): StallConfig | null {
    if (typeof window === 'undefined') return null;
    const stored = localStorage.getItem(STORAGE_KEYS.STALL_CONFIG);
    if (stored) {
      try {
        return JSON.parse(stored) as StallConfig;
      } catch {
        return null;
      }
    }
    return null;
  }

  private saveStallConfigToStorage(): void {
    if (typeof window === 'undefined') return;
    if (this.stallConfig) {
      localStorage.setItem(STORAGE_KEYS.STALL_CONFIG, JSON.stringify(this.stallConfig));
    } else {
      localStorage.removeItem(STORAGE_KEYS.STALL_CONFIG);
    }
  }

  // ===========================================================================
  // Getters
  // ===========================================================================

  getMetrics(): LedgerMetrics {
    return { ...this.metrics };
  }

  getState(): LedgerState {
    return this.state;
  }

  getConnectionStatus(): ConnectionStatus {
    return this.connectionStatus;
  }

  getStallConfig(): StallConfig | null {
    return this.stallConfig ? { ...this.stallConfig } : null;
  }

  // ===========================================================================
  // Subscriptions
  // ===========================================================================

  subscribeMetrics(listener: MetricsListener): () => void {
    this.metricsListeners.add(listener);
    return () => {
      this.metricsListeners.delete(listener);
    };
  }

  subscribeState(listener: StateListener): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  subscribeConnection(listener: ConnectionListener): () => void {
    this.connectionListeners.add(listener);
    return () => {
      this.connectionListeners.delete(listener);
    };
  }

  // ===========================================================================
  // State Management
  // ===========================================================================

  setState(state: LedgerState): void {
    if (this.state !== state) {
      this.state = state;
      this.saveState();
      this.notifyStateListeners();
    }
  }

  setConnectionStatus(status: ConnectionStatus): void {
    if (this.connectionStatus !== status) {
      this.connectionStatus = status;
      this.notifyConnectionListeners();
    }
  }

  saveStallConfig(config: StallConfig): void {
    this.stallConfig = { ...config };
    this.saveStallConfigToStorage();
  }

  // ===========================================================================
  // Notifications
  // ===========================================================================

  private notifyMetricsListeners(): void {
    const metrics = this.getMetrics();
    this.metricsListeners.forEach((listener) => listener(metrics));
  }

  private notifyStateListeners(): void {
    this.stateListeners.forEach((listener) => listener(this.state));
  }

  private notifyConnectionListeners(): void {
    this.connectionListeners.forEach((listener) => listener(this.connectionStatus));
  }

  // ===========================================================================
  // Simulation
  // ===========================================================================

  private simulateUpdate(): void {
    // Increment session PRD with some variance
    const prdIncrement = Math.floor(Math.random() * 50) + 10;
    this.metrics.production.sessionPRD += prdIncrement;

    // Slightly vary 24h metrics (slow drift)
    const userDrift = (Math.random() - 0.5) * 100;
    this.metrics.production.user24hPRD = Math.max(
      0,
      this.metrics.production.user24hPRD + userDrift
    );

    const netDrift = (Math.random() - 0.5) * 10000;
    this.metrics.production.net24hPRD = Math.max(
      0,
      this.metrics.production.net24hPRD + netDrift
    );

    // Update timestamp
    this.metrics.lastUpdated = Date.now();

    this.notifyMetricsListeners();
  }

  // ===========================================================================
  // Lifecycle
  // ===========================================================================

  start(): void {
    if (this.updateInterval) return;

    // Initial notification
    this.notifyMetricsListeners();
    this.notifyStateListeners();
    this.notifyConnectionListeners();

    // Start periodic updates
    this.updateInterval = setInterval(() => {
      if (this.state === 'active' && this.connectionStatus === 'connected') {
        this.simulateUpdate();
      }
    }, this.updateIntervalMs);
  }

  stop(): void {
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
    }
  }

  // ===========================================================================
  // Debug/Testing Helpers
  // ===========================================================================

  /** Force a specific metrics state (for testing) */
  setMetrics(metrics: Partial<LedgerMetrics>): void {
    this.metrics = {
      ...this.metrics,
      ...metrics,
      production: { ...this.metrics.production, ...metrics.production },
      commerce: { ...this.metrics.commerce, ...metrics.commerce },
      trust: { ...this.metrics.trust, ...metrics.trust },
      lastUpdated: Date.now(),
    };
    this.notifyMetricsListeners();
  }

  /** Reset to dormant state (for testing) */
  reset(): void {
    this.metrics = createDefaultMetrics();
    this.state = 'dormant';
    this.stallConfig = null;
    this.connectionStatus = 'connected';

    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEYS.LEDGER_STATUS);
      localStorage.removeItem(STORAGE_KEYS.STALL_CONFIG);
    }

    this.notifyMetricsListeners();
    this.notifyStateListeners();
    this.notifyConnectionListeners();
  }
}

// =============================================================================
// Singleton Instance
// =============================================================================

let instance: MockLedgerProvider | null = null;

/**
 * Get the singleton mock provider instance.
 */
export function getMockLedgerProvider(): MockLedgerProvider {
  if (!instance) {
    instance = new MockLedgerProvider();
  }
  return instance;
}
