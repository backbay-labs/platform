/**
 * Marketplace Types
 *
 * Types for the Cyntra marketplace - buying/selling templates,
 * companions, verifiers, assets, and prompt genomes.
 */

import type { StructureType, Color, Vec3 } from "../realm/types";
import type { PolicyEnvelope, ProofBadge, TrustTier } from "@/types";

// =============================================================================
// MARKETPLACE ITEMS
// =============================================================================

export type MarketplaceItemType =
  | "template"    // Workcell templates (pre-configured pipelines)
  | "companion"   // Realm companions (agent visualizations)
  | "verifier"    // Quality gate modules
  | "asset"       // 3D models, textures, materials
  | "genome";     // Prompt genomes (evolved prompts)

export type MarketplaceItemCategory =
  | "featured"
  | "popular"
  | "new"
  | "templates"
  | "companions"
  | "verifiers"
  | "assets"
  | "genomes";

export interface MarketplaceItemCreator {
  id: string;
  username: string;
  avatarUrl?: string;
  verified: boolean;
  totalSales: number;
  rating: number;
}

export interface MarketplaceItemStats {
  downloads: number;
  rating: number;
  reviewCount: number;
  favorites: number;
}

export interface MarketplaceItemPricing {
  /** Price in USD cents (e.g., 499 = $4.99) */
  priceUsdCents: number;
  /** Original price if on sale */
  originalPriceUsdCents?: number;
  /** Whether this is free */
  isFree: boolean;
  /** Creator's share percentage (e.g., 80) */
  creatorSharePercent: number;
}

/**
 * Manifest describing how to install an item into a Realm
 */
export interface RealmInstallManifest {
  /** Structure type to create when installed */
  structureType: StructureType;
  /** Default position offset from nexus */
  positionOffset: Vec3;
  /** Visual configuration */
  visual: {
    scale: number;
    glowIntensity: number;
    color: Color;
    emissiveColor: Color;
  };
  /** Additional data specific to item type */
  data: Record<string, unknown>;
}

export interface MarketplaceItem {
  id: string;
  type: MarketplaceItemType;
  name: string;
  description: string;
  shortDescription: string;

  creator: MarketplaceItemCreator;
  pricing: MarketplaceItemPricing;
  stats: MarketplaceItemStats;

  /** Preview assets */
  previewImageUrl: string;
  previewImages: string[];
  preview3dUrl?: string;

  /** How to install into Realm */
  realmManifest: RealmInstallManifest;

  /** Trust tier + policy envelope */
  trustTier: TrustTier;
  policyEnvelope: PolicyEnvelope;
  proof: ProofBadge;

  /** Categorization */
  tags: string[];
  category: MarketplaceItemCategory;

  /** Compatibility */
  compatibleWith: string[];
  requirements?: string[];

  /** Timestamps */
  createdAt: string;
  updatedAt: string;

  /** Whether current user owns this */
  owned?: boolean;
  /** Whether current user has favorited */
  favorited?: boolean;
}

// =============================================================================
// CART & CHECKOUT
// =============================================================================

export interface CartItem {
  item: MarketplaceItem;
  addedAt: string;
}

export interface Cart {
  items: CartItem[];
  subtotalCents: number;
  platformFeeCents: number;
  totalCents: number;
}

export type PaymentMethod = "stripe" | "usdc";

export interface CheckoutSession {
  id: string;
  cart: Cart;
  paymentMethod: PaymentMethod;
  status: "pending" | "processing" | "completed" | "failed";
  stripeClientSecret?: string;
  usdcPaymentAddress?: string;
  createdAt: string;
  expiresAt: string;
}

// =============================================================================
// PURCHASES
// =============================================================================

export interface Purchase {
  id: string;
  itemId: string;
  item: MarketplaceItem;
  buyerId: string;
  pricePaidCents: number;
  paymentMethod: PaymentMethod;
  transactionId: string;
  /** Optional EAS attestation hash for provenance */
  receiptHash?: string;
  /** Optional receipt ID (defaults to run ID in Cyntra receipts) */
  receiptId?: string;
  /** Optional run ID for provenance linking */
  runId?: string;
  /** When installed into Realm */
  installedAt?: string;
  /** Structure ID in Realm if installed */
  realmStructureId?: string;
  purchasedAt: string;
}

// =============================================================================
// REVIEWS
// =============================================================================

export interface Review {
  id: string;
  itemId: string;
  userId: string;
  username: string;
  rating: number; // 1-5
  title: string;
  content: string;
  helpful: number;
  verified: boolean; // Verified purchase
  createdAt: string;
}

// =============================================================================
// CREATOR PAYOUTS
// =============================================================================

export interface CreatorEarnings {
  periodStart: string;
  periodEnd: string;
  grossSalesCents: number;
  platformFeeCents: number;
  netPayoutCents: number;
  itemsSold: number;
  status: "pending" | "processing" | "completed";
}

// =============================================================================
// FILTERS & SEARCH
// =============================================================================

export interface MarketplaceFilters {
  type?: MarketplaceItemType;
  category?: MarketplaceItemCategory;
  trustTier?: TrustTier;
  priceMin?: number;
  priceMax?: number;
  rating?: number;
  tags?: string[];
  creatorId?: string;
  query?: string;
  sortBy?: "popular" | "newest" | "price_low" | "price_high" | "rating";
}

// =============================================================================
// UI STATE
// =============================================================================

export interface MarketplaceUIState {
  /** Current view */
  view: "browse" | "item" | "cart" | "checkout" | "purchases" | "creator";
  /** Selected item for detail view */
  selectedItemId: string | null;
  /** Filters */
  filters: MarketplaceFilters;
  /** Search query */
  searchQuery: string;
  /** Checkout modal open */
  checkoutOpen: boolean;
  /** Install animation playing */
  installingItemId: string | null;
}

// =============================================================================
// EVENTS
// =============================================================================

export type MarketplaceEvent =
  | { type: "item_purchased"; purchase: Purchase }
  | { type: "item_installed"; itemId: string; structureId: string }
  | { type: "checkout_started"; sessionId: string }
  | { type: "checkout_completed"; sessionId: string }
  | { type: "checkout_failed"; sessionId: string; error: string }
  | { type: "item_favorited"; itemId: string }
  | { type: "item_unfavorited"; itemId: string };
