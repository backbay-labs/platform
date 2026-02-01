// Minting Flow Types

export type ListingType = 'asset' | 'blueprint' | 'service' | 'bundle';
export type LicenseType = 'personal' | 'commercial' | 'commercial_resale' | 'exclusive' | 'custom';
export type ListingStatus = 'draft' | 'pending_review' | 'active' | 'sold' | 'delisted';
export type VerificationTier = 'L0' | 'L1' | 'L2' | 'L3';
export type CreatedBy = 'human' | 'ai_assisted' | 'ai_generated';
export type Reproducibility = 'exact' | 'partial' | 'none';
export type SafetyCheckType = 'malware' | 'plagiarism' | 'copyright' | 'secrets';
export type SafetyCheckStatus = 'passed' | 'warning' | 'failed' | 'pending';

// Artifacts to mint
export interface MintableArtifact {
  id: string;
  name: string;
  type: string;
  mime_type: string;
  sha256: string;
  size_bytes: number;
  preview_uri?: string;
  created_at: string;
  run_id: string | null;
  creator_type: 'human' | 'agent';
  creator_name: string;
}

// Creator split configuration
export interface CreatorSplit {
  user_id: string;
  name: string;
  bps: number; // Basis points (0-10000)
}

// Safety check result
export interface SafetyCheck {
  check: SafetyCheckType;
  status: SafetyCheckStatus;
  details?: string;
}

// Trust card for the listing
export interface TrustCard {
  created_by: CreatedBy;
  models_used: string[];
  reproducibility: Reproducibility;
  safety_checks: SafetyCheck[];
  verification_tier: VerificationTier;
}

// Run reference for provenance
export interface RunRef {
  id: string;
  agent_name: string;
  toolchain: string;
  timestamp: string;
  cost_usd: number;
}

// Provenance information
export interface Provenance {
  runs: RunRef[];
  total_cost_usd: number;
  receipt_hash: string | null;
}

// Full listing data
export interface Listing {
  id: string;
  seller_id: string;
  title: string;
  description: string;
  preview_uris: string[];
  listing_type: ListingType;
  artifact_ids: string[];
  license_type: LicenseType;
  license_terms?: Record<string, unknown>;
  price_amount: number;
  price_currency: string;
  creator_splits: CreatorSplit[];
  agent_provider_bps: number;
  platform_bps: number;
  resale_royalty_bps: number;
  provenance_summary: string;
  verification_tier: VerificationTier;
  trust_card: TrustCard;
  receipt_hash: string | null;
  attestation_uid: string | null;
  solana_pda: string | null;
  status: ListingStatus;
  created_at: string;
  updated_at: string;
}

// Mint form data (what user fills out)
export interface MintFormData {
  title: string;
  description: string;
  listing_type: ListingType;
  license_type: LicenseType;
  license_terms?: string;
  price_amount: number;
  price_currency: string;
  creator_splits: CreatorSplit[];
  agent_provider_bps: number;
  resale_royalty_bps: number;
  provenance_summary: string;
  verification_tier: VerificationTier;
  storage_backend: 'backbay' | 'ipfs';
}

// Mint step for wizard
export type MintStep = 'select' | 'configure' | 'royalties' | 'provenance' | 'safety' | 'confirm' | 'minting' | 'complete';

// Mint state
export interface MintState {
  step: MintStep;
  artifacts: MintableArtifact[];
  formData: MintFormData;
  provenance: Provenance | null;
  safetyChecks: SafetyCheck[];
  isLoading: boolean;
  error: string | null;
  listing: Listing | null;
}

// Configuration constants
export const LISTING_TYPE_CONFIG: Record<ListingType, { label: string; description: string; icon: string }> = {
  asset: {
    label: 'Asset',
    description: 'Single file or small collection (images, audio, documents)',
    icon: '📦',
  },
  blueprint: {
    label: 'Blueprint',
    description: 'Template or starting point that others can build upon',
    icon: '📐',
  },
  service: {
    label: 'Service',
    description: 'Ongoing capability or API access',
    icon: '⚙️',
  },
  bundle: {
    label: 'Bundle',
    description: 'Collection of multiple assets or blueprints',
    icon: '📚',
  },
};

export const LICENSE_TYPE_CONFIG: Record<LicenseType, { label: string; description: string }> = {
  personal: {
    label: 'Personal',
    description: 'For personal, non-commercial use only',
  },
  commercial: {
    label: 'Commercial',
    description: 'Can be used in commercial projects',
  },
  commercial_resale: {
    label: 'Commercial + Resale',
    description: 'Commercial use with right to resell',
  },
  exclusive: {
    label: 'Exclusive',
    description: 'One-time sale, exclusive rights transfer',
  },
  custom: {
    label: 'Custom',
    description: 'Custom license terms specified by seller',
  },
};

export const VERIFICATION_TIER_CONFIG: Record<VerificationTier, { label: string; description: string; color: string }> = {
  L0: {
    label: 'Local',
    description: 'Local hash verification only',
    color: '#888888',
  },
  L1: {
    label: 'Logged',
    description: 'Rekor transparency log + Merkle proof',
    color: '#4a6fa5',
  },
  L2: {
    label: 'Attested',
    description: 'EAS attestation on Base',
    color: '#d4a84b',
  },
  L3: {
    label: 'Settled',
    description: 'Solana settlement + quorum verification',
    color: '#27ae60',
  },
};

export const SAFETY_CHECK_CONFIG: Record<SafetyCheckType, { label: string; icon: string }> = {
  malware: { label: 'Malware Scan', icon: '🛡️' },
  plagiarism: { label: 'Plagiarism Check', icon: '🔍' },
  copyright: { label: 'Copyright Check', icon: '©️' },
  secrets: { label: 'Secrets Detection', icon: '🔑' },
};

export const CREATED_BY_CONFIG: Record<CreatedBy, { label: string; description: string }> = {
  human: {
    label: 'Human Created',
    description: 'Created entirely by humans without AI assistance',
  },
  ai_assisted: {
    label: 'AI Assisted',
    description: 'Human-directed creation with AI tools',
  },
  ai_generated: {
    label: 'AI Generated',
    description: 'Primarily generated by AI from prompts',
  },
};

// Default form data
export const DEFAULT_MINT_FORM: MintFormData = {
  title: '',
  description: '',
  listing_type: 'asset',
  license_type: 'personal',
  price_amount: 0,
  price_currency: 'USD',
  creator_splits: [],
  agent_provider_bps: 500, // 5% default
  resale_royalty_bps: 500, // 5% default
  provenance_summary: '',
  verification_tier: 'L2',
  storage_backend: 'backbay',
};

// Platform fee (fixed)
export const PLATFORM_BPS = 250; // 2.5%
