// Providence - The Security Commonwealth
// Types for the decentralized security marketplace

export type ProvidenceView = 'exchange' | 'wardroom' | 'sentinel' | 'ledger' | 'listing-detail';

export interface Ward {
  id: string;
  name: string;
  type: 'audit' | 'monitoring' | 'insurance' | 'certification';
  provider: string;
  providerAddress: string;
  description: string;
  covenantTerms: string[];
  pricePerMonth: number; // In USD equivalent
  tokenPrice?: number; // In native token
  rating: number; // 0-100
  activeContracts: number;
  totalProtected: string; // e.g., "$4.2M"
  verified: boolean;
  createdAt: Date;
}

export interface Sentinel {
  id: string;
  name: string;
  specialty: 'smart-contract' | 'infrastructure' | 'defi' | 'nft' | 'cross-chain';
  organization: string;
  credentials: string[];
  auditsCompleted: number;
  vulnerabilitiesFound: number;
  reputation: number; // 0-100
  hourlyRate: number; // In USD
  availability: 'available' | 'busy' | 'unavailable';
  verified: boolean;
}

export interface LedgerEntry {
  id: string;
  type: 'covenant' | 'audit' | 'claim' | 'verification';
  timestamp: Date;
  txHash: string;
  parties: string[];
  status: 'pending' | 'active' | 'completed' | 'disputed';
  summary: string;
  value?: number;
}

export interface CovenantStats {
  totalProtected: string;
  activeCovenants: number;
  wardCount: number;
  sentinelCount: number;
  claimsResolved: number;
  avgResolutionTime: string;
}

// --- API Types (match BFF providence.dto.ts) ---

export type ServiceType =
  | 'audit'
  | 'monitoring'
  | 'threat_detection'
  | 'incident_response'
  | 'compliance'
  | 'penetration_testing'
  | 'bug_bounty';

export type ListingStatus =
  | 'draft'
  | 'pending_review'
  | 'active'
  | 'paused'
  | 'expired'
  | 'delisted';

export type NodeStatus = 'pending' | 'active' | 'suspended' | 'inactive';
export type NodeTier = 'community' | 'professional' | 'enterprise';
export type PricingModel = 'hourly' | 'fixed' | 'subscription' | 'per_asset';

// Providence Listing - matches API response from /api/v1/providence/listings/:id
export interface ProvidenceListing {
  id: string;
  node_id: string;
  title: string;
  description: string;
  service_type: ServiceType;
  pricing_model: PricingModel;
  price_amount: number;
  price_currency: string;
  delivery_time_hours: number | null;
  scope: string | null;
  deliverables: string[];
  min_asset_value: number | null;
  supported_chains: string[];
  supported_asset_types: string[];
  tags: string[];
  status: ListingStatus;
  jobs_completed: number;
  average_rating: number | null;
  created_at: string;
  updated_at: string;
  // Aegis signature fields
  receipt_hash: string | null;
  artifact_hash: string | null;
  signer_node_id: string | null;
  signed_at: string | null;
  is_verified: boolean;
}

// Aegis Node - matches API response from /api/v1/providence/nodes/:id
export interface AegisNode {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  tier: NodeTier;
  status: NodeStatus;
  service_types: ServiceType[];
  supported_chains: string[];
  max_concurrent_jobs: number;
  active_jobs: number;
  operator_address: string | null;
  attestation_uid: string | null;
  reputation_score: number;
  jobs_completed: number;
  contact_email: string | null;
  webhook_url: string | null;
  created_at: string;
  updated_at: string;
}

// Filter state for Exchange browse
export interface ListingFilters {
  search: string;
  serviceType: string | null;
  sortBy: 'newest' | 'popular' | 'price-asc' | 'price-desc';
  verifiedOnly: boolean;
  tags: string[];
}

// Service type options
export const SERVICE_TYPES = [
  { id: 'audit', label: 'Audit' },
  { id: 'monitoring', label: 'Monitoring' },
  { id: 'threat_detection', label: 'Threat Detection' },
  { id: 'incident_response', label: 'Incident Response' },
  { id: 'compliance', label: 'Compliance' },
  { id: 'penetration_testing', label: 'Penetration Testing' },
  { id: 'bug_bounty', label: 'Bug Bounty' },
] as const;

// Sort options
export const SORT_OPTIONS = [
  { id: 'newest', label: 'Newest' },
  { id: 'popular', label: 'Most Popular' },
  { id: 'price-asc', label: 'Price: Low to High' },
  { id: 'price-desc', label: 'Price: High to Low' },
] as const;

// Common tags
export const COMMON_TAGS = [
  'smart-contract',
  'defi',
  'nft',
  'cross-chain',
  'infrastructure',
  'security',
  'compliance',
] as const;
