/**
 * VaultView - Collateral, credits, and risk budget surface.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useProject } from "@/context/ProjectContext";
import { useInterval } from "@/hooks/useInterval";
import { adjustCollateralUsd, getVaultSnapshot, setCollateralUsd } from "./vaultService";
import type { VaultSnapshot } from "./types";

import "./vault.css";

function formatUsd(value: number): string {
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatCredits(value: number): string {
  return value.toLocaleString("en-US");
}

export function VaultView() {
  const { activeProject } = useProject();
  const [snapshot, setSnapshot] = useState<VaultSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [collateralInput, setCollateralInput] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const next = await getVaultSnapshot(activeProject?.root);
      setSnapshot(next);
      setCollateralInput(next.collateralUsd.toFixed(2));
    } finally {
      setLoading(false);
    }
  }, [activeProject?.root]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useInterval(() => {
    void refresh();
  }, 12000);

  const creditUsage = useMemo(() => {
    if (!snapshot || snapshot.creditsTotal === 0) return 0;
    return Math.min(1, snapshot.creditsCommitted / snapshot.creditsTotal);
  }, [snapshot]);

  const handleDeposit = useCallback(() => {
    adjustCollateralUsd(250);
    void refresh();
  }, [refresh]);

  const handleWithdraw = useCallback(() => {
    adjustCollateralUsd(-250);
    void refresh();
  }, [refresh]);

  const handleApplyCollateral = useCallback(() => {
    const parsed = Number(collateralInput);
    if (!Number.isFinite(parsed)) return;
    setCollateralUsd(parsed);
    void refresh();
  }, [collateralInput, refresh]);

  return (
    <div className="vault-view">
      <header className="vault-header">
        <div>
          <h1>Vault</h1>
          <p className="subtitle">Collateral, credits, and risk budget anchored to ledger + escrow.</p>
        </div>
        <div className="vault-header-actions">
          <button className="vault-btn ghost" onClick={refresh} disabled={loading}>
            {loading ? "Syncing..." : "Refresh"}
          </button>
        </div>
      </header>

      <div className="vault-grid">
        <section className="vault-card collateral-card">
          <div className="card-header">
            <h2>Collateral Vault</h2>
            <span className="card-tag">Locked</span>
          </div>
          <div className="card-value">
            {snapshot ? formatUsd(snapshot.collateralUsd) : "—"}
          </div>
          <p className="card-subtitle">Controls credits, concurrency, and risk envelope.</p>
          <div className="card-actions">
            <button className="vault-btn" onClick={handleDeposit}>
              Deposit +$250
            </button>
            <button className="vault-btn ghost" onClick={handleWithdraw}>
              Withdraw -$250
            </button>
          </div>
          <div className="card-input">
            <input
              type="number"
              value={collateralInput}
              onChange={(e) => setCollateralInput(e.target.value)}
              min={0}
              step={50}
            />
            <button className="vault-btn ghost" onClick={handleApplyCollateral}>
              Apply
            </button>
          </div>
        </section>

        <section className="vault-card credits-card">
          <div className="card-header">
            <h2>Credit Ledger</h2>
            <span className="card-tag">Live</span>
          </div>
          <div className="credits-metrics">
            <div>
              <span>Total</span>
              <strong>{snapshot ? formatCredits(snapshot.creditsTotal) : "—"}</strong>
            </div>
            <div>
              <span>Available</span>
              <strong>{snapshot ? formatCredits(snapshot.creditsAvailable) : "—"}</strong>
            </div>
            <div>
              <span>Committed</span>
              <strong>{snapshot ? formatCredits(snapshot.creditsCommitted) : "—"}</strong>
            </div>
          </div>
          <div className="usage-bar">
            <div className="usage-fill" style={{ width: `${creditUsage * 100}%` }} />
          </div>
          <p className="card-footnote">Ledger event volume and active escrows raise commitments.</p>
        </section>

        <section className="vault-card risk-card">
          <div className="card-header">
            <h2>Risk Budget</h2>
            <span className="card-tag">{snapshot?.riskLabel ?? "Unrated"}</span>
          </div>
          <div className="card-value">
            {snapshot ? formatCredits(snapshot.riskBudget) : "—"}
          </div>
          <div className="risk-metrics">
            <div>
              <span>Gate pass rate</span>
              <strong>
                {snapshot?.gatePassRate !== null
                  ? `${Math.round(snapshot.gatePassRate * 100)}%`
                  : "—"}
              </strong>
            </div>
            <div>
              <span>Policy violations</span>
              <strong>{snapshot?.ledger.policyViolations ?? "—"}</strong>
            </div>
          </div>
        </section>

        <section className="vault-card escrow-card">
          <div className="card-header">
            <h2>Escrow Commitments</h2>
            <span className="card-tag">Work Orders</span>
          </div>
          <div className="card-value">
            {snapshot ? formatUsd(snapshot.escrowLockedUsd) : "—"}
          </div>
          <div className="escrow-metrics">
            <div>
              <span>Locked orders</span>
              <strong>{snapshot?.escrowOrders ?? 0}</strong>
            </div>
            <div>
              <span>Credit lock</span>
              <strong>
                {snapshot ? formatCredits(Math.round(snapshot.escrowLockedUsd * 20)) : "—"}
              </strong>
            </div>
          </div>
        </section>
      </div>

      <section className="vault-ledger">
        <div className="panel-header">
          <h2>Ledger Pulse</h2>
          <span className="panel-subtitle">Event counts anchoring the vault model.</span>
        </div>
        <div className="ledger-grid">
          <div>
            <span>Total events</span>
            <strong>{snapshot?.ledger.totalEvents ?? "—"}</strong>
          </div>
          <div>
            <span>Runs started</span>
            <strong>{snapshot?.ledger.runsStarted ?? "—"}</strong>
          </div>
          <div>
            <span>Gates passed</span>
            <strong>{snapshot?.ledger.gatesPassed ?? "—"}</strong>
          </div>
          <div>
            <span>Gates failed</span>
            <strong>{snapshot?.ledger.gatesFailed ?? "—"}</strong>
          </div>
        </div>
      </section>
    </div>
  );
}

export default VaultView;
