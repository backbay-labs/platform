/**
 * Atlas Marketplace API Client
 *
 * Client for compute providers, signal feeds, and billing endpoints.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8081';

// =============================================================================
// Types
// =============================================================================

export interface ComputeProvider {
  provider_id: string;
  name: string;
  description?: string;
  agent_types: string[];
  price_per_hour: number;
  quality_score: number;
  latency_ms: number;
  status: 'available' | 'busy' | 'offline';
  capacity: { total: number; available: number };
  created_at: string;
}

export interface SignalFeed {
  feed_id: string;
  name: string;
  description?: string;
  signal_type: 'sentiment' | 'technical' | 'fundamental' | 'composite';
  instruments: string[];
  price_per_month: number;
  publisher_id: string;
  publisher_name: string;
  subscribers: number;
  accuracy_30d?: number;
  created_at: string;
}

export interface Subscription {
  subscription_id: string;
  user_id: string;
  feed_id: string;
  status: 'active' | 'paused' | 'cancelled';
  started_at: string;
  expires_at?: string;
}

export interface UsageRecord {
  record_id: string;
  user_id: string;
  resource_type: 'compute' | 'signal' | 'data';
  resource_id: string;
  quantity: number;
  unit: string;
  cost: number;
  timestamp: string;
}

export interface BillingBreakdown {
  period: 'hourly' | 'daily' | 'monthly';
  start_date: string;
  end_date: string;
  compute_cost: number;
  signal_cost: number;
  data_cost: number;
  total_cost: number;
  usage_records: UsageRecord[];
}

export interface AgentInvocationRequest {
  provider_id: string;
  agent_type: string;
  input: unknown;
  config?: Record<string, unknown>;
}

export interface AgentInvocationResult {
  invocation_id: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  result?: unknown;
  error?: string;
  compute_time_ms: number;
  cost: number;
}

// =============================================================================
// API Functions
// =============================================================================

async function fetchMarket<T>(path: string, options?: RequestInit): Promise<T> {
  const url = `${API_BASE}/api/market${path}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    credentials: 'include',
  });

  if (!response.ok) {
    throw new Error(`Marketplace API error: ${response.status}`);
  }

  return response.json();
}

// ---------------------------------------------------------------------------
// Compute Providers
// ---------------------------------------------------------------------------

export async function listComputeProviders(params?: {
  agent_type?: string;
  status?: ComputeProvider['status'];
  max_price?: number;
}): Promise<ComputeProvider[]> {
  const searchParams = new URLSearchParams();
  if (params?.agent_type) searchParams.set('agent_type', params.agent_type);
  if (params?.status) searchParams.set('status', params.status);
  if (params?.max_price !== undefined) searchParams.set('max_price', String(params.max_price));

  const query = searchParams.toString();
  return fetchMarket<ComputeProvider[]>(`/compute/providers${query ? `?${query}` : ''}`);
}

export async function getComputeProvider(providerId: string): Promise<ComputeProvider> {
  return fetchMarket<ComputeProvider>(`/compute/providers/${providerId}`);
}

/**
 * Invoke an agent on a compute provider.
 * This is a simulated/mock implementation for now.
 */
export async function invokeAgent(request: AgentInvocationRequest): Promise<AgentInvocationResult> {
  // Record usage for billing
  await recordUsage({
    resource_type: 'compute',
    resource_id: request.provider_id,
    quantity: 1,
    unit: 'invocation',
  });

  // Simulated agent execution
  const startTime = Date.now();
  await new Promise((resolve) => setTimeout(resolve, 200 + Math.random() * 300));
  const computeTime = Date.now() - startTime;

  // Simulated result
  const result: AgentInvocationResult = {
    invocation_id: `inv-${Date.now()}`,
    status: 'completed',
    result: {
      confidence: Math.random(),
      signal: Math.random() > 0.5 ? 'bullish' : 'bearish',
      reasoning: 'Simulated agent analysis',
      timestamp: Date.now(),
    },
    compute_time_ms: computeTime,
    cost: computeTime * 0.001, // $0.001 per ms (example)
  };

  return result;
}

// ---------------------------------------------------------------------------
// Signal Feeds
// ---------------------------------------------------------------------------

export async function listSignalFeeds(params?: {
  signal_type?: SignalFeed['signal_type'];
  instrument?: string;
  max_price?: number;
}): Promise<SignalFeed[]> {
  const searchParams = new URLSearchParams();
  if (params?.signal_type) searchParams.set('signal_type', params.signal_type);
  if (params?.instrument) searchParams.set('instrument', params.instrument);
  if (params?.max_price !== undefined) searchParams.set('max_price', String(params.max_price));

  const query = searchParams.toString();
  return fetchMarket<SignalFeed[]>(`/signals/feeds${query ? `?${query}` : ''}`);
}

export async function getSignalFeed(feedId: string): Promise<SignalFeed> {
  return fetchMarket<SignalFeed>(`/signals/feeds/${feedId}`);
}

export async function subscribeToFeed(feedId: string, autoRenew = true): Promise<Subscription> {
  return fetchMarket<Subscription>('/signals/subscribe', {
    method: 'POST',
    body: JSON.stringify({ feed_id: feedId, auto_renew: autoRenew }),
  });
}

export async function listSubscriptions(): Promise<Subscription[]> {
  return fetchMarket<Subscription[]>('/signals/subscriptions');
}

export async function cancelSubscription(subscriptionId: string): Promise<Subscription> {
  return fetchMarket<Subscription>(`/signals/subscriptions/${subscriptionId}`, {
    method: 'DELETE',
  });
}

// ---------------------------------------------------------------------------
// Billing
// ---------------------------------------------------------------------------

export async function getBillingBreakdown(params?: {
  period?: 'hourly' | 'daily' | 'monthly';
  start_date?: string;
  end_date?: string;
}): Promise<BillingBreakdown> {
  const searchParams = new URLSearchParams();
  if (params?.period) searchParams.set('period', params.period);
  if (params?.start_date) searchParams.set('start_date', params.start_date);
  if (params?.end_date) searchParams.set('end_date', params.end_date);

  const query = searchParams.toString();
  return fetchMarket<BillingBreakdown>(`/billing${query ? `?${query}` : ''}`);
}

export async function recordUsage(input: {
  resource_type: 'compute' | 'signal' | 'data';
  resource_id: string;
  quantity: number;
  unit: string;
}): Promise<UsageRecord> {
  return fetchMarket<UsageRecord>('/billing/usage', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

// ---------------------------------------------------------------------------
// Signal Publication
// ---------------------------------------------------------------------------

export interface PublishedSignal {
  signal_id: string;
  feed_id: string;
  publisher_id: string;
  signal_type: SignalFeed['signal_type'];
  instrument: string;
  direction: 'bullish' | 'bearish' | 'neutral';
  confidence: number;
  price_target?: number;
  stop_loss?: number;
  reasoning?: string;
  metadata?: Record<string, unknown>;
  created_at: string;
  expires_at?: string;
}

export async function createSignalFeed(input: {
  name: string;
  description?: string;
  signal_type: SignalFeed['signal_type'];
  instruments: string[];
  price_per_month: number;
}): Promise<SignalFeed> {
  return fetchMarket<SignalFeed>('/signals/feeds/create', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function publishSignal(input: {
  feed_id: string;
  instrument: string;
  direction: 'bullish' | 'bearish' | 'neutral';
  confidence: number;
  price_target?: number;
  stop_loss?: number;
  reasoning?: string;
  metadata?: Record<string, unknown>;
  expires_in_minutes?: number;
}): Promise<PublishedSignal> {
  return fetchMarket<PublishedSignal>('/signals/publish', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function listPublishedSignals(params?: {
  feed_id?: string;
  instrument?: string;
  direction?: 'bullish' | 'bearish' | 'neutral';
  limit?: number;
}): Promise<PublishedSignal[]> {
  const searchParams = new URLSearchParams();
  if (params?.feed_id) searchParams.set('feed_id', params.feed_id);
  if (params?.instrument) searchParams.set('instrument', params.instrument);
  if (params?.direction) searchParams.set('direction', params.direction);
  if (params?.limit !== undefined) searchParams.set('limit', String(params.limit));

  const query = searchParams.toString();
  return fetchMarket<PublishedSignal[]>(`/signals/published${query ? `?${query}` : ''}`);
}

export async function getPublishedSignal(signalId: string): Promise<PublishedSignal> {
  return fetchMarket<PublishedSignal>(`/signals/published/${signalId}`);
}
