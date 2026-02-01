/**
 * Providence service layer.
 *
 * Handles business logic for the security marketplace.
 * Uses Prisma for persistence with in-memory fallback when DB is unavailable.
 */
import { NotFoundError, ForbiddenError, ConflictError } from "../../core/errors";
import { db } from "../../core/db";
import type {
  ProvidenceListing as PrismaProvidenceListing,
  ProvidenceNode as PrismaProvidenceNode,
  ProvidenceListingType,
  ProvidenceListingStatus,
  ProvidenceNodeTrustTier,
  Prisma,
} from "../../generated/prisma/client";
import { Decimal } from "../../generated/prisma/internal/prismaNamespace";
import type {
  ProvidenceListing,
  AegisNode,
  ServiceType,
  ListingStatus,
  NodeStatus,
  NodeTier,
  PricingModel,
  MinimumViableReceipt,
  ListingsSort,
  SellerProfile,
} from "./providence.dto";
import { receiptRepository, computeHash, toCanonicalJson } from "./providence.receipts";
import { providenceArtifactsService } from "./providence.artifacts";
import {
  verifyReceiptSignature,
  isValidPublicKey,
  isValidSignature,
  isValidArtifactHash,
} from "./providence.crypto";

// --- Type Mapping Utilities ---

/**
 * Map DTO ServiceType to Prisma ProvidenceListingType.
 * NOTE: The Prisma schema has different listing types (sentinel, ward, responder, verifier, bounty)
 * than the DTO service types (audit, monitoring, etc.). We map to the closest equivalent.
 */
function serviceTypeToPrismaType(serviceType: ServiceType): ProvidenceListingType {
  const mapping: Record<ServiceType, ProvidenceListingType> = {
    audit: "verifier",
    monitoring: "sentinel",
    threat_detection: "sentinel",
    incident_response: "responder",
    compliance: "verifier",
    penetration_testing: "verifier",
    bug_bounty: "bounty",
  };
  return mapping[serviceType];
}

/**
 * Map Prisma ProvidenceListingType to DTO ServiceType.
 */
function prismaTypeToServiceType(prismaType: ProvidenceListingType): ServiceType {
  const mapping: Record<ProvidenceListingType, ServiceType> = {
    sentinel: "monitoring",
    ward: "monitoring",
    responder: "incident_response",
    verifier: "audit",
    bounty: "bug_bounty",
  };
  return mapping[prismaType];
}

/**
 * Map DTO ListingStatus to Prisma ProvidenceListingStatus.
 */
function listingStatusToPrisma(status: ListingStatus): ProvidenceListingStatus {
  const mapping: Record<ListingStatus, ProvidenceListingStatus> = {
    draft: "draft",
    pending_review: "pending_review",
    active: "active",
    paused: "draft", // No paused in Prisma, map to draft
    expired: "delisted", // No expired in Prisma, map to delisted
    delisted: "delisted",
  };
  return mapping[status];
}

/**
 * Map Prisma ProvidenceListingStatus to DTO ListingStatus.
 */
function prismaStatusToListingStatus(prismaStatus: ProvidenceListingStatus): ListingStatus {
  const mapping: Record<ProvidenceListingStatus, ListingStatus> = {
    draft: "draft",
    pending_review: "pending_review",
    active: "active",
    sold: "expired", // Map sold to expired
    delisted: "delisted",
  };
  return mapping[prismaStatus];
}

/**
 * Map DTO NodeTier to Prisma ProvidenceNodeTrustTier.
 */
function nodeTierToPrisma(tier: NodeTier): ProvidenceNodeTrustTier {
  const mapping: Record<NodeTier, ProvidenceNodeTrustTier> = {
    community: "unverified",
    professional: "verified",
    enterprise: "staked",
  };
  return mapping[tier];
}

/**
 * Map Prisma ProvidenceNodeTrustTier to DTO NodeTier.
 */
function prismaTierToNodeTier(prismaTier: ProvidenceNodeTrustTier): NodeTier {
  const mapping: Record<ProvidenceNodeTrustTier, NodeTier> = {
    unverified: "community",
    verified: "professional",
    staked: "enterprise",
    audited: "enterprise",
  };
  return mapping[prismaTier];
}

/**
 * Map Prisma node status from revokedAt to DTO NodeStatus.
 */
function prismaNodeToStatus(node: PrismaProvidenceNode): NodeStatus {
  if (node.revokedAt) return "suspended";
  return "active";
}

/**
 * Helper to convert Date to ISO string.
 */
function toIso(date: Date): string {
  return date.toISOString();
}

/**
 * Transform Prisma ProvidenceListing to DTO ProvidenceListing.
 * Note: The Prisma model has fewer fields than the DTO, so we provide defaults.
 */
function prismaListingToDto(row: PrismaProvidenceListing, nodeId: string): ProvidenceListing {
  const metadata = row.metadata as Record<string, unknown> | null;
  return {
    id: row.id,
    node_id: nodeId,
    title: row.name,
    description: row.description,
    service_type: prismaTypeToServiceType(row.type),
    pricing_model: (metadata?.pricing_model as PricingModel) ?? "fixed",
    price_amount: Number(row.priceAmount) * 100, // Convert from decimal dollars to cents
    price_currency: row.priceCurrency,
    delivery_time_hours: (metadata?.delivery_time_hours as number) ?? null,
    scope: (metadata?.scope as string) ?? null,
    deliverables: (metadata?.deliverables as string[]) ?? [],
    min_asset_value: (metadata?.min_asset_value as number) ?? null,
    supported_chains: (metadata?.supported_chains as string[]) ?? [],
    supported_asset_types: (metadata?.supported_asset_types as string[]) ?? [],
    tags: (metadata?.tags as string[]) ?? [],
    status: prismaStatusToListingStatus(row.status),
    jobs_completed: (metadata?.jobs_completed as number) ?? 0,
    average_rating: (metadata?.average_rating as number) ?? null,
    created_at: toIso(row.createdAt),
    updated_at: toIso(row.updatedAt),
    receipt_hash: row.receiptHash,
    artifact_hash: row.artifactHash,
    signer_node_id: (metadata?.signer_node_id as string) ?? null,
    signed_at: (metadata?.signed_at as string) ?? null,
    is_verified: row.receiptHash !== null,
  };
}

/**
 * Transform Prisma ProvidenceNode to DTO AegisNode.
 * Note: The Prisma model has fewer fields than the DTO, so we provide defaults.
 */
function prismaNodeToDto(row: PrismaProvidenceNode): AegisNode {
  return {
    id: row.id,
    owner_id: row.ownerId,
    name: row.id, // Prisma model doesn't have name, use ID
    description: null,
    tier: prismaTierToNodeTier(row.trustTier),
    status: prismaNodeToStatus(row),
    service_types: row.capabilities.filter((c): c is ServiceType =>
      ["audit", "monitoring", "threat_detection", "incident_response", "compliance", "penetration_testing", "bug_bounty"].includes(c)
    ),
    supported_chains: [],
    max_concurrent_jobs: 10,
    active_jobs: 0,
    operator_address: null,
    attestation_uid: null,
    reputation_score: row.stakeAmount ? Math.min(100, 50 + Number(row.stakeAmount)) : 50,
    jobs_completed: 0,
    contact_email: null,
    webhook_url: null,
    created_at: toIso(row.createdAt),
    updated_at: toIso(row.updatedAt),
  };
}

// --- Receipt Verification ---

/**
 * Validate receipt structure without cryptographic verification.
 * Used for quick format checks before full verification.
 */
function validateReceiptFormat(
  receipt: MinimumViableReceipt,
  nodeId: string
): { valid: boolean; error?: string } {
  // Version check
  if (receipt.version !== "1.0") {
    return { valid: false, error: `Invalid receipt version: ${receipt.version}` };
  }

  // Type check
  if (!["providence_listing", "artifact_sign", "attestation"].includes(receipt.type)) {
    return { valid: false, error: `Invalid receipt type: ${receipt.type}` };
  }

  // Signer must match node
  if (receipt.signer_node_id !== nodeId) {
    return { valid: false, error: `Receipt signer ${receipt.signer_node_id} does not match node ${nodeId}` };
  }

  // Validate hex formats using crypto module
  if (!isValidPublicKey(receipt.signer_public_key)) {
    return { valid: false, error: "Invalid public key format (expected 64 hex chars)" };
  }
  if (!isValidArtifactHash(receipt.artifact_hash)) {
    return { valid: false, error: "Invalid artifact hash format (expected 64 hex chars)" };
  }
  if (!isValidSignature(receipt.signature)) {
    return { valid: false, error: "Invalid signature format (expected 128 hex chars)" };
  }

  // Timestamp must be recent (within 5 minutes)
  const signedAt = new Date(receipt.signed_at);
  const now = new Date();
  const diffMs = now.getTime() - signedAt.getTime();
  if (diffMs < 0 || diffMs > 5 * 60 * 1000) {
    // Allow some clock skew - just warn, don't reject for now
    console.warn(`Receipt signed_at ${receipt.signed_at} is not recent (diff: ${diffMs}ms)`);
  }

  return { valid: true };
}

/**
 * Verify a receipt's structure and Ed25519 signature.
 * This performs full cryptographic verification.
 */
async function validateReceiptStructure(
  receipt: MinimumViableReceipt,
  nodeId: string
): Promise<{ valid: boolean; error?: string }> {
  // First validate the format
  const formatResult = validateReceiptFormat(receipt, nodeId);
  if (!formatResult.valid) {
    return formatResult;
  }

  // Verify the Ed25519 signature
  const signatureResult = await verifyReceiptSignature(receipt);
  if (!signatureResult.valid) {
    return { valid: false, error: signatureResult.error };
  }

  return { valid: true };
}

// --- In-Memory Storage (fallback when DB unavailable) ---

const memoryListings = new Map<string, ProvidenceListing>();
const memoryNodes = new Map<string, AegisNode>();

// --- Service Implementation ---

export const providenceService = {
  // --- Listings ---

  async listListings(params: {
    service_type?: ServiceType;
    status?: ListingStatus;
    node_id?: string;
    min_price?: number;
    max_price?: number;
    limit?: number;
    offset?: number;
    // Enhanced search/filter params
    search?: string;
    sort?: ListingsSort;
    verified_only?: boolean;
    tags?: string; // comma-separated
  }): Promise<ProvidenceListing[]> {
    const offset = params.offset ?? 0;
    const limit = params.limit ?? 50;
    const sortBy = params.sort ?? "newest";

    // In-memory fallback when DB unavailable
    if (!db) {
      let results = Array.from(memoryListings.values());

      // Apply filters
      if (params.service_type) {
        results = results.filter((l) => l.service_type === params.service_type);
      }
      if (params.status) {
        results = results.filter((l) => l.status === params.status);
      }
      if (params.node_id) {
        results = results.filter((l) => l.node_id === params.node_id);
      }
      if (params.min_price !== undefined) {
        results = results.filter((l) => l.price_amount >= params.min_price!);
      }
      if (params.max_price !== undefined) {
        results = results.filter((l) => l.price_amount <= params.max_price!);
      }
      if (params.search) {
        const searchLower = params.search.toLowerCase();
        results = results.filter(
          (l) =>
            l.title.toLowerCase().includes(searchLower) ||
            l.description.toLowerCase().includes(searchLower)
        );
      }
      if (params.verified_only) {
        results = results.filter((l) => l.is_verified === true);
      }
      if (params.tags) {
        const filterTags = params.tags.split(",").map((t) => t.trim().toLowerCase());
        results = results.filter((l) =>
          l.tags.some((tag) => filterTags.includes(tag.toLowerCase()))
        );
      }

      // Sorting
      switch (sortBy) {
        case "newest":
          results.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
          break;
        case "popular":
          results.sort((a, b) => {
            if (b.jobs_completed !== a.jobs_completed) return b.jobs_completed - a.jobs_completed;
            return (b.average_rating ?? 0) - (a.average_rating ?? 0);
          });
          break;
        case "price_asc":
          results.sort((a, b) => a.price_amount - b.price_amount);
          break;
        case "price_desc":
          results.sort((a, b) => b.price_amount - a.price_amount);
          break;
      }

      return results.slice(offset, offset + limit);
    }

    // Build Prisma where clause
    const where: Prisma.ProvidenceListingWhereInput = {};

    if (params.service_type) {
      where.type = serviceTypeToPrismaType(params.service_type);
    }
    if (params.status) {
      where.status = listingStatusToPrisma(params.status);
    }
    if (params.node_id) {
      where.sellerId = params.node_id; // Note: sellerId in Prisma maps to node_id
    }
    if (params.min_price !== undefined || params.max_price !== undefined) {
      where.priceAmount = {};
      if (params.min_price !== undefined) {
        where.priceAmount.gte = new Decimal(params.min_price / 100); // Convert cents to dollars
      }
      if (params.max_price !== undefined) {
        where.priceAmount.lte = new Decimal(params.max_price / 100);
      }
    }
    if (params.search) {
      where.OR = [
        { name: { contains: params.search, mode: "insensitive" } },
        { description: { contains: params.search, mode: "insensitive" } },
      ];
    }
    if (params.verified_only) {
      where.receiptHash = { not: null };
    }

    // Build orderBy
    let orderBy: Prisma.ProvidenceListingOrderByWithRelationInput;
    switch (sortBy) {
      case "newest":
        orderBy = { createdAt: "desc" };
        break;
      case "popular":
        // Prisma doesn't support ordering by metadata fields, so we order by createdAt and sort in memory
        orderBy = { createdAt: "desc" };
        break;
      case "price_asc":
        orderBy = { priceAmount: "asc" };
        break;
      case "price_desc":
        orderBy = { priceAmount: "desc" };
        break;
      default:
        orderBy = { createdAt: "desc" };
    }

    const rows = await db.providenceListing.findMany({
      where,
      orderBy,
      skip: offset,
      take: limit,
    });

    // Transform to DTO format
    let results = rows.map((row) => prismaListingToDto(row, row.sellerId));

    // Post-filter for tags (stored in metadata, can't filter in Prisma directly)
    if (params.tags) {
      const filterTags = params.tags.split(",").map((t) => t.trim().toLowerCase());
      results = results.filter((l) =>
        l.tags.some((tag) => filterTags.includes(tag.toLowerCase()))
      );
    }

    // Post-sort for "popular" (jobs_completed is in metadata)
    if (sortBy === "popular") {
      results.sort((a, b) => {
        if (b.jobs_completed !== a.jobs_completed) return b.jobs_completed - a.jobs_completed;
        return (b.average_rating ?? 0) - (a.average_rating ?? 0);
      });
    }

    return results;
  },

  async getListing(id: string): Promise<ProvidenceListing> {
    // In-memory fallback when DB unavailable
    if (!db) {
      const listing = memoryListings.get(id);
      if (listing) return listing;
      throw new NotFoundError("Providence listing", id);
    }

    const row = await db.providenceListing.findUnique({
      where: { id },
    });

    if (!row) {
      throw new NotFoundError("Providence listing", id);
    }

    return prismaListingToDto(row, row.sellerId);
  },

  async createListing(
    userId: string,
    nodeId: string,
    input: {
      title: string;
      description: string;
      service_type: ServiceType;
      pricing_model: PricingModel;
      price_amount: number;
      price_currency?: string;
      delivery_time_hours?: number;
      scope?: string;
      deliverables?: string[];
      min_asset_value?: number;
      supported_chains?: string[];
      supported_asset_types?: string[];
      tags?: string[];
      // Artifact reference (uploaded via presigned URL)
      artifact_id?: string;
      // Aegis receipt fields
      receipt?: MinimumViableReceipt;
      receipt_hash?: string;
      artifact_hash?: string;
    }
  ): Promise<ProvidenceListing> {
    // Verify node exists
    const node = await this.getNode(nodeId);

    // If a valid receipt is provided, trust the signature as proof of ownership
    // (the caller has the private key, so they can sign for this node)
    const hasValidReceipt = input.receipt && input.receipt.signer_node_id === nodeId;

    // For unsigned listings, verify user owns the node
    if (!hasValidReceipt && node.owner_id !== userId) {
      throw new ForbiddenError("You do not own this node");
    }

    // Verify node supports the service type
    if (!node.service_types.includes(input.service_type)) {
      throw new ConflictError(`Node does not support service type: ${input.service_type}`);
    }

    // Validate receipt if provided
    let isVerified = false;
    let receiptHash: string | null = null;
    let artifactHash: string | null = null;
    let signerNodeId: string | null = null;
    let signedAt: string | null = null;

    // If artifact_id is provided, validate it and get the hash
    if (input.artifact_id) {
      const artifactInfo = await providenceArtifactsService.validateArtifactForListing(input.artifact_id);
      artifactHash = artifactInfo.sha256;
      console.log(`[Providence] Artifact attached to listing: ${input.artifact_id} (${artifactHash})`);
    }

    if (input.receipt) {
      // Validate receipt structure and verify Ed25519 signature
      const validation = await validateReceiptStructure(input.receipt, nodeId);
      if (!validation.valid) {
        throw new ConflictError(`Invalid receipt: ${validation.error}`);
      }

      isVerified = true;
      artifactHash = input.receipt.artifact_hash;
      signerNodeId = input.receipt.signer_node_id;
      signedAt = input.receipt.signed_at;

      // Compute receipt hash if not provided
      if (!input.receipt_hash) {
        const canonicalJson = toCanonicalJson(input.receipt as unknown as Record<string, unknown>);
        receiptHash = computeHash(new TextEncoder().encode(canonicalJson));
      } else {
        receiptHash = input.receipt_hash;
      }

      // Store receipt in transparency log with Merkle tree
      try {
        const storedReceipt = await receiptRepository.addReceipt(input.receipt, receiptHash);
        console.log(`[Providence] Receipt stored in transparency log:`, {
          receipt_id: input.receipt.receipt_id,
          receipt_hash: storedReceipt.receipt_hash,
          merkle_sequence: storedReceipt.merkle_sequence,
          merkle_root: storedReceipt.merkle_root,
        });
      } catch (err) {
        // If receipt already exists, that's okay - it's idempotent
        if (err instanceof Error && err.message.includes("already exists")) {
          console.log(`[Providence] Receipt already in transparency log: ${receiptHash}`);
        } else {
          throw err;
        }
      }
    }

    const now = new Date();
    const nowIso = now.toISOString();

    // Build metadata object for fields not in Prisma schema
    const metadata = {
      pricing_model: input.pricing_model,
      delivery_time_hours: input.delivery_time_hours ?? null,
      scope: input.scope ?? null,
      deliverables: input.deliverables ?? [],
      min_asset_value: input.min_asset_value ?? null,
      supported_chains: input.supported_chains ?? node.supported_chains,
      supported_asset_types: input.supported_asset_types ?? [],
      tags: input.tags ?? [],
      jobs_completed: 0,
      average_rating: null,
      signer_node_id: signerNodeId,
      signed_at: signedAt,
    };

    // In-memory fallback when DB unavailable
    if (!db) {
      const id = `prov-listing-${Date.now()}`;
      const listing: ProvidenceListing = {
        id,
        node_id: nodeId,
        title: input.title,
        description: input.description,
        service_type: input.service_type,
        pricing_model: input.pricing_model,
        price_amount: input.price_amount,
        price_currency: input.price_currency ?? "USD",
        delivery_time_hours: input.delivery_time_hours ?? null,
        scope: input.scope ?? null,
        deliverables: input.deliverables ?? [],
        min_asset_value: input.min_asset_value ?? null,
        supported_chains: input.supported_chains ?? node.supported_chains,
        supported_asset_types: input.supported_asset_types ?? [],
        tags: input.tags ?? [],
        status: isVerified ? "active" : "draft",
        jobs_completed: 0,
        average_rating: null,
        created_at: nowIso,
        updated_at: nowIso,
        receipt_hash: receiptHash,
        artifact_hash: artifactHash,
        signer_node_id: signerNodeId,
        signed_at: signedAt,
        is_verified: isVerified,
      };

      memoryListings.set(id, listing);
      return listing;
    }

    // Create in Prisma
    const row = await db.providenceListing.create({
      data: {
        type: serviceTypeToPrismaType(input.service_type),
        name: input.title,
        description: input.description,
        sellerId: nodeId,
        priceAmount: new Decimal(input.price_amount / 100), // Convert cents to dollars
        priceCurrency: input.price_currency ?? "USD",
        artifactUri: input.artifact_id ?? "",
        artifactHash: artifactHash ?? "",
        metadata,
        status: isVerified ? "active" : "draft",
        receiptHash,
      },
    });

    return prismaListingToDto(row, nodeId);
  },

  async updateListing(
    id: string,
    userId: string,
    input: Partial<{
      title: string;
      description: string;
      price_amount: number;
      price_currency: string;
      status: ListingStatus;
      delivery_time_hours: number;
      scope: string;
      deliverables: string[];
      tags: string[];
    }>
  ): Promise<ProvidenceListing> {
    const listing = await this.getListing(id);

    // Find the node to verify ownership
    const node = await this.getNode(listing.node_id);
    if (node.owner_id !== userId) {
      throw new ForbiddenError("You do not own this listing");
    }

    // In-memory fallback when DB unavailable
    if (!db) {
      const updated: ProvidenceListing = {
        ...listing,
        ...input,
        updated_at: new Date().toISOString(),
      };
      memoryListings.set(id, updated);
      return updated;
    }

    // Build Prisma update data
    const updateData: Parameters<typeof db.providenceListing.update>[0]["data"] = {};

    if (input.title !== undefined) {
      updateData.name = input.title;
    }
    if (input.description !== undefined) {
      updateData.description = input.description;
    }
    if (input.price_amount !== undefined) {
      updateData.priceAmount = new Decimal(input.price_amount / 100);
    }
    if (input.price_currency !== undefined) {
      updateData.priceCurrency = input.price_currency;
    }
    if (input.status !== undefined) {
      updateData.status = listingStatusToPrisma(input.status);
    }

    // For metadata fields, we need to update the JSON field
    // Get current metadata and merge with new values
    const currentRow = await db.providenceListing.findUnique({ where: { id } });
    if (currentRow) {
      const currentMetadata = (currentRow.metadata as Record<string, unknown>) ?? {};
      const newMetadata = { ...currentMetadata };

      if (input.delivery_time_hours !== undefined) {
        newMetadata.delivery_time_hours = input.delivery_time_hours;
      }
      if (input.scope !== undefined) {
        newMetadata.scope = input.scope;
      }
      if (input.deliverables !== undefined) {
        newMetadata.deliverables = input.deliverables;
      }
      if (input.tags !== undefined) {
        newMetadata.tags = input.tags;
      }

      updateData.metadata = newMetadata as Prisma.InputJsonValue;
    }

    const row = await db.providenceListing.update({
      where: { id },
      data: updateData,
    });

    return prismaListingToDto(row, row.sellerId);
  },

  // --- Nodes ---

  async listNodes(params: {
    status?: NodeStatus;
    tier?: NodeTier;
    service_types?: string; // comma-separated
    limit?: number;
    offset?: number;
  }): Promise<AegisNode[]> {
    const offset = params.offset ?? 0;
    const limit = params.limit ?? 50;

    // In-memory fallback when DB unavailable
    if (!db) {
      let results = Array.from(memoryNodes.values());

      if (params.status) {
        results = results.filter((n) => n.status === params.status);
      }
      if (params.tier) {
        results = results.filter((n) => n.tier === params.tier);
      }
      if (params.service_types) {
        const types = params.service_types.split(",") as ServiceType[];
        results = results.filter((n) => types.some((t) => n.service_types.includes(t)));
      }

      // Sort by reputation_score descending
      results.sort((a, b) => b.reputation_score - a.reputation_score);

      return results.slice(offset, offset + limit);
    }

    // Build Prisma where clause
    const where: Prisma.ProvidenceNodeWhereInput = {};

    if (params.status) {
      // Map status to Prisma filter
      if (params.status === "suspended") {
        where.revokedAt = { not: null };
      } else if (params.status === "active") {
        where.revokedAt = null;
      }
    }
    if (params.tier) {
      where.trustTier = nodeTierToPrisma(params.tier);
    }
    if (params.service_types) {
      const types = params.service_types.split(",");
      where.capabilities = { hasSome: types };
    }

    const rows = await db.providenceNode.findMany({
      where,
      orderBy: { stakeAmount: "desc" }, // Sort by stake as proxy for reputation
      skip: offset,
      take: limit,
    });

    return rows.map(prismaNodeToDto);
  },

  async getNode(id: string): Promise<AegisNode> {
    // In-memory fallback when DB unavailable
    if (!db) {
      const node = memoryNodes.get(id);
      if (node) return node;
      throw new NotFoundError("Aegis node", id);
    }

    const row = await db.providenceNode.findUnique({
      where: { id },
    });

    if (!row) {
      throw new NotFoundError("Aegis node", id);
    }

    return prismaNodeToDto(row);
  },

  async getSellerProfile(nodeId: string): Promise<SellerProfile> {
    const node = await this.getNode(nodeId);

    // Get all listings for this node
    const nodeListings = await this.listListings({ node_id: nodeId, limit: 1000 });

    // Calculate aggregate stats
    const listingCount = nodeListings.length;
    const totalJobsCompleted = nodeListings.reduce((sum, l) => sum + l.jobs_completed, 0);

    // Calculate weighted average rating
    const listingsWithRating = nodeListings.filter(
      (l) => l.average_rating !== null && l.jobs_completed > 0
    );
    let averageRating: number | null = null;
    if (listingsWithRating.length > 0) {
      const totalWeight = listingsWithRating.reduce((sum, l) => sum + l.jobs_completed, 0);
      if (totalWeight > 0) {
        const weightedSum = listingsWithRating.reduce(
          (sum, l) => sum + (l.average_rating ?? 0) * l.jobs_completed,
          0
        );
        averageRating = Math.round((weightedSum / totalWeight) * 10) / 10;
      }
    }

    return {
      node,
      listing_count: listingCount,
      jobs_completed: totalJobsCompleted,
      average_rating: averageRating,
    };
  },

  async registerNode(
    userId: string,
    input: {
      node_id?: string; // Aegis node ID (from local keypair)
      public_key?: string; // Ed25519 public key hex
      name: string;
      description?: string;
      tier: NodeTier;
      service_types: ServiceType[];
      supported_chains?: string[];
      max_concurrent_jobs?: number;
      operator_address?: string;
      attestation_uid?: string;
      contact_email?: string;
      webhook_url?: string;
    }
  ): Promise<AegisNode> {
    const id = input.node_id || `aegis-node-${Date.now()}`;
    const publicKey = input.public_key || `0x${"0".repeat(64)}`;
    const now = new Date();
    const nowIso = now.toISOString();

    // In-memory fallback when DB unavailable
    if (!db) {
      const existing = memoryNodes.get(id);
      if (existing) {
        throw new ConflictError(`Node with ID ${id} already registered`);
      }

      const node: AegisNode = {
        id,
        owner_id: userId,
        name: input.name,
        description: input.description ?? null,
        tier: input.tier,
        status: input.tier === "community" ? "active" : "pending",
        service_types: input.service_types,
        supported_chains: input.supported_chains ?? [],
        max_concurrent_jobs: input.max_concurrent_jobs ?? 10,
        active_jobs: 0,
        operator_address: input.operator_address ?? null,
        attestation_uid: input.attestation_uid ?? null,
        reputation_score: 50,
        jobs_completed: 0,
        contact_email: input.contact_email ?? null,
        webhook_url: input.webhook_url ?? null,
        created_at: nowIso,
        updated_at: nowIso,
      };

      memoryNodes.set(id, node);
      return node;
    }

    // Check if node already exists in DB
    const existing = await db.providenceNode.findUnique({ where: { id } });
    if (existing) {
      throw new ConflictError(`Node with ID ${id} already registered`);
    }

    // Also check by public key
    const existingByKey = await db.providenceNode.findUnique({ where: { publicKey } });
    if (existingByKey) {
      throw new ConflictError(`Node with public key ${publicKey} already registered`);
    }

    const row = await db.providenceNode.create({
      data: {
        id,
        ownerId: userId,
        publicKey,
        trustTier: nodeTierToPrisma(input.tier),
        capabilities: input.service_types,
        stakeAmount: null, // No stake on registration
      },
    });

    // Return a DTO with all the fields the API expects
    return {
      id: row.id,
      owner_id: row.ownerId,
      name: input.name, // Use input name since Prisma model doesn't have it
      description: input.description ?? null,
      tier: prismaTierToNodeTier(row.trustTier),
      status: input.tier === "community" ? "active" : "pending",
      service_types: input.service_types,
      supported_chains: input.supported_chains ?? [],
      max_concurrent_jobs: input.max_concurrent_jobs ?? 10,
      active_jobs: 0,
      operator_address: input.operator_address ?? null,
      attestation_uid: input.attestation_uid ?? null,
      reputation_score: 50,
      jobs_completed: 0,
      contact_email: input.contact_email ?? null,
      webhook_url: input.webhook_url ?? null,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    };
  },

  async updateNode(
    id: string,
    userId: string,
    input: Partial<{
      name: string;
      description: string;
      status: NodeStatus;
      service_types: ServiceType[];
      supported_chains: string[];
      max_concurrent_jobs: number;
      contact_email: string;
      webhook_url: string;
    }>
  ): Promise<AegisNode> {
    const node = await this.getNode(id);

    if (node.owner_id !== userId) {
      throw new ForbiddenError("You do not own this node");
    }

    // Status changes require additional validation
    if (input.status && input.status !== node.status) {
      if (input.status === "inactive" || (input.status === "active" && node.status === "inactive")) {
        // Allowed
      } else {
        throw new ForbiddenError("Invalid status transition");
      }
    }

    // In-memory fallback when DB unavailable
    if (!db) {
      const updated: AegisNode = {
        ...node,
        ...input,
        updated_at: new Date().toISOString(),
      };
      memoryNodes.set(id, updated);
      return updated;
    }

    // Build Prisma update data
    const updateData: Parameters<typeof db.providenceNode.update>[0]["data"] = {};

    if (input.service_types !== undefined) {
      updateData.capabilities = input.service_types;
    }
    if (input.status === "suspended") {
      updateData.revokedAt = new Date();
    } else if (input.status === "active" && node.status === "suspended") {
      updateData.revokedAt = null;
    }

    await db.providenceNode.update({
      where: { id },
      data: updateData,
    });

    // Return merged DTO (Prisma model doesn't have all fields)
    return {
      ...node,
      ...input,
      updated_at: new Date().toISOString(),
    };
  },
};
