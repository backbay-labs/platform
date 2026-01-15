/**
 * PurchasesView - View and manage purchased items
 */

import { useCallback } from "react";
import { useMarketplace } from "../MarketplaceContext";
import { useRealmInstall } from "../useRealmInstall";
import type { Purchase } from "../types";

interface PurchasesViewProps {
  onBack: () => void;
}

export function PurchasesView({ onBack }: PurchasesViewProps) {
  const { state, installToRealm, formatPrice } = useMarketplace();
  const { installPurchase, isRealmReady } = useRealmInstall();
  const { purchases, ui } = state;

  const handleInstall = useCallback(
    async (purchase: Purchase) => {
      if (!purchase.installedAt && isRealmReady) {
        // First, create the structure in the Realm (triggers EmergenceEffect)
        const structureId = installPurchase(purchase);
        // Then, update the purchase record with the structure ID
        await installToRealm(purchase.id, structureId);
      }
    },
    [installToRealm, installPurchase, isRealmReady]
  );

  const installedPurchases = purchases.filter((p) => p.installedAt);
  const notInstalledPurchases = purchases.filter((p) => !p.installedAt);

  return (
    <div className="purchases-view">
      <header className="purchases-header">
        <button className="back-btn" onClick={onBack}>
          &lt; Back to Marketplace
        </button>
        <h1>My Purchases</h1>
        <p className="subtitle">
          {purchases.length} item{purchases.length !== 1 ? "s" : ""} purchased
        </p>
      </header>

      {purchases.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">!</div>
          <h3>No purchases yet</h3>
          <p>Items you purchase will appear here</p>
          <button className="browse-btn" onClick={onBack}>
            Browse Marketplace
          </button>
        </div>
      ) : (
        <>
          {/* Ready to Install */}
          {notInstalledPurchases.length > 0 && (
            <section className="purchases-section">
              <h2>Ready to Install ({notInstalledPurchases.length})</h2>
              <div className="purchases-list">
                {notInstalledPurchases.map((purchase) => (
                  <PurchaseCard
                    key={purchase.id}
                    purchase={purchase}
                    onInstall={() => handleInstall(purchase)}
                    isInstalling={ui.installingItemId === purchase.itemId}
                    formatPrice={formatPrice}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Installed */}
          {installedPurchases.length > 0 && (
            <section className="purchases-section">
              <h2>Installed ({installedPurchases.length})</h2>
              <div className="purchases-list">
                {installedPurchases.map((purchase) => (
                  <PurchaseCard
                    key={purchase.id}
                    purchase={purchase}
                    formatPrice={formatPrice}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

interface PurchaseCardProps {
  purchase: Purchase;
  onInstall?: () => void;
  isInstalling?: boolean;
  formatPrice: (cents: number) => string;
}

function PurchaseCard({
  purchase,
  onInstall,
  isInstalling,
  formatPrice,
}: PurchaseCardProps) {
  const { item, purchasedAt, installedAt, realmStructureId } = purchase;

  const typeColors: Record<string, string> = {
    template: "var(--color-accent-primary)",
    companion: "var(--color-signal-info)",
    verifier: "var(--color-signal-success)",
    asset: "var(--color-signal-warning)",
    genome: "var(--color-agent-opus)",
  };

  return (
    <div className={`purchase-card ${installedAt ? "installed" : ""}`}>
      <div className="purchase-image">
        <img src={item.previewImageUrl} alt={item.name} />
        <span
          className="item-type-badge"
          style={{ backgroundColor: typeColors[item.type] }}
        >
          {item.type}
        </span>
      </div>

      <div className="purchase-info">
        <h3 className="purchase-title">{item.name}</h3>
        <p className="purchase-creator">by {item.creator.username}</p>
        <div className="purchase-meta">
          <span className="purchase-price">
            {formatPrice(purchase.pricePaidCents)}
          </span>
          <span className="purchase-date">
            {new Date(purchasedAt).toLocaleDateString()}
          </span>
        </div>
      </div>

      <div className="purchase-actions">
        {installedAt ? (
          <div className="installed-status">
            <span className="installed-badge">Installed</span>
            <span className="structure-id" title={realmStructureId}>
              {item.realmManifest.structureType}
            </span>
          </div>
        ) : (
          <button
            className="install-btn"
            onClick={onInstall}
            disabled={isInstalling}
          >
            {isInstalling ? (
              <>
                <span className="spinner small"></span>
                Installing...
              </>
            ) : (
              "Install to Realm"
            )}
          </button>
        )}
      </div>
    </div>
  );
}
