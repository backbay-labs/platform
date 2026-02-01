/**
 * MarketplaceView - Main marketplace browse and shop view
 *
 * Features Aceternity UI-inspired effects:
 * - Animated gradient background that follows cursor
 * - 3D card effects with spotlight
 * - Smooth micro-interactions
 */

import { useState, useCallback, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useMarketplace } from "../MarketplaceContext";
import { MarketplaceItemCard } from "./MarketplaceItemCard";
import { MarketplaceItemDetail } from "./MarketplaceItemDetail";
import { CheckoutModal } from "./CheckoutModal";
import { PurchasesView } from "./PurchasesView";
import type { MarketplaceItemCategory, MarketplaceFilters } from "../types";
import { TRUST_TIER_LABELS, TRUST_TIER_ORDER } from "@/lib/trustPolicy";

import "../marketplace.css";

const CATEGORIES: { id: MarketplaceItemCategory; label: string }[] = [
  { id: "featured", label: "Featured" },
  { id: "templates", label: "Templates" },
  { id: "companions", label: "Companions" },
  { id: "verifiers", label: "Verifiers" },
  { id: "assets", label: "Assets" },
  { id: "genomes", label: "Genomes" },
];

const SORT_OPTIONS: { value: MarketplaceFilters["sortBy"]; label: string }[] = [
  { value: "popular", label: "Popular" },
  { value: "newest", label: "Newest" },
  { value: "rating", label: "Top Rated" },
  { value: "price_low", label: "Price: Low to High" },
  { value: "price_high", label: "Price: High to Low" },
];

const TRUST_TIER_OPTIONS = [
  { value: "all", label: "All Tiers" },
  ...TRUST_TIER_ORDER.map((tier) => ({
    value: tier,
    label: TRUST_TIER_LABELS[tier],
  })),
];

export function MarketplaceView() {
  const navigate = useNavigate();
  const {
    state,
    selectItem,
    setFilters,
    search,
    openCheckout,
    closeCheckout,
    setView,
    formatPrice,
  } = useMarketplace();

  const [searchInput, setSearchInput] = useState("");
  const [activeCategory, setActiveCategory] = useState<MarketplaceItemCategory>("featured");
  const viewRef = useRef<HTMLDivElement>(null);

  const { items, featuredItems, selectedItem, cart, ui, loading } = state;

  // Track mouse position for background gradient spotlight
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!viewRef.current) return;
    const rect = viewRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    viewRef.current.style.setProperty("--mouse-x", `${x}%`);
    viewRef.current.style.setProperty("--mouse-y", `${y}%`);
  }, []);

  // Handle search
  const handleSearch = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      search(searchInput);
    },
    [search, searchInput]
  );

  // Handle category change
  const handleCategoryChange = useCallback(
    (category: MarketplaceItemCategory) => {
      setActiveCategory(category);
      if (category === "featured") {
        setFilters({ category: "featured", type: undefined });
      } else {
        const typeMap: Record<string, string> = {
          templates: "template",
          companions: "companion",
          verifiers: "verifier",
          assets: "asset",
          genomes: "genome",
        };
        setFilters({
          category,
          type: typeMap[category] as MarketplaceFilters["type"],
        });
      }
    },
    [setFilters]
  );

  // Handle sort change
  const handleSortChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      setFilters({ sortBy: e.target.value as MarketplaceFilters["sortBy"] });
    },
    [setFilters]
  );

  const handleTierChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      const value = e.target.value;
      setFilters({
        trustTier: value === "all" ? undefined : (value as MarketplaceFilters["trustTier"]),
      });
    },
    [setFilters]
  );

  // Handle item selection
  const handleSelectItem = useCallback(
    (id: string) => {
      selectItem(id);
    },
    [selectItem]
  );

  // Handle checkout completion
  const handleCheckoutComplete = useCallback(() => {
    closeCheckout();
    setView("purchases");
  }, [closeCheckout, setView]);

  const handleOpenDesk = useCallback(() => {
    navigate("/marketplace/desk");
  }, [navigate]);

  // Render item detail view
  if (ui.view === "item" && selectedItem) {
    return (
      <>
        <MarketplaceItemDetail
          item={selectedItem}
          onBack={() => selectItem(null)}
        />
        {ui.checkoutOpen && (
          <CheckoutModal onClose={closeCheckout} onComplete={handleCheckoutComplete} />
        )}
      </>
    );
  }

  // Render purchases view
  if (ui.view === "purchases") {
    return (
      <>
        <PurchasesView onBack={() => setView("browse")} />
        {ui.checkoutOpen && (
          <CheckoutModal onClose={closeCheckout} onComplete={handleCheckoutComplete} />
        )}
      </>
    );
  }

  // Main browse view
  return (
    <div
      ref={viewRef}
      className="marketplace-view"
      onMouseMove={handleMouseMove}
    >
      {/* Header */}
      <header className="marketplace-header">
        <div className="header-left">
          <h1>Syndicate</h1>
          <p className="subtitle">Exchange network for templates, companions, and assets</p>
        </div>
        <div className="header-right">
          <button className="purchases-btn" onClick={handleOpenDesk}>
            Market Desk
          </button>
          <button
            className="purchases-btn"
            onClick={() => setView("purchases")}
          >
            My Purchases
          </button>
          <button
            className="cart-btn"
            onClick={openCheckout}
            data-count={cart.items.length > 0 ? cart.items.length : undefined}
          >
            Cart {cart.items.length > 0 && `(${cart.items.length})`}
          </button>
        </div>
      </header>

      {/* Search and Filters */}
      <div className="marketplace-toolbar">
        <form className="search-form" onSubmit={handleSearch}>
          <input
            type="text"
            className="search-input"
            placeholder="Search the syndicate..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <button type="submit" className="search-btn">
            Search
          </button>
        </form>
        <div className="toolbar-right">
          <select
            className="sort-select"
            value={ui.filters.trustTier ?? "all"}
            onChange={handleTierChange}
          >
            {TRUST_TIER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <select
            className="sort-select"
            value={ui.filters.sortBy || "popular"}
            onChange={handleSortChange}
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Categories */}
      <nav className="marketplace-categories">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            className={`category-btn ${activeCategory === cat.id ? "active" : ""}`}
            onClick={() => handleCategoryChange(cat.id)}
          >
            {cat.label}
          </button>
        ))}
      </nav>

      {/* Featured Section (only on featured tab) */}
      {activeCategory === "featured" && featuredItems.length > 0 && (
        <section className="marketplace-section featured-section">
          <h2>Featured</h2>
          <div className="featured-grid">
            {featuredItems.slice(0, 3).map((item) => (
              <MarketplaceItemCard
                key={item.id}
                item={item}
                variant="featured"
                onSelect={handleSelectItem}
              />
            ))}
          </div>
        </section>
      )}

      {/* Items Grid */}
      <section className="marketplace-section">
        {activeCategory !== "featured" && (
          <h2>{CATEGORIES.find((c) => c.id === activeCategory)?.label}</h2>
        )}
        {activeCategory === "featured" && <h2>All Items</h2>}

        {loading.items ? (
          <div className="loading-state">
            <div className="spinner"></div>
            <p>Loading items...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="empty-state">
            <p>No items found</p>
            {ui.searchQuery && (
              <button onClick={() => search("")}>Clear search</button>
            )}
          </div>
        ) : (
          <div className="items-grid">
            {items.map((item) => (
              <MarketplaceItemCard
                key={item.id}
                item={item}
                variant="grid"
                onSelect={handleSelectItem}
              />
            ))}
          </div>
        )}
      </section>

      {/* Checkout Modal */}
      {ui.checkoutOpen && (
        <CheckoutModal onClose={closeCheckout} onComplete={handleCheckoutComplete} />
      )}
    </div>
  );
}
