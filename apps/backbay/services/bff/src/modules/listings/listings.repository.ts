import { db } from "../../core/db";
import { randomUUID } from "crypto";
import { Prisma } from "../../generated/prisma/client";

function toNullableJson(
  value: Record<string, unknown> | null | undefined
): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | undefined {
  if (value === undefined) return undefined;
  if (value === null) return Prisma.JsonNull;
  return value as Prisma.InputJsonValue;
}

function toJsonValue(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

function asSafetyChecks(value: unknown): SafetyCheck[] {
  return Array.isArray(value) ? (value as SafetyCheck[]) : [];
}

export type ListingType = "asset" | "blueprint" | "service" | "bundle";
export type LicenseType = "personal" | "commercial" | "commercial_resale" | "exclusive" | "custom";
export type ListingStatus = "draft" | "pending_review" | "active" | "sold" | "delisted";
export type VerificationTier = "L0" | "L1" | "L2" | "L3";
export type SafetyCheckStatus = "passed" | "warning" | "failed";

export interface Listing {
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

  // Royalties
  creator_splits: Array<{ user_id: string; bps: number }>;
  agent_provider_bps: number;
  platform_bps: number;
  resale_royalty_bps: number;

  // Provenance
  provenance_summary: string | null;
  provenance_full_uri: string | null;
  receipt_hash: string | null;
  attestation_uid: string | null;
  solana_pda: string | null;
  verification_tier: VerificationTier;

  // Trust card
  created_by: string;
  models_used: string[];
  reproducibility: string | null;
  safety_checks: SafetyCheck[];

  // Status
  status: ListingStatus;
  created_at: string;
  updated_at: string;
}

export interface SafetyCheck {
  check: "malware" | "plagiarism" | "copyright" | "secrets";
  status: SafetyCheckStatus;
  details: string | null;
}

export interface CreateListingInput {
  seller_id: string;
  title: string;
  description: string;
  preview_uris?: string[];
  listing_type: ListingType;
  artifact_ids: string[];
  license_type: LicenseType;
  license_terms?: Record<string, unknown>;
  price_amount: number;
  price_currency: string;
  creator_splits?: Array<{ user_id: string; bps: number }>;
  agent_provider_bps?: number;
  resale_royalty_bps?: number;
  provenance_summary?: string;
  verification_tier?: VerificationTier;
  created_by?: string;
  models_used?: string[];
  reproducibility?: string;
}

export interface UpdateListingInput {
  title?: string;
  description?: string;
  preview_uris?: string[];
  price_amount?: number;
  price_currency?: string;
  status?: ListingStatus;
}

export interface MintResult {
  receipt_hash: string;
  attestation_uid?: string;
  provenance_full_uri?: string;
}

function toIso(date: Date): string {
  return date.toISOString();
}

const memoryListings = new Map<string, Listing>();
const memoryListingArtifacts = new Map<string, string[]>(); // listingId -> artifactIds

export const listingsRepository = {
  async listListings(params: {
    seller_id?: string;
    listing_type?: ListingType;
    status?: ListingStatus;
    query?: string;
    limit: number;
    offset: number;
  }): Promise<Listing[]> {
    const normalizedQuery = params.query?.trim().toLowerCase();

    if (!db) {
      return Array.from(memoryListings.values())
        .filter((l) => (params.seller_id ? l.seller_id === params.seller_id : true))
        .filter((l) => (params.listing_type ? l.listing_type === params.listing_type : true))
        .filter((l) => (params.status ? l.status === params.status : true))
        .filter((l) =>
          normalizedQuery
            ? l.title.toLowerCase().includes(normalizedQuery) ||
              l.description.toLowerCase().includes(normalizedQuery)
            : true
        )
        .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
        .slice(params.offset, params.offset + params.limit);
    }

    const where: Prisma.ListingWhereInput = {
      ...(params.seller_id ? { sellerId: params.seller_id } : {}),
      ...(params.listing_type ? { listingType: params.listing_type } : {}),
      ...(params.status ? { status: params.status } : {}),
    };

    if (normalizedQuery) {
      where.OR = [
        { title: { contains: normalizedQuery, mode: "insensitive" } },
        { description: { contains: normalizedQuery, mode: "insensitive" } },
      ];
    }

    const rows = await db.listing.findMany({
      where,
      include: {
        artifacts: { select: { artifactId: true } },
      },
      orderBy: { updatedAt: "desc" },
      skip: params.offset,
      take: params.limit,
    });

    return rows.map((row) => ({
      id: row.id,
      seller_id: row.sellerId,
      title: row.title,
      description: row.description,
      preview_uris: row.previewUris,
      listing_type: row.listingType,
      artifact_ids: row.artifacts.map((a) => a.artifactId),
      license_type: row.licenseType,
      license_terms: row.licenseTerms as Record<string, unknown> | null,
      price_amount: Number(row.priceAmount),
      price_currency: row.priceCurrency,
      creator_splits: row.creatorSplits as Array<{ user_id: string; bps: number }>,
      agent_provider_bps: row.agentProviderBps,
      platform_bps: row.platformBps,
      resale_royalty_bps: row.resaleRoyaltyBps,
      provenance_summary: row.provenanceSummary,
      provenance_full_uri: row.provenanceFullUri,
      receipt_hash: row.receiptHash,
      attestation_uid: row.attestationUid,
      solana_pda: row.solanaPda,
      verification_tier: row.verificationTier,
      created_by: row.createdBy,
      models_used: row.modelsUsed,
      reproducibility: row.reproducibility,
      safety_checks: asSafetyChecks(row.safetyChecks),
      status: row.status,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    }));
  },

  async getListing(id: string): Promise<Listing | null> {
    if (!db) {
      return memoryListings.get(id) ?? null;
    }

    const row = await db.listing.findUnique({
      where: { id },
      include: {
        artifacts: { select: { artifactId: true } },
      },
    });

    if (!row) return null;

    const artifactIds = (row as typeof row & { artifacts: { artifactId: string }[] }).artifacts ?? [];
    return {
      id: row.id,
      seller_id: row.sellerId,
      title: row.title,
      description: row.description,
      preview_uris: row.previewUris,
      listing_type: row.listingType,
      artifact_ids: artifactIds.map((a) => a.artifactId),
      license_type: row.licenseType,
      license_terms: row.licenseTerms as Record<string, unknown> | null,
      price_amount: Number(row.priceAmount),
      price_currency: row.priceCurrency,
      creator_splits: row.creatorSplits as Array<{ user_id: string; bps: number }>,
      agent_provider_bps: row.agentProviderBps,
      platform_bps: row.platformBps,
      resale_royalty_bps: row.resaleRoyaltyBps,
      provenance_summary: row.provenanceSummary,
      provenance_full_uri: row.provenanceFullUri,
      receipt_hash: row.receiptHash,
      attestation_uid: row.attestationUid,
      solana_pda: row.solanaPda,
      verification_tier: row.verificationTier,
      created_by: row.createdBy,
      models_used: row.modelsUsed,
      reproducibility: row.reproducibility,
      safety_checks: asSafetyChecks(row.safetyChecks),
      status: row.status,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    };
  },

  async createListing(input: CreateListingInput): Promise<Listing> {
    const id = randomUUID();
    const now = new Date();

    if (!db) {
      const listing: Listing = {
        id,
        seller_id: input.seller_id,
        title: input.title,
        description: input.description,
        preview_uris: input.preview_uris ?? [],
        listing_type: input.listing_type,
        artifact_ids: input.artifact_ids,
        license_type: input.license_type,
        license_terms: input.license_terms ?? null,
        price_amount: input.price_amount,
        price_currency: input.price_currency,
        creator_splits: input.creator_splits ?? [{ user_id: input.seller_id, bps: 10000 }],
        agent_provider_bps: input.agent_provider_bps ?? 0,
        platform_bps: 250, // 2.5% platform fee
        resale_royalty_bps: input.resale_royalty_bps ?? 0,
        provenance_summary: input.provenance_summary ?? null,
        provenance_full_uri: null,
        receipt_hash: null,
        attestation_uid: null,
        solana_pda: null,
        verification_tier: input.verification_tier ?? "L0",
        created_by: input.created_by ?? "human",
        models_used: input.models_used ?? [],
        reproducibility: input.reproducibility ?? null,
        safety_checks: [],
        status: "draft",
        created_at: toIso(now),
        updated_at: toIso(now),
      };
      memoryListings.set(id, listing);
      memoryListingArtifacts.set(id, input.artifact_ids);
      return listing;
    }

    const row = await db.listing.create({
      data: {
        id,
        sellerId: input.seller_id,
        title: input.title,
        description: input.description,
        previewUris: input.preview_uris ?? [],
        listingType: input.listing_type,
        licenseType: input.license_type,
        licenseTerms: toNullableJson(input.license_terms ?? null),
        priceAmount: BigInt(input.price_amount),
        priceCurrency: input.price_currency,
        creatorSplits: toJsonValue(input.creator_splits ?? [{ user_id: input.seller_id, bps: 10000 }]),
        agentProviderBps: input.agent_provider_bps ?? 0,
        platformBps: 250,
        resaleRoyaltyBps: input.resale_royalty_bps ?? 0,
        provenanceSummary: input.provenance_summary ?? null,
        verificationTier: input.verification_tier ?? "L0",
        createdBy: input.created_by ?? "human",
        modelsUsed: input.models_used ?? [],
        reproducibility: input.reproducibility ?? null,
        status: "draft",
        artifacts: {
          create: input.artifact_ids.map((artifactId) => ({ artifactId })),
        },
      },
      include: {
        artifacts: { select: { artifactId: true } },
      },
    });

    const artifactIds = (row as typeof row & { artifacts: { artifactId: string }[] }).artifacts ?? [];
    return {
      id: row.id,
      seller_id: row.sellerId,
      title: row.title,
      description: row.description,
      preview_uris: row.previewUris,
      listing_type: row.listingType,
      artifact_ids: artifactIds.map((a) => a.artifactId),
      license_type: row.licenseType,
      license_terms: row.licenseTerms as Record<string, unknown> | null,
      price_amount: Number(row.priceAmount),
      price_currency: row.priceCurrency,
      creator_splits: row.creatorSplits as Array<{ user_id: string; bps: number }>,
      agent_provider_bps: row.agentProviderBps,
      platform_bps: row.platformBps,
      resale_royalty_bps: row.resaleRoyaltyBps,
      provenance_summary: row.provenanceSummary,
      provenance_full_uri: row.provenanceFullUri,
      receipt_hash: row.receiptHash,
      attestation_uid: row.attestationUid,
      solana_pda: row.solanaPda,
      verification_tier: row.verificationTier,
      created_by: row.createdBy,
      models_used: row.modelsUsed,
      reproducibility: row.reproducibility,
      safety_checks: asSafetyChecks(row.safetyChecks),
      status: row.status,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    };
  },

  async updateListing(id: string, input: UpdateListingInput): Promise<Listing | null> {
    if (!db) {
      const current = memoryListings.get(id);
      if (!current) return null;

      const updated: Listing = {
        ...current,
        title: input.title ?? current.title,
        description: input.description ?? current.description,
        preview_uris: input.preview_uris ?? current.preview_uris,
        price_amount: input.price_amount ?? current.price_amount,
        price_currency: input.price_currency ?? current.price_currency,
        status: input.status ?? current.status,
        updated_at: toIso(new Date()),
      };
      memoryListings.set(id, updated);
      return updated;
    }

    const row = await db.listing.update({
      where: { id },
      data: {
        title: input.title,
        description: input.description,
        previewUris: input.preview_uris,
        priceAmount: input.price_amount !== undefined ? BigInt(input.price_amount) : undefined,
        priceCurrency: input.price_currency,
        status: input.status,
      },
      include: {
        artifacts: { select: { artifactId: true } },
      },
    });

    const artifactIds = (row as typeof row & { artifacts: { artifactId: string }[] }).artifacts ?? [];
    return {
      id: row.id,
      seller_id: row.sellerId,
      title: row.title,
      description: row.description,
      preview_uris: row.previewUris,
      listing_type: row.listingType,
      artifact_ids: artifactIds.map((a) => a.artifactId),
      license_type: row.licenseType,
      license_terms: row.licenseTerms as Record<string, unknown> | null,
      price_amount: Number(row.priceAmount),
      price_currency: row.priceCurrency,
      creator_splits: row.creatorSplits as Array<{ user_id: string; bps: number }>,
      agent_provider_bps: row.agentProviderBps,
      platform_bps: row.platformBps,
      resale_royalty_bps: row.resaleRoyaltyBps,
      provenance_summary: row.provenanceSummary,
      provenance_full_uri: row.provenanceFullUri,
      receipt_hash: row.receiptHash,
      attestation_uid: row.attestationUid,
      solana_pda: row.solanaPda,
      verification_tier: row.verificationTier,
      created_by: row.createdBy,
      models_used: row.modelsUsed,
      reproducibility: row.reproducibility,
      safety_checks: asSafetyChecks(row.safetyChecks),
      status: row.status,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    };
  },

  async setMintResult(id: string, result: MintResult): Promise<Listing | null> {
    if (!db) {
      const current = memoryListings.get(id);
      if (!current) return null;

      const updated: Listing = {
        ...current,
        receipt_hash: result.receipt_hash,
        attestation_uid: result.attestation_uid ?? null,
        provenance_full_uri: result.provenance_full_uri ?? null,
        status: "active",
        updated_at: toIso(new Date()),
      };
      memoryListings.set(id, updated);
      return updated;
    }

    const row = await db.listing.update({
      where: { id },
      data: {
        receiptHash: result.receipt_hash,
        attestationUid: result.attestation_uid,
        provenanceFullUri: result.provenance_full_uri,
        status: "active",
      },
      include: {
        artifacts: { select: { artifactId: true } },
      },
    });

    const artifactIds = (row as typeof row & { artifacts: { artifactId: string }[] }).artifacts ?? [];
    return {
      id: row.id,
      seller_id: row.sellerId,
      title: row.title,
      description: row.description,
      preview_uris: row.previewUris,
      listing_type: row.listingType,
      artifact_ids: artifactIds.map((a) => a.artifactId),
      license_type: row.licenseType,
      license_terms: row.licenseTerms as Record<string, unknown> | null,
      price_amount: Number(row.priceAmount),
      price_currency: row.priceCurrency,
      creator_splits: row.creatorSplits as Array<{ user_id: string; bps: number }>,
      agent_provider_bps: row.agentProviderBps,
      platform_bps: row.platformBps,
      resale_royalty_bps: row.resaleRoyaltyBps,
      provenance_summary: row.provenanceSummary,
      provenance_full_uri: row.provenanceFullUri,
      receipt_hash: row.receiptHash,
      attestation_uid: row.attestationUid,
      solana_pda: row.solanaPda,
      verification_tier: row.verificationTier,
      created_by: row.createdBy,
      models_used: row.modelsUsed,
      reproducibility: row.reproducibility,
      safety_checks: asSafetyChecks(row.safetyChecks),
      status: row.status,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    };
  },
};
