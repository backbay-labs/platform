import { ForbiddenError, NotFoundError, ConflictError } from "../../core/errors";
import { sha256Hex, canonicalize } from "../../core/canonical";
import { liveService } from "../live/live.service";
import { artifactsRepository } from "../artifacts/artifacts.repository";
import {
  listingsRepository,
  type Listing,
  type ListingType,
  type LicenseType,
  type ListingStatus,
  type VerificationTier,
  type CreateListingInput,
  type UpdateListingInput,
} from "./listings.repository";

// Stub data for development
const stubListings: Listing[] = [
  {
    id: "listing-001",
    seller_id: "user-demo",
    title: "Episode 1 Script - Pilot",
    description: "Complete screenplay for the pilot episode. Professional formatting, ready for production.",
    preview_uris: ["file://preview/ep1_preview.pdf"],
    listing_type: "asset",
    artifact_ids: ["art-001"],
    license_type: "commercial",
    license_terms: null,
    price_amount: 9900, // $99.00
    price_currency: "USD",
    creator_splits: [{ user_id: "user-demo", bps: 7000 }, { user_id: "user-writer-01", bps: 3000 }],
    agent_provider_bps: 500, // 5% to AI provider
    platform_bps: 250,
    resale_royalty_bps: 1000,
    provenance_summary: "AI-assisted writing with human editorial oversight",
    provenance_full_uri: null,
    receipt_hash: "0x1234567890abcdef",
    attestation_uid: "0xabcd1234",
    solana_pda: null,
    verification_tier: "L2",
    created_by: "ai_assisted",
    models_used: ["claude-3-opus", "canon-draft-v1"],
    reproducibility: "partial",
    safety_checks: [
      { check: "plagiarism", status: "passed", details: null },
      { check: "copyright", status: "passed", details: null },
    ],
    status: "active",
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
  },
];

export const listingsService = {
  async listListings(params: {
    seller_id?: string;
    listing_type?: ListingType;
    status?: ListingStatus;
    query?: string;
    limit?: number;
    offset?: number;
  }): Promise<Listing[]> {
    const listings = await listingsRepository.listListings({
      seller_id: params.seller_id,
      listing_type: params.listing_type,
      status: params.status,
      query: params.query,
      limit: params.limit ?? 50,
      offset: params.offset ?? 0,
    });

    // Return stub data if empty and no filters
    if (
      listings.length === 0 &&
      !params.seller_id &&
      !params.listing_type &&
      !params.status &&
      !params.query
    ) {
      return stubListings;
    }

    return listings;
  },

  async getListing(id: string): Promise<Listing> {
    const listing = await listingsRepository.getListing(id);

    if (!listing) {
      // Check stub data
      const stub = stubListings.find((l) => l.id === id);
      if (stub) return stub;
      throw new NotFoundError("Listing", id);
    }

    return listing;
  },

  async createListing(params: {
    user_id: string;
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
  }): Promise<Listing> {
    // Verify all artifacts exist and are mintable
    for (const artifactId of params.artifact_ids) {
      const artifact = await artifactsRepository.getArtifact(artifactId);
      if (!artifact) {
        throw new NotFoundError("Artifact", artifactId);
      }
      if (!artifact.mintable) {
        throw new ConflictError(`Artifact ${artifactId} is not mintable`);
      }
      if (artifact.minted_listing_id) {
        throw new ConflictError(`Artifact ${artifactId} is already minted`);
      }
    }

    // Validate creator splits sum to 10000 bps if provided
    if (params.creator_splits) {
      const totalBps = params.creator_splits.reduce((sum, s) => sum + s.bps, 0);
      if (totalBps !== 10000) {
        throw new ConflictError("Creator splits must sum to 10000 basis points (100%)");
      }
    }

    const listing = await listingsRepository.createListing({
      seller_id: params.user_id,
      title: params.title,
      description: params.description,
      preview_uris: params.preview_uris,
      listing_type: params.listing_type,
      artifact_ids: params.artifact_ids,
      license_type: params.license_type,
      license_terms: params.license_terms,
      price_amount: params.price_amount,
      price_currency: params.price_currency,
      creator_splits: params.creator_splits,
      agent_provider_bps: params.agent_provider_bps,
      resale_royalty_bps: params.resale_royalty_bps,
      provenance_summary: params.provenance_summary,
      verification_tier: params.verification_tier,
      created_by: params.created_by,
      models_used: params.models_used,
      reproducibility: params.reproducibility,
    });

    // Emit event
    await liveService.ingest({
      event_id: `EVT-listing-${listing.id}`,
      category: "MARKET",
      title: `LISTING CREATED: ${listing.title}`,
      severity: "info",
      timestamp: new Date().toISOString(),
      ref: { app: "creator", entity_type: "listing", entity_id: listing.id },
    });

    return listing;
  },

  async updateListing(id: string, userId: string, input: UpdateListingInput): Promise<Listing> {
    const listing = await listingsRepository.getListing(id);
    if (!listing) {
      throw new NotFoundError("Listing", id);
    }

    if (listing.seller_id !== userId) {
      throw new ForbiddenError("You are not the owner of this listing");
    }

    if (listing.status === "sold") {
      throw new ConflictError("Cannot update a sold listing");
    }

    const updated = await listingsRepository.updateListing(id, input);
    if (!updated) {
      throw new NotFoundError("Listing", id);
    }

    return updated;
  },

  async mintListing(
    id: string,
    userId: string,
    options: { storage_backend?: "backbay" | "ipfs"; verification_tier?: VerificationTier }
  ): Promise<Listing> {
    const listing = await listingsRepository.getListing(id);
    if (!listing) {
      throw new NotFoundError("Listing", id);
    }

    if (listing.seller_id !== userId) {
      throw new ForbiddenError("You are not the owner of this listing");
    }

    if (listing.status !== "draft") {
      throw new ConflictError("Only draft listings can be minted");
    }

    // Generate receipt hash from listing data
    const receiptData = {
      listing_id: listing.id,
      artifacts: listing.artifact_ids,
      seller: listing.seller_id,
      price: { amount: listing.price_amount, currency: listing.price_currency },
      license: listing.license_type,
      timestamp: new Date().toISOString(),
    };
    const receiptHash = sha256Hex(canonicalize(receiptData));

    // In a real implementation, this would:
    // 1. Upload artifacts to IPFS if storage_backend === "ipfs"
    // 2. Generate full provenance bundle
    // 3. Mint EAS attestation if verification_tier >= L2
    // 4. Register on Solana if verification_tier === L3

    const mintResult = {
      receipt_hash: receiptHash,
      attestation_uid: options.verification_tier === "L2" || options.verification_tier === "L3"
        ? `0x${receiptHash.slice(2, 18)}`
        : undefined,
      provenance_full_uri: options.storage_backend === "ipfs"
        ? `ipfs://Qm${receiptHash.slice(2, 48)}`
        : undefined,
    };

    const minted = await listingsRepository.setMintResult(id, mintResult);
    if (!minted) {
      throw new NotFoundError("Listing", id);
    }

    // Mark artifacts as minted
    for (const artifactId of listing.artifact_ids) {
      await artifactsRepository.setMintedListing(artifactId, id);
    }

    // Emit event
    await liveService.ingest({
      event_id: `EVT-mint-${id}`,
      category: "MARKET",
      title: `LISTING MINTED: ${listing.title}${mintResult.attestation_uid ? ` (${mintResult.attestation_uid})` : ""}`,
      severity: "info",
      timestamp: new Date().toISOString(),
      ref: { app: "creator", entity_type: "listing", entity_id: id },
    });

    return minted;
  },

  async purchaseListing(
    id: string,
    buyerId: string,
    payment: { payment_method: "crypto" | "fiat"; payment_reference?: string }
  ): Promise<{ listing: Listing; receipt: unknown }> {
    const listing = await listingsRepository.getListing(id);
    if (!listing) {
      throw new NotFoundError("Listing", id);
    }

    if (listing.status !== "active") {
      throw new ConflictError("Listing is not available for purchase");
    }

    if (listing.seller_id === buyerId) {
      throw new ConflictError("You cannot purchase your own listing");
    }

    // In a real implementation, this would:
    // 1. Process payment
    // 2. Distribute royalties according to creator_splits
    // 3. Transfer artifact access
    // 4. Update listing status

    // Mark as sold for exclusive listings
    if (listing.license_type === "exclusive") {
      await listingsRepository.updateListing(id, { status: "sold" });
    }

    // Generate purchase receipt
    const purchaseReceipt = {
      listing_id: listing.id,
      buyer_id: buyerId,
      price: { amount: listing.price_amount, currency: listing.price_currency },
      payment_method: payment.payment_method,
      payment_reference: payment.payment_reference,
      timestamp: new Date().toISOString(),
    };

    // Emit event
    await liveService.ingest({
      event_id: `EVT-purchase-${id}`,
      category: "MARKET",
      title: `LISTING PURCHASED: ${listing.title} by ${buyerId}`,
      severity: "info",
      timestamp: new Date().toISOString(),
      ref: { app: "creator", entity_type: "listing", entity_id: id },
    });

    const updatedListing = await listingsRepository.getListing(id);
    return {
      listing: updatedListing ?? listing,
      receipt: purchaseReceipt,
    };
  },

  async delistListing(id: string, userId: string): Promise<Listing> {
    const listing = await listingsRepository.getListing(id);
    if (!listing) {
      throw new NotFoundError("Listing", id);
    }

    if (listing.seller_id !== userId) {
      throw new ForbiddenError("You are not the owner of this listing");
    }

    if (listing.status === "sold") {
      throw new ConflictError("Cannot delist a sold listing");
    }

    const updated = await listingsRepository.updateListing(id, { status: "delisted" });
    if (!updated) {
      throw new NotFoundError("Listing", id);
    }

    return updated;
  },
};
