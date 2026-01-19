export type ListingType = "asset" | "blueprint" | "service" | "bundle";
export type LicenseType = "personal" | "commercial" | "commercial_resale" | "exclusive" | "custom";
export type ListingStatus = "draft" | "pending_review" | "active" | "sold" | "delisted";
export type VerificationTier = "L0" | "L1" | "L2" | "L3";
export type SafetyCheckStatus = "passed" | "warning" | "failed";
export type ListingCreatedBy = "human" | "ai_assisted" | "ai_generated";
export type ListingReproducibility = "exact" | "partial" | "none";

export interface SafetyCheck {
  check: "malware" | "plagiarism" | "copyright" | "secrets";
  status: SafetyCheckStatus;
  details: string | null;
}

export interface CreatorSplit {
  user_id: string;
  bps: number;
}

export interface MarketplaceListing {
  id: string;
  seller_id: string;
  title: string;
  description: string;
  preview_uris: string[];
  listing_type: ListingType;
  artifact_ids: string[];
  license_type: LicenseType;
  license_terms: Record<string, unknown> | null;
  price_amount: number;
  price_currency: string;
  creator_splits: CreatorSplit[];
  agent_provider_bps: number;
  platform_bps: number;
  resale_royalty_bps: number;
  provenance_summary: string | null;
  provenance_full_uri: string | null;
  receipt_hash: string | null;
  attestation_uid: string | null;
  solana_pda: string | null;
  verification_tier: VerificationTier;
  created_by: ListingCreatedBy;
  models_used: string[];
  reproducibility: ListingReproducibility | null;
  safety_checks: SafetyCheck[];
  status: ListingStatus;
  created_at: string;
  updated_at: string;
}
