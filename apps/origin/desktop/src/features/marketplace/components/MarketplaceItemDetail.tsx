/**
 * MarketplaceItemDetail - Detailed view of a single marketplace item
 */

import { useState, useCallback } from "react";
import type { MarketplaceItem } from "../types";
import { useMarketplace } from "../MarketplaceContext";
import { TRUST_TIER_LABELS, TRUST_TIER_DESCRIPTIONS } from "@/lib/trustPolicy";

interface MarketplaceItemDetailProps {
  item: MarketplaceItem;
  onBack: () => void;
}

export function MarketplaceItemDetail({ item, onBack }: MarketplaceItemDetailProps) {
  const { addToCart, toggleFavorite, openCheckout, formatPrice, state } = useMarketplace();
  const [selectedImage, setSelectedImage] = useState(0);

  const isInCart = state.cart.items.some((ci) => ci.item.id === item.id);
  const isLoading = state.loading.cart;

  const handleAddToCart = useCallback(async () => {
    if (!item.owned && !isInCart) {
      await addToCart(item.id);
    }
  }, [addToCart, item.id, item.owned, isInCart]);

  const handleBuyNow = useCallback(async () => {
    if (!item.owned && !isInCart) {
      await addToCart(item.id);
    }
    openCheckout();
  }, [addToCart, item.id, item.owned, isInCart, openCheckout]);

  const handleToggleFavorite = useCallback(() => {
    toggleFavorite(item.id);
  }, [toggleFavorite, item.id]);

  const typeColors: Record<string, string> = {
    template: "var(--color-accent-primary)",
    companion: "var(--color-signal-info)",
    verifier: "var(--color-signal-success)",
    asset: "var(--color-signal-warning)",
    genome: "var(--color-agent-opus)",
  };

  const allImages = [item.previewImageUrl, ...item.previewImages];

  return (
    <div className="marketplace-item-detail">
      {/* Back Button */}
      <button className="back-btn" onClick={onBack}>
        &lt; Back to Marketplace
      </button>

      <div className="detail-content">
        {/* Left: Images */}
        <div className="detail-images">
          <div className="main-image">
            <img src={allImages[selectedImage]} alt={item.name} />
            {item.owned && <span className="owned-badge large">Owned</span>}
          </div>
          {allImages.length > 1 && (
            <div className="image-thumbnails">
              {allImages.map((img, idx) => (
                <button
                  key={idx}
                  className={`thumbnail ${selectedImage === idx ? "active" : ""}`}
                  onClick={() => setSelectedImage(idx)}
                >
                  <img src={img} alt={`${item.name} preview ${idx + 1}`} />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Info */}
        <div className="detail-info">
          <div className="detail-header">
            <span
              className="item-type-badge"
              style={{ backgroundColor: typeColors[item.type] }}
            >
              {item.type}
            </span>
            <button
              className={`favorite-btn ${item.favorited ? "favorited" : ""}`}
              onClick={handleToggleFavorite}
              title={item.favorited ? "Remove from favorites" : "Add to favorites"}
            >
              {item.favorited ? "♥" : "♡"}
            </button>
          </div>

          <h1 className="item-title">{item.name}</h1>

          <div className="item-creator">
            <span>by </span>
            <span className="creator-name">{item.creator.username}</span>
            {item.creator.verified && (
              <span className="verified-badge" title="Verified Creator">+</span>
            )}
          </div>

          <div className="item-trust">
            <div className={`trust-tier-badge ${item.trustTier}`}>
              {TRUST_TIER_LABELS[item.trustTier]}
            </div>
            <span className="trust-tier-note">{TRUST_TIER_DESCRIPTIONS[item.trustTier]}</span>
          </div>

          <div className="item-stats">
            <div className="stat">
              <span className="stat-value">{item.stats.rating.toFixed(1)}</span>
              <span className="stat-label">Rating</span>
            </div>
            <div className="stat">
              <span className="stat-value">{formatDownloads(item.stats.downloads)}</span>
              <span className="stat-label">Downloads</span>
            </div>
            <div className="stat">
              <span className="stat-value">{item.stats.reviewCount}</span>
              <span className="stat-label">Reviews</span>
            </div>
          </div>

          <div className="item-price-section">
            <span className="price">{formatPrice(item.pricing.priceUsdCents)}</span>
            {item.pricing.originalPriceUsdCents && (
              <span className="original-price">
                {formatPrice(item.pricing.originalPriceUsdCents)}
              </span>
            )}
          </div>

          <div className="item-actions">
            {item.owned ? (
              <button className="owned-btn" disabled>
                Already Owned
              </button>
            ) : (
              <>
                <button
                  className="buy-now-btn"
                  onClick={handleBuyNow}
                  disabled={isLoading}
                >
                  Buy Now
                </button>
                <button
                  className={`add-to-cart-btn ${isInCart ? "in-cart" : ""}`}
                  onClick={handleAddToCart}
                  disabled={isLoading || isInCart}
                >
                  {isInCart ? "In Cart" : "Add to Cart"}
                </button>
              </>
            )}
          </div>

          <div className="item-description">
            <h3>Description</h3>
            <p>{item.description}</p>
          </div>

          <div className="item-proof">
            <h3>Proof Status</h3>
            <div className="proof-badges">
              <span className={`proof-badge ${item.proof.receipt}`}>Receipt {item.proof.receipt}</span>
              <span className={`proof-badge ${item.proof.attestation}`}>
                Attestation {item.proof.attestation}
              </span>
            </div>
          </div>

          <div className="item-policy">
            <h3>Venue Policy</h3>
            <div className="policy-card">
              <div className="policy-header">
                <div className="policy-title">{item.policyEnvelope.label}</div>
                <div className="policy-mode">{item.policyEnvelope.egressMode.replace("_", " ")}</div>
              </div>
              <p className="policy-description">{item.policyEnvelope.description}</p>
              <div className="policy-grid">
                <div>
                  <span>Allowed domains</span>
                  <strong>
                    {item.policyEnvelope.allowedDomains.length
                      ? item.policyEnvelope.allowedDomains.join(", ")
                      : "Open"}
                  </strong>
                </div>
                <div>
                  <span>Forbidden paths</span>
                  <strong>{item.policyEnvelope.forbiddenPaths.length}</strong>
                </div>
                <div>
                  <span>Required guards</span>
                  <strong>{item.policyEnvelope.requiredGuards.length}</strong>
                </div>
                <div>
                  <span>Max secrets</span>
                  <strong>{item.policyEnvelope.maxSecrets}</strong>
                </div>
              </div>
            </div>
          </div>

          <div className="item-tags">
            {item.tags.map((tag) => (
              <span key={tag} className="tag">
                {tag}
              </span>
            ))}
          </div>

          <div className="item-meta">
            <div className="meta-item">
              <span className="meta-label">Compatible with</span>
              <span className="meta-value">{item.compatibleWith.join(", ")}</span>
            </div>
            <div className="meta-item">
              <span className="meta-label">Updated</span>
              <span className="meta-value">
                {new Date(item.updatedAt).toLocaleDateString()}
              </span>
            </div>
            <div className="meta-item">
              <span className="meta-label">Creator Share</span>
              <span className="meta-value">{item.pricing.creatorSharePercent}%</span>
            </div>
          </div>

          {/* Realm Preview */}
          <div className="realm-preview">
            <h3>Realm Installation</h3>
            <p>
              This {item.type} will appear as a{" "}
              <strong>{item.realmManifest.structureType}</strong> structure in your Realm.
            </p>
            <div className="structure-preview">
              <div
                className="structure-icon"
                style={{
                  backgroundColor: `hsl(${item.realmManifest.visual.color.h}, ${
                    item.realmManifest.visual.color.s * 100
                  }%, ${item.realmManifest.visual.color.l * 100}%)`,
                }}
              />
              <span className="structure-type">{item.realmManifest.structureType}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function formatDownloads(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}k`;
  }
  return String(count);
}
