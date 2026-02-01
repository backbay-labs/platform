/**
 * Ledger Relic - Type Definitions
 *
 * Data model for the seller ledger widget that displays
 * real-time metrics and trust status.
 */

// =============================================================================
// Core Types
// =============================================================================

/** Trust tier levels for seller clearance */
export type TrustTier = 'BRONZE' | 'SILVER' | 'GOLD' | 'LIMITED';

/** Ledger operational states */
export type LedgerState = 'offline' | 'dormant' | 'active' | 'restricted';

/** Connection status */
export type ConnectionStatus = 'connected' | 'reconnecting' | 'disconnected';

// =============================================================================
// Metrics
// =============================================================================

/** Production metrics */
export interface ProductionMetrics {
  /** PRD generated this session */
  sessionPRD: number;
  /** Your 24h PRD output */
  user24hPRD: number;
  /** Network 24h PRD output */
  net24hPRD: number;
}

/** Commerce metrics */
export interface CommerceMetrics {
  /** Number of live listings */
  liveListings: number;
  /** Number of open orders */
  openOrders: number;
  /** Revenue in last 24h */
  revenue24h: number;
  /** Revenue currency/unit */
  revenueCurrency: string;
}

/** Trust/Aegis metrics */
export interface TrustMetrics {
  /** Current trust tier */
  tier: TrustTier;
  /** Number of active flags */
  flagCount: number;
  /** Trust score (0-100) */
  score: number;
}

/** Complete ledger metrics bundle */
export interface LedgerMetrics {
  production: ProductionMetrics;
  commerce: CommerceMetrics;
  trust: TrustMetrics;
  /** Last update timestamp */
  lastUpdated: number;
}

// =============================================================================
// Rotating Metric Display
// =============================================================================

/** Metric types for rotation display */
export type RotatingMetricType =
  | 'network_output'
  | 'user_output'
  | 'sales'
  | 'orders'
  | 'trust';

/** Formatted rotating metric */
export interface RotatingMetric {
  type: RotatingMetricType;
  label: string;
  value: string;
}

// =============================================================================
// Seller Stall Configuration
// =============================================================================

/** Types of items that can be sold */
export type StallItemType = 'blueprint' | 'service' | 'run' | 'dataset' | 'agent';

/** Seller stall configuration */
export interface StallConfig {
  /** Name of the stall */
  name: string;
  /** Items types being sold */
  itemTypes: StallItemType[];
  /** Whether verification is complete */
  verified: boolean;
  /** Creation timestamp */
  createdAt: number;
}

// =============================================================================
// Provider Interface
// =============================================================================

/** Listener callback for metrics updates */
export type MetricsListener = (metrics: LedgerMetrics) => void;

/** Listener callback for state changes */
export type StateListener = (state: LedgerState) => void;

/** Listener callback for connection status */
export type ConnectionListener = (status: ConnectionStatus) => void;

/** Ledger provider interface */
export interface LedgerProvider {
  /** Get current metrics */
  getMetrics(): LedgerMetrics;

  /** Get current ledger state */
  getState(): LedgerState;

  /** Get connection status */
  getConnectionStatus(): ConnectionStatus;

  /** Get stall configuration (if any) */
  getStallConfig(): StallConfig | null;

  /** Subscribe to metrics updates */
  subscribeMetrics(listener: MetricsListener): () => void;

  /** Subscribe to state changes */
  subscribeState(listener: StateListener): () => void;

  /** Subscribe to connection changes */
  subscribeConnection(listener: ConnectionListener): () => void;

  /** Set ledger state */
  setState(state: LedgerState): void;

  /** Save stall configuration */
  saveStallConfig(config: StallConfig): void;

  /** Start the provider */
  start(): void;

  /** Stop the provider */
  stop(): void;
}

// =============================================================================
// Local Storage Keys
// =============================================================================

export const STORAGE_KEYS = {
  LEDGER_STATUS: 'backbay.ledgerRelic.status',
  STALL_CONFIG: 'backbay.ledgerRelic.stallConfig',
} as const;
