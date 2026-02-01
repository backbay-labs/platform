/**
 * Marketplace Feature - Digital asset marketplace for Cyntra
 *
 * Provides a marketplace for templates, companions, verifiers, assets, and genomes
 * that can be purchased and installed into the user's Realm.
 */

// Context & Provider
export { MarketplaceProvider, useMarketplace } from "./MarketplaceContext";

// Hooks
export { useRealmInstall } from "./useRealmInstall";

// Components
export { MarketplaceView } from "./components/MarketplaceView";
export { MarketplaceItemCard } from "./components/MarketplaceItemCard";
export { MarketplaceItemDetail } from "./components/MarketplaceItemDetail";
export { CheckoutModal } from "./components/CheckoutModal";
export { PurchasesView } from "./components/PurchasesView";
export { MarketDeskView } from "./components/MarketDeskView";

// Types
export type {
  MarketplaceItem,
  MarketplaceItemType,
  MarketplaceItemPricing,
  MarketplaceItemCategory,
  MarketplaceFilters,
  MarketplaceItemCreator,
  Cart,
  CartItem,
  Purchase,
  CheckoutSession,
  PaymentMethod,
  RealmInstallManifest,
  MarketplaceUIState,
} from "./types";

// Service
export { marketplaceService } from "./marketplaceService";
