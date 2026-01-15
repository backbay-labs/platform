/**
 * MarketplaceItemCard - Card component for marketplace items
 *
 * Features Aceternity UI-inspired effects:
 * - 3D tilt on hover (perspective transform)
 * - Spotlight effect following cursor
 * - Smooth transitions and micro-interactions
 */

import { memo, useRef, useCallback } from "react";
import type { MarketplaceItem } from "../types";
import { useMarketplace } from "../MarketplaceContext";
import { TRUST_TIER_LABELS } from "@/lib/trustPolicy";

interface MarketplaceItemCardProps {
  item: MarketplaceItem;
  variant?: "grid" | "list" | "featured";
  onSelect?: (id: string) => void;
}

export const MarketplaceItemCard = memo(function MarketplaceItemCard({
  item,
  variant = "grid",
  onSelect,
}: MarketplaceItemCardProps) {
  const { addToCart, formatPrice, state } = useMarketplace();
  const cardRef = useRef<HTMLDivElement>(null);

  const isInCart = state.cart.items.some((ci) => ci.item.id === item.id);
  const isLoading = state.loading.cart;

  // 3D tilt and spotlight effect on mouse move
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;

    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    // Calculate rotation (max 8 degrees)
    const rotateX = ((y - centerY) / centerY) * -8;
    const rotateY = ((x - centerX) / centerX) * 8;

    // Update CSS custom properties for tilt
    cardRef.current.style.setProperty("--card-rotate-x", `${rotateX}deg`);
    cardRef.current.style.setProperty("--card-rotate-y", `${rotateY}deg`);

    // Spotlight position (percentage)
    const spotlightX = (x / rect.width) * 100;
    const spotlightY = (y / rect.height) * 100;
    cardRef.current.style.setProperty("--spotlight-x", `${spotlightX}%`);
    cardRef.current.style.setProperty("--spotlight-y", `${spotlightY}%`);
    cardRef.current.style.setProperty("--spotlight-opacity", "0.15");
  }, []);

  // Reset transform on mouse leave
  const handleMouseLeave = useCallback(() => {
    if (!cardRef.current) return;
    cardRef.current.style.setProperty("--card-rotate-x", "0deg");
    cardRef.current.style.setProperty("--card-rotate-y", "0deg");
    cardRef.current.style.setProperty("--spotlight-opacity", "0");
  }, []);

  const handleAddToCart = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!item.owned && !isInCart) {
      await addToCart(item.id);
    }
  };

  const handleSelect = () => {
    onSelect?.(item.id);
  };

  const typeIcons: Record<string, string> = {
    template: "T",
    companion: "C",
    verifier: "V",
    asset: "A",
    genome: "G",
  };

  const typeColors: Record<string, string> = {
    template: "var(--color-accent-primary)",
    companion: "var(--color-signal-info)",
    verifier: "var(--color-signal-success)",
    asset: "var(--color-signal-warning)",
    genome: "var(--color-agent-opus)",
  };

  if (variant === "featured") {
    return (
      <div
        ref={cardRef}
        className="marketplace-item-card featured"
        onClick={handleSelect}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <div className="card-image-container">
          <img src={item.previewImageUrl} alt={item.name} className="card-image" />
          <div className="card-overlay">
            <span
              className="item-type-badge"
              style={{ backgroundColor: typeColors[item.type] }}
            >
              {item.type}
            </span>
            <span className={`trust-tier-badge ${item.trustTier}`}>
              {TRUST_TIER_LABELS[item.trustTier]}
            </span>
            {item.owned && <span className="owned-badge">Owned</span>}
          </div>
        </div>
        <div className="card-content">
          <h3 className="card-title">{item.name}</h3>
          <p className="card-description">{item.shortDescription}</p>
          <div className="card-meta">
            <div className="creator-info">
              <span className="creator-name">{item.creator.username}</span>
              {item.creator.verified && <span className="verified-badge" title="Verified">+</span>}
            </div>
            <div className="item-stats">
              <span className="rating">
                {item.stats.rating.toFixed(1)}
              </span>
              <span className="downloads">{formatDownloads(item.stats.downloads)}</span>
            </div>
          </div>
          <div className="card-footer">
            <span className="price">{formatPrice(item.pricing.priceUsdCents)}</span>
            {!item.owned && (
              <button
                className={`add-to-cart-btn ${isInCart ? "in-cart" : ""}`}
                onClick={handleAddToCart}
                disabled={isLoading || isInCart}
              >
                {isInCart ? "In Cart" : "Add to Cart"}
              </button>
            )}
            {item.owned && (
              <button className="owned-btn" disabled>
                Owned
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (variant === "list") {
    return (
      <div
        ref={cardRef}
        className="marketplace-item-card list"
        onClick={handleSelect}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <div className="card-image-container">
          <img src={item.previewImageUrl} alt={item.name} className="card-image" />
          <span
            className="item-type-icon"
            style={{ backgroundColor: typeColors[item.type] }}
          >
            {typeIcons[item.type]}
          </span>
          <span className={`trust-tier-badge ${item.trustTier}`}>
            {TRUST_TIER_LABELS[item.trustTier]}
          </span>
        </div>
        <div className="card-content">
          <div className="card-header">
            <h3 className="card-title">{item.name}</h3>
            <span className="price">{formatPrice(item.pricing.priceUsdCents)}</span>
          </div>
          <p className="card-description">{item.shortDescription}</p>
          <div className="card-meta">
            <span className="creator-name">{item.creator.username}</span>
            <span className="rating">{item.stats.rating.toFixed(1)}</span>
            <span className="downloads">{formatDownloads(item.stats.downloads)}</span>
          </div>
        </div>
        <div className="card-actions">
          {!item.owned && !isInCart && (
            <button
              className="add-to-cart-btn"
              onClick={handleAddToCart}
              disabled={isLoading}
            >
              +
            </button>
          )}
          {isInCart && <span className="in-cart-indicator">In Cart</span>}
          {item.owned && <span className="owned-indicator">Owned</span>}
        </div>
      </div>
    );
  }

  // Grid variant (default)
  return (
    <div
      ref={cardRef}
      className="marketplace-item-card grid"
      onClick={handleSelect}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <div className="card-image-container">
        <img src={item.previewImageUrl} alt={item.name} className="card-image" />
        <div className="card-overlay">
          <span
            className="item-type-icon"
            style={{ backgroundColor: typeColors[item.type] }}
          >
            {typeIcons[item.type]}
          </span>
          <span className={`trust-tier-badge ${item.trustTier}`}>
            {TRUST_TIER_LABELS[item.trustTier]}
          </span>
          {item.owned && <span className="owned-badge">Owned</span>}
        </div>
      </div>
      <div className="card-content">
        <h3 className="card-title">{item.name}</h3>
        <div className="card-meta">
          <span className="creator-name">{item.creator.username}</span>
          <span className="rating">{item.stats.rating.toFixed(1)}</span>
        </div>
        <div className="card-footer">
          <span className="price">{formatPrice(item.pricing.priceUsdCents)}</span>
          {!item.owned && !isInCart && (
            <button
              className="add-to-cart-btn icon"
              onClick={handleAddToCart}
              disabled={isLoading}
              title="Add to Cart"
            >
              +
            </button>
          )}
          {isInCart && <span className="in-cart-indicator">+</span>}
        </div>
      </div>
    </div>
  );
});

function formatDownloads(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}k`;
  }
  return String(count);
}
