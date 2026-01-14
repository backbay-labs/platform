/**
 * Marketplace Service
 *
 * API client for marketplace operations - browsing, purchasing,
 * installing items into Realm.
 */

import type {
  MarketplaceItem,
  MarketplaceItemType,
  MarketplaceFilters,
  Cart,
  CartItem,
  CheckoutSession,
  Purchase,
  Review,
  CreatorEarnings,
  PaymentMethod,
  RealmInstallManifest,
} from "./types";
import type { Structure, StructureType, Color } from "../realm/types";
import type { TrustTier } from "@/types";
import { buildProofBadge, getPolicyEnvelope } from "@/lib/trustPolicy";

// =============================================================================
// MOCK DATA
// =============================================================================

const PURCHASES_STORAGE_KEY = "cyntra.marketplace.purchases.v1";

const MOCK_CREATORS = [
  { id: "creator-1", username: "PixelForge", avatarUrl: undefined, verified: true, totalSales: 1247, rating: 4.8 },
  { id: "creator-2", username: "AgentSmith", avatarUrl: undefined, verified: true, totalSales: 892, rating: 4.9 },
  { id: "creator-3", username: "WorldBuilder", avatarUrl: undefined, verified: false, totalSales: 156, rating: 4.5 },
  { id: "creator-4", username: "PromptWizard", avatarUrl: undefined, verified: true, totalSales: 2341, rating: 4.7 },
];

function generateColor(h: number, s = 0.7, l = 0.5): Color {
  return { h, s, l };
}

function generateMockItem(
  id: string,
  type: MarketplaceItemType,
  name: string,
  priceCents: number,
  structureType: StructureType
): MarketplaceItem {
  const creator = MOCK_CREATORS[Math.floor(Math.random() * MOCK_CREATORS.length)];
  const hue = Math.random() * 360;
  const trustTier = resolveTrustTier(type);

  return {
    id,
    type,
    name,
    description: `A high-quality ${type} for your Cyntra workspace. ${name} provides powerful capabilities for ${type === "template" ? "pipeline automation" : type === "companion" ? "agent visualization" : type === "verifier" ? "quality assurance" : type === "asset" ? "3D rendering" : "prompt optimization"}.`,
    shortDescription: `Premium ${type} - ${name}`,
    creator,
    pricing: {
      priceUsdCents: priceCents,
      isFree: priceCents === 0,
      creatorSharePercent: type === "verifier" ? 85 : 80,
    },
    stats: {
      downloads: Math.floor(Math.random() * 5000) + 100,
      rating: 4 + Math.random(),
      reviewCount: Math.floor(Math.random() * 200) + 10,
      favorites: Math.floor(Math.random() * 1000) + 50,
    },
    previewImageUrl: `https://picsum.photos/seed/${id}/400/300`,
    previewImages: [
      `https://picsum.photos/seed/${id}-1/800/600`,
      `https://picsum.photos/seed/${id}-2/800/600`,
      `https://picsum.photos/seed/${id}-3/800/600`,
    ],
    realmManifest: {
      structureType,
      positionOffset: {
        x: (Math.random() - 0.5) * 10,
        y: 0,
        z: (Math.random() - 0.5) * 10,
      },
      visual: {
        scale: 0.8 + Math.random() * 0.4,
        glowIntensity: 0.5 + Math.random() * 0.5,
        color: generateColor(hue),
        emissiveColor: generateColor(hue, 0.9, 0.6),
      },
      data: {},
    },
    trustTier,
    policyEnvelope: getPolicyEnvelope(trustTier),
    proof: buildProofBadge(trustTier),
    tags: generateTags(type),
    category: type === "template" ? "templates" : type === "companion" ? "companions" : type === "verifier" ? "verifiers" : type === "asset" ? "assets" : "genomes",
    compatibleWith: ["cyntra-kernel", "realm-v1"],
    createdAt: new Date(Date.now() - Math.random() * 90 * 24 * 60 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000).toISOString(),
    owned: false,
    favorited: false,
  };
}

function resolveTrustTier(type: MarketplaceItemType): TrustTier {
  switch (type) {
    case "verifier":
      return "gold";
    case "template":
      return "silver";
    case "genome":
      return "silver";
    default:
      return "bronze";
  }
}

function normalizeItem(item: MarketplaceItem): MarketplaceItem {
  const trustTier = item.trustTier ?? resolveTrustTier(item.type);
  return {
    ...item,
    trustTier,
    policyEnvelope: item.policyEnvelope ?? getPolicyEnvelope(trustTier),
    proof: item.proof ?? buildProofBadge(trustTier),
  };
}

function generateTags(type: MarketplaceItemType): string[] {
  const baseTags: Record<MarketplaceItemType, string[]> = {
    template: ["automation", "pipeline", "workflow", "agent"],
    companion: ["visualization", "agent", "3d", "interactive"],
    verifier: ["quality", "testing", "validation", "gate"],
    asset: ["3d", "model", "texture", "material"],
    genome: ["prompt", "evolution", "optimization", "ai"],
  };
  return baseTags[type].slice(0, 2 + Math.floor(Math.random() * 2));
}

const MOCK_ITEMS: MarketplaceItem[] = [
  // Templates
  generateMockItem("tmpl-001", "template", "Document Processor Pro", 2499, "spire"),
  generateMockItem("tmpl-002", "template", "Code Review Pipeline", 1999, "spire"),
  generateMockItem("tmpl-003", "template", "3D Asset Generator", 4999, "spire"),
  generateMockItem("tmpl-004", "template", "Multi-Agent Orchestrator", 7999, "spire"),
  generateMockItem("tmpl-005", "template", "Data Extraction Suite", 3499, "spire"),

  // Companions
  generateMockItem("comp-001", "companion", "Phoenix Guardian", 1499, "beacon"),
  generateMockItem("comp-002", "companion", "Crystal Familiar", 999, "crystal"),
  generateMockItem("comp-003", "companion", "Shadow Walker", 1999, "beacon"),
  generateMockItem("comp-004", "companion", "Stellar Sprite", 1299, "beacon"),

  // Verifiers
  generateMockItem("verf-001", "verifier", "Security Audit Gate", 9999, "beacon"),
  generateMockItem("verf-002", "verifier", "Performance Validator", 4999, "beacon"),
  generateMockItem("verf-003", "verifier", "Style Compliance Check", 2999, "beacon"),
  generateMockItem("verf-004", "verifier", "API Contract Tester", 5999, "beacon"),

  // Assets
  generateMockItem("asst-001", "asset", "Gothic Architecture Pack", 1999, "monument"),
  generateMockItem("asst-002", "asset", "Crystal Formation Set", 1499, "crystal"),
  generateMockItem("asst-003", "asset", "Floating Island Kit", 2999, "garden"),
  generateMockItem("asst-004", "asset", "Energy Portal Effects", 999, "portal"),

  // Genomes
  generateMockItem("gene-001", "genome", "Code Optimizer v3", 499, "garden"),
  generateMockItem("gene-002", "genome", "Creative Writer Elite", 799, "garden"),
  generateMockItem("gene-003", "genome", "Debugger Supreme", 599, "garden"),
  generateMockItem("gene-004", "genome", "Architecture Planner", 899, "garden"),
];

function isStorageAvailable(): boolean {
  try {
    return typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

function hydratePurchaseItem(purchase: Purchase): Purchase {
  if (purchase.item && typeof purchase.item === "object") {
    return { ...purchase, item: normalizeItem(purchase.item) };
  }
  const matched = MOCK_ITEMS.find((item) => item.id === purchase.itemId);
  return matched ? { ...purchase, item: normalizeItem(matched) } : purchase;
}

// Add some featured items
MOCK_ITEMS[0].category = "featured";
MOCK_ITEMS[5].category = "featured";
MOCK_ITEMS[10].category = "featured";

// =============================================================================
// SERVICE IMPLEMENTATION
// =============================================================================

class MarketplaceService {
  private baseUrl = "/api/marketplace";
  private purchases: Purchase[] = [];
  private cart: Cart = { items: [], subtotalCents: 0, platformFeeCents: 0, totalCents: 0 };

  constructor() {
    this.purchases = this.loadPurchasesFromStorage();
  }

  private loadPurchasesFromStorage(): Purchase[] {
    if (!isStorageAvailable()) return [];
    try {
      const raw = localStorage.getItem(PURCHASES_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((item) => item && typeof item === "object" && typeof item.id === "string")
        .map((item) => hydratePurchaseItem(item as Purchase));
    } catch {
      return [];
    }
  }

  private persistPurchases(): void {
    if (!isStorageAvailable()) return;
    try {
      localStorage.setItem(PURCHASES_STORAGE_KEY, JSON.stringify(this.purchases));
    } catch {
      // Best-effort persistence.
    }
  }

  // ---------------------------------------------------------------------------
  // Browse & Search
  // ---------------------------------------------------------------------------

  async getItems(filters: MarketplaceFilters = {}): Promise<MarketplaceItem[]> {
    // Simulate API delay
    await this.delay(300);

    let items = [...MOCK_ITEMS];

    // Apply filters
    if (filters.type) {
      items = items.filter((i) => i.type === filters.type);
    }
    if (filters.category && filters.category !== "featured") {
      items = items.filter((i) => i.category === filters.category);
    }
    if (filters.category === "featured") {
      items = items.filter((i) => i.category === "featured");
    }
    if (filters.trustTier) {
      items = items.filter(
        (i) => (i.trustTier ?? resolveTrustTier(i.type)) === filters.trustTier
      );
    }
    if (filters.query) {
      const q = filters.query.toLowerCase();
      items = items.filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.description.toLowerCase().includes(q) ||
          i.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    if (filters.priceMin !== undefined) {
      items = items.filter((i) => i.pricing.priceUsdCents >= filters.priceMin!);
    }
    if (filters.priceMax !== undefined) {
      items = items.filter((i) => i.pricing.priceUsdCents <= filters.priceMax!);
    }
    if (filters.rating !== undefined) {
      items = items.filter((i) => i.stats.rating >= filters.rating!);
    }
    if (filters.tags && filters.tags.length > 0) {
      items = items.filter((i) =>
        filters.tags!.some((t) => i.tags.includes(t))
      );
    }

    // Apply sorting
    switch (filters.sortBy) {
      case "newest":
        items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        break;
      case "price_low":
        items.sort((a, b) => a.pricing.priceUsdCents - b.pricing.priceUsdCents);
        break;
      case "price_high":
        items.sort((a, b) => b.pricing.priceUsdCents - a.pricing.priceUsdCents);
        break;
      case "rating":
        items.sort((a, b) => b.stats.rating - a.stats.rating);
        break;
      case "popular":
      default:
        items.sort((a, b) => b.stats.downloads - a.stats.downloads);
        break;
    }

    // Mark owned items
    const ownedIds = new Set(this.purchases.map((p) => p.itemId));
    items = items.map((i) => ({
      ...i,
      owned: ownedIds.has(i.id),
    }));

    return items.map((item) => normalizeItem(item));
  }

  async getItem(id: string): Promise<MarketplaceItem | null> {
    await this.delay(200);
    const item = MOCK_ITEMS.find((i) => i.id === id);
    if (!item) return null;

    const owned = this.purchases.some((p) => p.itemId === id);
    return normalizeItem({ ...item, owned });
  }

  async getFeaturedItems(): Promise<MarketplaceItem[]> {
    return this.getItems({ category: "featured" });
  }

  async getCategories(): Promise<{ id: string; name: string; count: number }[]> {
    await this.delay(100);
    return [
      { id: "featured", name: "Featured", count: MOCK_ITEMS.filter((i) => i.category === "featured").length },
      { id: "templates", name: "Templates", count: MOCK_ITEMS.filter((i) => i.type === "template").length },
      { id: "companions", name: "Companions", count: MOCK_ITEMS.filter((i) => i.type === "companion").length },
      { id: "verifiers", name: "Verifiers", count: MOCK_ITEMS.filter((i) => i.type === "verifier").length },
      { id: "assets", name: "Assets", count: MOCK_ITEMS.filter((i) => i.type === "asset").length },
      { id: "genomes", name: "Genomes", count: MOCK_ITEMS.filter((i) => i.type === "genome").length },
    ];
  }

  // ---------------------------------------------------------------------------
  // Cart
  // ---------------------------------------------------------------------------

  getCart(): Cart {
    return this.cart;
  }

  async addToCart(itemId: string): Promise<Cart> {
    await this.delay(100);

    const item = MOCK_ITEMS.find((i) => i.id === itemId);
    if (!item) throw new Error("Item not found");

    // Check if already in cart
    if (this.cart.items.some((ci) => ci.item.id === itemId)) {
      return this.cart;
    }

    // Check if already owned
    if (this.purchases.some((p) => p.itemId === itemId)) {
      throw new Error("You already own this item");
    }

    const cartItem: CartItem = {
      item,
      addedAt: new Date().toISOString(),
    };

    this.cart.items.push(cartItem);
    this.recalculateCart();

    return this.cart;
  }

  async removeFromCart(itemId: string): Promise<Cart> {
    await this.delay(100);

    this.cart.items = this.cart.items.filter((ci) => ci.item.id !== itemId);
    this.recalculateCart();

    return this.cart;
  }

  async clearCart(): Promise<Cart> {
    await this.delay(100);

    this.cart = { items: [], subtotalCents: 0, platformFeeCents: 0, totalCents: 0 };
    return this.cart;
  }

  private recalculateCart(): void {
    const subtotal = this.cart.items.reduce((sum, ci) => sum + ci.item.pricing.priceUsdCents, 0);
    const platformFee = Math.round(subtotal * 0.20); // 20% platform fee (inverse of 80% creator share)

    this.cart.subtotalCents = subtotal;
    this.cart.platformFeeCents = platformFee;
    this.cart.totalCents = subtotal; // User pays subtotal, platform fee is deducted from creator share
  }

  // ---------------------------------------------------------------------------
  // Checkout
  // ---------------------------------------------------------------------------

  async createCheckoutSession(paymentMethod: PaymentMethod): Promise<CheckoutSession> {
    await this.delay(500);

    if (this.cart.items.length === 0) {
      throw new Error("Cart is empty");
    }

    const session: CheckoutSession = {
      id: `checkout-${Date.now()}`,
      cart: { ...this.cart },
      paymentMethod,
      status: "pending",
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(), // 30 min expiry
    };

    if (paymentMethod === "stripe") {
      // In real implementation, this would call Stripe API
      session.stripeClientSecret = `pi_mock_${Date.now()}_secret_mock`;
    } else {
      // USDC payment address (mock)
      session.usdcPaymentAddress = "0x1234...5678";
    }

    return session;
  }

  async completeCheckout(sessionId: string): Promise<Purchase[]> {
    await this.delay(1000);

    const now = new Date().toISOString();
    const newPurchases: Purchase[] = this.cart.items.map((ci) => ({
      id: `purchase-${Date.now()}-${ci.item.id}`,
      itemId: ci.item.id,
      item: ci.item,
      buyerId: "current-user",
      pricePaidCents: ci.item.pricing.priceUsdCents,
      paymentMethod: "stripe",
      transactionId: `txn-${Date.now()}`,
      receiptId:
        typeof ci.item.realmManifest.data === "object"
          ? (ci.item.realmManifest.data as { receiptId?: string }).receiptId
          : undefined,
      runId:
        typeof ci.item.realmManifest.data === "object"
          ? (ci.item.realmManifest.data as { runId?: string }).runId
          : undefined,
      purchasedAt: now,
    }));

    this.purchases.push(...newPurchases);
    this.persistPurchases();
    await this.clearCart();

    return newPurchases;
  }

  // ---------------------------------------------------------------------------
  // Purchases & Library
  // ---------------------------------------------------------------------------

  async getPurchases(): Promise<Purchase[]> {
    await this.delay(200);
    return [...this.purchases];
  }

  async getPurchase(id: string): Promise<Purchase | null> {
    await this.delay(100);
    return this.purchases.find((p) => p.id === id) || null;
  }

  // ---------------------------------------------------------------------------
  // Install to Realm
  // ---------------------------------------------------------------------------

  async installToRealm(purchaseId: string): Promise<{ structureId: string; manifest: RealmInstallManifest }> {
    await this.delay(500);

    const purchase = this.purchases.find((p) => p.id === purchaseId);
    if (!purchase) throw new Error("Purchase not found");

    if (purchase.installedAt) {
      throw new Error("Item already installed");
    }

    const structureId = `struct-${purchase.itemId}-${Date.now()}`;

    // Mark as installed
    purchase.installedAt = new Date().toISOString();
    purchase.realmStructureId = structureId;
    this.persistPurchases();

    return {
      structureId,
      manifest: purchase.item.realmManifest,
    };
  }

  // ---------------------------------------------------------------------------
  // Reviews
  // ---------------------------------------------------------------------------

  async getReviews(itemId: string): Promise<Review[]> {
    await this.delay(200);

    // Generate mock reviews
    const reviews: Review[] = Array.from({ length: 5 }, (_, i) => ({
      id: `review-${itemId}-${i}`,
      itemId,
      userId: `user-${i}`,
      username: ["CyberCreator", "DigitalNomad", "CodeArtist", "PixelPioneer", "DataDruid"][i],
      rating: 4 + Math.random(),
      title: ["Great purchase!", "Exactly what I needed", "Solid quality", "Recommended", "Works perfectly"][i],
      content: "This item exceeded my expectations. Integration was smooth and the quality is excellent.",
      helpful: Math.floor(Math.random() * 50),
      verified: Math.random() > 0.3,
      createdAt: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000).toISOString(),
    }));

    return reviews.sort((a, b) => b.helpful - a.helpful);
  }

  // ---------------------------------------------------------------------------
  // Favorites
  // ---------------------------------------------------------------------------

  async toggleFavorite(itemId: string): Promise<boolean> {
    await this.delay(100);

    const item = MOCK_ITEMS.find((i) => i.id === itemId);
    if (!item) throw new Error("Item not found");

    item.favorited = !item.favorited;
    return item.favorited;
  }

  async getFavorites(): Promise<MarketplaceItem[]> {
    await this.delay(200);
    return MOCK_ITEMS.filter((i) => i.favorited);
  }

  // ---------------------------------------------------------------------------
  // Creator Dashboard (future)
  // ---------------------------------------------------------------------------

  async getCreatorEarnings(): Promise<CreatorEarnings[]> {
    await this.delay(300);
    // Mock earnings data
    return [];
  }

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  formatPrice(cents: number): string {
    if (cents === 0) return "Free";
    return `$${(cents / 100).toFixed(2)}`;
  }
}

// Singleton instance
export const marketplaceService = new MarketplaceService();
