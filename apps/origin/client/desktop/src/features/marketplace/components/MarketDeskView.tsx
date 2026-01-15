/**
 * MarketDeskView - Signal-rich marketplace desk with proof badges.
 */

import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useMarketplace } from "../MarketplaceContext";
import { TRUST_POLICY_ENVELOPES, TRUST_TIER_LABELS, TRUST_TIER_ORDER } from "@/lib/trustPolicy";

import "../marketplace.css";

export function MarketDeskView() {
  const navigate = useNavigate();
  const { state, formatPrice } = useMarketplace();
  const { items, loading } = state;

  const summary = useMemo(() => {
    const byTier = { bronze: 0, silver: 0, gold: 0 };
    items.forEach((item) => {
      byTier[item.trustTier] += 1;
    });
    return {
      total: items.length,
      byTier,
    };
  }, [items]);

  return (
    <div className="market-desk-view">
      <header className="market-desk-header">
        <div>
          <h1>Market Desk</h1>
          <p className="subtitle">Proof-forward listings, venue policy, and liquidity signals.</p>
        </div>
        <div className="market-desk-header-actions">
          <button className="purchases-btn" onClick={() => navigate("/marketplace")}>
            Back to Syndicate
          </button>
        </div>
        <div className="market-desk-stats">
          <div>
            <span>Total listings</span>
            <strong>{summary.total}</strong>
          </div>
          <div>
            <span>Gold venues</span>
            <strong>{summary.byTier.gold}</strong>
          </div>
          <div>
            <span>Silver venues</span>
            <strong>{summary.byTier.silver}</strong>
          </div>
          <div>
            <span>Bronze venues</span>
            <strong>{summary.byTier.bronze}</strong>
          </div>
        </div>
      </header>

      <div className="market-desk-grid">
        <section className="market-desk-panel">
          <div className="panel-header">
            <h2>Listings</h2>
            <span className="panel-subtitle">Receipt + attestation badges per listing.</span>
          </div>

          {loading.items ? (
            <div className="market-desk-loading">Loading market feed…</div>
          ) : (
            <div className="market-desk-table">
              <div className="market-desk-row header">
                <span>Listing</span>
                <span>Type</span>
                <span>Tier</span>
                <span>Price</span>
                <span>Proof</span>
              </div>
              {items.map((item) => (
                <div key={item.id} className="market-desk-row">
                  <div className="listing-cell">
                    <div className="listing-title">{item.name}</div>
                    <div className="listing-creator">by {item.creator.username}</div>
                  </div>
                  <span className="listing-type">{item.type}</span>
                  <span className={`trust-tier-badge ${item.trustTier}`}>
                    {TRUST_TIER_LABELS[item.trustTier]}
                  </span>
                  <span className="listing-price">{formatPrice(item.pricing.priceUsdCents)}</span>
                  <div className="proof-badges">
                    <span className={`proof-badge ${item.proof.receipt}`}>
                      Receipt {item.proof.receipt}
                    </span>
                    <span className={`proof-badge ${item.proof.attestation}`}>
                      Attest {item.proof.attestation}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="market-desk-panel policy-panel">
          <div className="panel-header">
            <h2>Venue Envelopes</h2>
            <span className="panel-subtitle">Bronze/Silver/Gold baseline policy gates.</span>
          </div>

          <div className="policy-stack">
            {TRUST_TIER_ORDER.map((tier) => {
              const policy = TRUST_POLICY_ENVELOPES[tier];
              return (
                <div key={tier} className={`policy-card tier-${tier}`}>
                  <div className="policy-title">
                    <span className={`trust-tier-badge ${tier}`}>
                      {TRUST_TIER_LABELS[tier]}
                    </span>
                    <span>{policy.label}</span>
                  </div>
                  <p>{policy.description}</p>
                  <div className="policy-grid">
                    <div>
                      <span>Egress</span>
                      <strong>{policy.egressMode.replace("_", " ")}</strong>
                    </div>
                    <div>
                      <span>Domains</span>
                      <strong>{policy.allowedDomains.length || "Open"}</strong>
                    </div>
                    <div>
                      <span>Guards</span>
                      <strong>{policy.requiredGuards.length}</strong>
                    </div>
                    <div>
                      <span>Secrets</span>
                      <strong>{policy.maxSecrets}</strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}

export default MarketDeskView;
