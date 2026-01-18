/**
 * Providence DTOs and validation schemas.
 *
 * Providence is the decentralized security marketplace within Backbay.
 * It connects security service providers (Aegis nodes) with service consumers.
 */
import { t } from "elysia";

// --- Parameter Schemas ---

export const ListingIdParamSchema = t.Object({ id: t.String() });
export const NodeIdParamSchema = t.Object({ id: t.String() });
export const SellerNodeIdParamSchema = t.Object({ node_id: t.String() });

// --- Enum Schemas ---

export const ServiceTypeSchema = t.Union([
  t.Literal("audit"),
  t.Literal("monitoring"),
  t.Literal("threat_detection"),
  t.Literal("incident_response"),
  t.Literal("compliance"),
  t.Literal("penetration_testing"),
  t.Literal("bug_bounty"),
]);

export const ListingStatusSchema = t.Union([
  t.Literal("draft"),
  t.Literal("pending_review"),
  t.Literal("active"),
  t.Literal("paused"),
  t.Literal("expired"),
  t.Literal("delisted"),
]);

export const NodeStatusSchema = t.Union([
  t.Literal("pending"),
  t.Literal("active"),
  t.Literal("suspended"),
  t.Literal("inactive"),
]);

export const NodeTierSchema = t.Union([
  t.Literal("community"),
  t.Literal("professional"),
  t.Literal("enterprise"),
]);

export const PricingModelSchema = t.Union([
  t.Literal("hourly"),
  t.Literal("fixed"),
  t.Literal("subscription"),
  t.Literal("per_asset"),
]);

// --- Receipt Schema (MVA Format) ---

export const MinimumViableReceiptSchema = t.Object({
  version: t.Literal("1.0"),
  type: t.Union([
    t.Literal("providence_listing"),
    t.Literal("artifact_sign"),
    t.Literal("attestation"),
  ]),
  receipt_id: t.String(),
  signer_node_id: t.String(),
  signer_public_key: t.String({ pattern: "^[0-9a-fA-F]{64}$" }),
  artifact_hash: t.String({ pattern: "^[0-9a-fA-F]{64}$" }),
  artifact_name: t.String(),
  artifact_size: t.Integer({ minimum: 0 }),
  artifact_uri: t.Optional(t.String()),
  metadata_hash: t.Optional(t.String({ pattern: "^[0-9a-fA-F]{64}$" })),
  signed_at: t.String(), // ISO 8601
  signature: t.String({ pattern: "^[0-9a-fA-F]{128}$" }), // Ed25519 signature
});

// --- Query Schemas ---

export const ListingsSortSchema = t.Union([
  t.Literal("newest"),
  t.Literal("popular"),
  t.Literal("price_asc"),
  t.Literal("price_desc"),
]);

export const ListProvidenceListingsQuerySchema = t.Object({
  service_type: t.Optional(ServiceTypeSchema),
  status: t.Optional(ListingStatusSchema),
  node_id: t.Optional(t.String()),
  min_price: t.Optional(t.Numeric({ minimum: 0 })),
  max_price: t.Optional(t.Numeric({ minimum: 0 })),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
  offset: t.Optional(t.Numeric({ minimum: 0 })),
  // Enhanced search/filter params
  search: t.Optional(t.String({ minLength: 1, maxLength: 200 })),
  sort: t.Optional(ListingsSortSchema),
  verified_only: t.Optional(t.BooleanString()),
  tags: t.Optional(t.String()), // comma-separated tags
});

export const ListNodesQuerySchema = t.Object({
  status: t.Optional(NodeStatusSchema),
  tier: t.Optional(NodeTierSchema),
  service_types: t.Optional(t.String()), // comma-separated
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
  offset: t.Optional(t.Numeric({ minimum: 0 })),
});

// --- Create Query Schemas ---

export const CreateListingQuerySchema = t.Object({
  node_id: t.String({ minLength: 1 }),
});

// --- Create/Update Schemas ---

export const CreateProvidenceListingSchema = t.Object({
  title: t.String({ minLength: 1, maxLength: 255 }),
  description: t.String({ minLength: 1 }),
  service_type: ServiceTypeSchema,
  pricing_model: PricingModelSchema,
  price_amount: t.Integer({ minimum: 0 }),
  price_currency: t.String({ default: "USD" }),

  // Service details
  delivery_time_hours: t.Optional(t.Integer({ minimum: 1 })),
  scope: t.Optional(t.String()),
  deliverables: t.Optional(t.Array(t.String())),

  // Requirements
  min_asset_value: t.Optional(t.Integer({ minimum: 0 })),
  supported_chains: t.Optional(t.Array(t.String())),
  supported_asset_types: t.Optional(t.Array(t.String())),

  // Metadata
  tags: t.Optional(t.Array(t.String())),

  // Artifact reference (uploaded via presigned URL)
  artifact_id: t.Optional(t.String()),

  // Aegis signature (optional - for signed listings from CLI)
  receipt: t.Optional(MinimumViableReceiptSchema),
  receipt_hash: t.Optional(t.String({ pattern: "^[0-9a-fA-F]{64}$" })),
  artifact_hash: t.Optional(t.String({ pattern: "^[0-9a-fA-F]{64}$" })),
});

export const UpdateProvidenceListingSchema = t.Partial(
  t.Object({
    title: t.String({ minLength: 1, maxLength: 255 }),
    description: t.String({ minLength: 1 }),
    price_amount: t.Integer({ minimum: 0 }),
    price_currency: t.String(),
    status: ListingStatusSchema,
    delivery_time_hours: t.Integer({ minimum: 1 }),
    scope: t.String(),
    deliverables: t.Array(t.String()),
    tags: t.Array(t.String()),
  })
);

export const RegisterNodeSchema = t.Object({
  // Aegis identity (from local keypair)
  node_id: t.Optional(t.String({ minLength: 32, maxLength: 32, pattern: "^[0-9a-fA-F]{32}$" })),
  public_key: t.Optional(t.String({ minLength: 64, maxLength: 64, pattern: "^[0-9a-fA-F]{64}$" })),

  name: t.String({ minLength: 1, maxLength: 255 }),
  description: t.Optional(t.String()),
  tier: NodeTierSchema,

  // Capabilities
  service_types: t.Array(ServiceTypeSchema, { minItems: 1 }),
  supported_chains: t.Optional(t.Array(t.String())),
  max_concurrent_jobs: t.Optional(t.Integer({ minimum: 1, default: 10 })),

  // Identity & attestation
  operator_address: t.Optional(t.String()), // Ethereum/Solana address
  attestation_uid: t.Optional(t.String()), // EAS attestation if registered

  // Contact
  contact_email: t.Optional(t.String({ format: "email" })),
  webhook_url: t.Optional(t.String({ format: "uri" })),
});

export const UpdateNodeSchema = t.Partial(
  t.Object({
    name: t.String({ minLength: 1, maxLength: 255 }),
    description: t.String(),
    status: NodeStatusSchema,
    service_types: t.Array(ServiceTypeSchema, { minItems: 1 }),
    supported_chains: t.Array(t.String()),
    max_concurrent_jobs: t.Integer({ minimum: 1 }),
    contact_email: t.String({ format: "email" }),
    webhook_url: t.String({ format: "uri" }),
  })
);

// --- Type Exports ---

export type ServiceType = "audit" | "monitoring" | "threat_detection" | "incident_response" | "compliance" | "penetration_testing" | "bug_bounty";
export type ListingStatus = "draft" | "pending_review" | "active" | "paused" | "expired" | "delisted";
export type NodeStatus = "pending" | "active" | "suspended" | "inactive";
export type NodeTier = "community" | "professional" | "enterprise";
export type PricingModel = "hourly" | "fixed" | "subscription" | "per_asset";
export type ReceiptType = "providence_listing" | "artifact_sign" | "attestation";
export type ListingsSort = "newest" | "popular" | "price_asc" | "price_desc";

export interface MinimumViableReceipt {
  version: "1.0";
  type: ReceiptType;
  receipt_id: string;
  signer_node_id: string;
  signer_public_key: string;
  artifact_hash: string;
  artifact_name: string;
  artifact_size: number;
  artifact_uri?: string;
  metadata_hash?: string;
  signed_at: string;
  signature: string;
}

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

export interface SellerProfile {
  node: AegisNode;
  listing_count: number;
  jobs_completed: number;
  average_rating: number | null;
}

// --- Receipt Schemas ---

export const ReceiptHashParamSchema = t.Object({
  hash: t.String({ pattern: "^[0-9a-fA-F]{64}$" }),
});

export const ListReceiptsQuerySchema = t.Object({
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
  offset: t.Optional(t.Numeric({ minimum: 0 })),
});

// --- Receipt Types ---

export interface MerkleProofSibling {
  hash: string;
  position: "left" | "right";
}

export interface MerkleProof {
  leaf_hash: string;
  leaf_index: number;
  siblings: MerkleProofSibling[];
  root: string;
  tree_size: number;
}

export interface ReceiptWithProof {
  receipt: MinimumViableReceipt;
  receipt_hash: string;
  merkle_proof: MerkleProof;
}

export interface MerkleTreeStatus {
  root: string | null;
  size: number;
}

// --- Artifact Schemas ---

export const ArtifactIdParamSchema = t.Object({ id: t.String() });

export const ArtifactStatusSchema = t.Union([
  t.Literal("pending"),
  t.Literal("uploaded"),
  t.Literal("confirmed"),
  t.Literal("expired"),
]);

export const UploadUrlRequestSchema = t.Object({
  filename: t.String({ minLength: 1, maxLength: 255 }),
  content_type: t.String({ minLength: 1 }),
  size_bytes: t.Integer({ minimum: 1, maximum: 100 * 1024 * 1024 }), // 100MB max
});

export const UploadUrlResponseSchema = t.Object({
  upload_url: t.String(),
  artifact_id: t.String(),
  expires_at: t.String(), // ISO 8601
});

export const DownloadUrlResponseSchema = t.Object({
  download_url: t.String(),
  artifact_id: t.String(),
  filename: t.String(),
  content_type: t.String(),
  size_bytes: t.Integer(),
  sha256: t.Union([t.String(), t.Null()]),
  expires_at: t.String(), // ISO 8601
});

export const ProvidenceArtifactSchema = t.Object({
  id: t.String(),
  filename: t.String(),
  content_type: t.String(),
  size_bytes: t.Integer(),
  sha256: t.Union([t.String(), t.Null()]),
  status: ArtifactStatusSchema,
  uploader_id: t.String(),
  upload_url_expires_at: t.String(),
  download_url_expires_at: t.Union([t.String(), t.Null()]),
  created_at: t.String(),
  uploaded_at: t.Union([t.String(), t.Null()]),
  confirmed_at: t.Union([t.String(), t.Null()]),
});

export type ArtifactStatus = "pending" | "uploaded" | "confirmed" | "expired";

export interface ProvidenceArtifact {
  id: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  sha256: string | null;
  status: ArtifactStatus;
  uploader_id: string;
  upload_url_expires_at: string;
  download_url_expires_at: string | null;
  created_at: string;
  uploaded_at: string | null;
  confirmed_at: string | null;
}

export interface UploadUrlRequest {
  filename: string;
  content_type: string;
  size_bytes: number;
}

export interface UploadUrlResponse {
  upload_url: string;
  artifact_id: string;
  expires_at: string;
}

export interface DownloadUrlResponse {
  download_url: string;
  artifact_id: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  sha256: string | null;
  expires_at: string;
}
