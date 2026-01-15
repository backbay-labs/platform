/**
 * PortfolioTerminalView - trading terminal for realm positions.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { MarketplaceItem, Purchase } from "@/features/marketplace";
import { useMarketplace } from "@/features/marketplace";
import { useProject } from "@/context/ProjectContext";
import { getLedgerStats, getRunReceipt } from "@/services";
import type { LedgerStats } from "@/types";
import type { SignedRunReceipt } from "@cyntra/verify";

import "./portfolio.css";

type PositionRow = {
  name: string;
  qty: number;
  marketValue: string;
  verified: "Gold" | "Silver" | "Bronze";
  verdict: "Passed" | "Failed" | "Pending";
  leaseHash: string;
  runId?: string;
};

type ReceiptSummary = {
  total: number;
  signed: number;
  passed: number;
};

type LedgerSummary = {
  runCount: number;
  totalEvents: number;
  gatesPassed: number;
  gatesFailed: number;
  fileWrites: number;
  netConnects: number;
  toolCalls: number;
  policyViolations: number;
};

const DEFAULT_RECEIPT_SUMMARY: ReceiptSummary = {
  total: 0,
  signed: 0,
  passed: 0,
};

const DEFAULT_LEDGER_SUMMARY: LedgerSummary = {
  runCount: 0,
  totalEvents: 0,
  gatesPassed: 0,
  gatesFailed: 0,
  fileWrites: 0,
  netConnects: 0,
  toolCalls: 0,
  policyViolations: 0,
};

function classifyTier(item: MarketplaceItem): PositionRow["verified"] {
  if (item.stats.rating >= 4.6) return "Gold";
  if (item.stats.rating >= 4.1) return "Silver";
  return "Bronze";
}

function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(1)}%`;
}

function formatLeaseHash(value: string): string {
  if (!value || value === "—") return "—";
  if (value.length <= 14) return value;
  return `${value.slice(0, 10)}...${value.slice(-4)}`;
}

function buildRunLink(runId?: string): string | null {
  if (!runId) return null;
  const params = new URLSearchParams({
    runId,
    trust: "1",
    artifact: "receipt.json",
  });
  return `/runs?${params.toString()}`;
}

function buildReceiptUrl(baseUrl: string | undefined, runId?: string): string | null {
  if (!baseUrl || !runId) return null;
  return `${baseUrl}/artifacts/${runId}/receipt.json`;
}

function verdictFromReceipt(receipt: SignedRunReceipt | undefined): PositionRow["verdict"] {
  if (!receipt) return "Pending";
  return receipt.receipt?.verdict?.passed ? "Passed" : "Failed";
}

function leaseHashFromReceipt(receipt: SignedRunReceipt | undefined): string {
  return receipt?.receipt?.provenance?.lease_hash ?? "—";
}

function buildReceiptLookup(receipts: SignedRunReceipt[]): Map<string, SignedRunReceipt> {
  const map = new Map<string, SignedRunReceipt>();
  receipts.forEach((receipt) => {
    const receiptId = receipt.receipt?.receipt_id;
    if (receiptId) {
      map.set(receiptId, receipt);
    }
    const runId = receipt.receipt?.run?.id;
    if (runId) {
      map.set(runId, receipt);
    }
  });
  return map;
}

function buildReceiptRows(receipts: SignedRunReceipt[]): PositionRow[] {
  return receipts.map((receipt) => {
    const name =
      receipt.receipt?.world?.name ||
      receipt.receipt?.run?.id ||
      "Unlabeled Run";
    const verdict = verdictFromReceipt(receipt);
    const leaseHash = leaseHashFromReceipt(receipt);
    const verified = receipt.signatures?.kernel ? "Gold" : "Silver";

    return {
      name,
      qty: 1,
      marketValue: "—",
      verified,
      verdict,
      leaseHash,
      runId: receipt.receipt?.run?.id,
    };
  });
}

function buildPositions(
  purchases: Purchase[],
  formatPrice: (cents: number) => string,
  receiptsById: Map<string, SignedRunReceipt>,
  fallbackReceipts: SignedRunReceipt[]
): PositionRow[] {
  if (purchases.length === 0 && fallbackReceipts.length > 0) {
    return buildReceiptRows(fallbackReceipts);
  }

  const grouped = new Map<
    string,
    {
      item: MarketplaceItem;
      qty: number;
      totalPaid: number;
      receipt?: SignedRunReceipt;
      runId?: string;
      receiptId?: string;
    }
  >();
  for (const purchase of purchases) {
    const existing = grouped.get(purchase.itemId);
    const receiptKey = purchase.runId || purchase.receiptId || purchase.receiptHash;
    const receipt = receiptKey ? receiptsById.get(receiptKey) : undefined;
    if (existing) {
      existing.qty += 1;
      existing.totalPaid += purchase.pricePaidCents;
      if (receipt) {
        existing.receipt = receipt;
      }
      if (!existing.runId && purchase.runId) {
        existing.runId = purchase.runId;
      }
      if (!existing.receiptId && purchase.receiptId) {
        existing.receiptId = purchase.receiptId;
      }
    } else {
      grouped.set(purchase.itemId, {
        item: purchase.item,
        qty: 1,
        totalPaid: purchase.pricePaidCents,
        receipt,
        runId: purchase.runId,
        receiptId: purchase.receiptId,
      });
    }
  }

  return Array.from(grouped.values())
    .sort((a, b) => b.totalPaid - a.totalPaid)
    .map((entry) => ({
      name: entry.item.name,
      qty: entry.qty,
      marketValue: formatPrice(entry.totalPaid),
      verified: classifyTier(entry.item),
      verdict: verdictFromReceipt(entry.receipt),
      leaseHash: leaseHashFromReceipt(entry.receipt),
      runId: entry.runId || entry.receiptId || entry.receipt?.receipt?.run?.id,
    }));
}

function buildExposure(tags: string[]): Array<{ label: string; value: string }> {
  if (tags.length === 0) return [];
  const counts = new Map<string, number>();
  tags.forEach((tag) => {
    counts.set(tag, (counts.get(tag) ?? 0) + 1);
  });
  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  const total = tags.length;
  const top = sorted.slice(0, 4);
  const exposure = top.map(([label, count]) => ({
    label,
    value: `${Math.round((count / total) * 100)}%`,
  }));
  const remainder = sorted.slice(4).reduce((sum, [, count]) => sum + count, 0);
  if (remainder > 0) {
    exposure.push({
      label: "Other",
      value: `${Math.round((remainder / total) * 100)}%`,
    });
  }
  return exposure;
}

function countLedger(stat: LedgerStats, type: string): number {
  return stat.byType?.[type] ?? 0;
}

export function PortfolioTerminalView() {
  const { state, loadItems, loadPurchases, formatPrice } = useMarketplace();
  const { activeProject, runs, serverInfo } = useProject();
  const [receiptSummary, setReceiptSummary] = useState(DEFAULT_RECEIPT_SUMMARY);
  const [ledgerSummary, setLedgerSummary] = useState(DEFAULT_LEDGER_SUMMARY);
  const [receipts, setReceipts] = useState<SignedRunReceipt[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (!state.items.length && !state.loading.items) {
      void loadItems();
    }
  }, [state.items.length, state.loading.items, loadItems]);

  useEffect(() => {
    if (!state.purchases.length && !state.loading.purchases) {
      void loadPurchases();
    }
  }, [state.purchases.length, state.loading.purchases, loadPurchases]);

  const recentRuns = useMemo(
    () =>
      [...runs]
        .sort((a, b) => (b.modifiedMs ?? 0) - (a.modifiedMs ?? 0))
        .slice(0, 6),
    [runs]
  );

  const purchaseRunIds = useMemo(() => {
    const ids = new Set<string>();
    state.purchases.forEach((purchase) => {
      const runId = purchase.runId || purchase.receiptId;
      if (runId) {
        ids.add(runId);
      }
    });
    return Array.from(ids);
  }, [state.purchases]);

  useEffect(() => {
    if (!serverInfo?.base_url || (recentRuns.length === 0 && purchaseRunIds.length === 0)) {
      setReceiptSummary(DEFAULT_RECEIPT_SUMMARY);
      setReceipts([]);
      return;
    }

    let cancelled = false;
    const runIds = new Set<string>(recentRuns.map((run) => run.id));
    purchaseRunIds.forEach((id) => runIds.add(id));
    const runIdList = Array.from(runIds);

    (async () => {
      const results = await Promise.all(
        runIdList.map((runId) => getRunReceipt(serverInfo.base_url, runId))
      );
      if (cancelled) return;
      const receiptsList = results.filter(Boolean) as SignedRunReceipt[];
      const signed = receiptsList.filter((receipt) => Boolean(receipt.signatures?.kernel)).length;
      const passed = receiptsList.filter((receipt) => receipt.receipt?.verdict?.passed).length;
      setReceiptSummary({ total: receiptsList.length, signed, passed });
      setReceipts(receiptsList);
    })();

    return () => {
      cancelled = true;
    };
  }, [recentRuns, purchaseRunIds, serverInfo?.base_url]);

  useEffect(() => {
    if (!activeProject?.root || recentRuns.length === 0) {
      setLedgerSummary(DEFAULT_LEDGER_SUMMARY);
      return;
    }

    let cancelled = false;

    (async () => {
      const results = await Promise.all(
        recentRuns.map((run) =>
          getLedgerStats({ projectRoot: activeProject.root, runId: run.id }).catch(() => null)
        )
      );
      if (cancelled) return;
      const statsList = results.filter(Boolean) as LedgerStats[];
      if (statsList.length === 0) {
        setLedgerSummary(DEFAULT_LEDGER_SUMMARY);
        return;
      }

      const totals = statsList.reduce(
        (acc, stat) => {
          acc.totalEvents += stat.total ?? 0;
          acc.gatesPassed += countLedger(stat, "gate_passed");
          acc.gatesFailed += countLedger(stat, "gate_failed");
          acc.fileWrites += countLedger(stat, "file_write");
          acc.netConnects += countLedger(stat, "net_connect");
          acc.toolCalls += countLedger(stat, "tool_call");
          acc.policyViolations += countLedger(stat, "policy_violation");
          return acc;
        },
        {
          totalEvents: 0,
          gatesPassed: 0,
          gatesFailed: 0,
          fileWrites: 0,
          netConnects: 0,
          toolCalls: 0,
          policyViolations: 0,
        }
      );

      setLedgerSummary({
        runCount: statsList.length,
        totalEvents: totals.totalEvents,
        gatesPassed: totals.gatesPassed,
        gatesFailed: totals.gatesFailed,
        fileWrites: totals.fileWrites,
        netConnects: totals.netConnects,
        toolCalls: totals.toolCalls,
        policyViolations: totals.policyViolations,
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [activeProject?.root, recentRuns]);

  const receiptLookup = useMemo(() => buildReceiptLookup(receipts), [receipts]);

  const positions = useMemo(
    () => buildPositions(state.purchases, formatPrice, receiptLookup, receipts),
    [state.purchases, formatPrice, receiptLookup, receipts]
  );

  const exposureTags = useMemo(() => {
    if (state.purchases.length > 0) {
      return state.purchases.flatMap((purchase) => purchase.item.tags);
    }
    return state.items.flatMap((item) => item.tags);
  }, [state.items, state.purchases]);

  const exposures = useMemo(() => buildExposure(exposureTags), [exposureTags]);

  const fundName = useMemo(() => {
    if (!activeProject?.root) return "Atlas City Fund";
    const segments = activeProject.root.split("/").filter(Boolean);
    return segments[segments.length - 1] ?? "Atlas City Fund";
  }, [activeProject?.root]);

  const totalGates = ledgerSummary.gatesPassed + ledgerSummary.gatesFailed;
  const passRate = totalGates > 0 ? ledgerSummary.gatesPassed / totalGates : Number.NaN;

  const handleCopyReceipt = useCallback(async (key: string, url: string | null) => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      if (copyTimeoutRef.current) {
        window.clearTimeout(copyTimeoutRef.current);
      }
      copyTimeoutRef.current = window.setTimeout(() => {
        setCopiedKey(null);
      }, 1500);
    } catch {
      // Clipboard might be unavailable in some environments.
    }
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) {
        window.clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  return (
    <div className="portfolio-terminal">
      <header className="portfolio-terminal__header">
        <div>
          <div className="portfolio-terminal__eyebrow">Portfolio Terminal</div>
          <h1>{fundName}</h1>
        </div>
        <div className="portfolio-terminal__stats">
          <div>
            <span className="label">Runs</span>
            <strong>{ledgerSummary.runCount || "—"}</strong>
          </div>
          <div>
            <span className="label">Receipts</span>
            <strong className="accent">
              {receiptSummary.signed}/{receiptSummary.total}
            </strong>
          </div>
          <div>
            <span className="label">Gate Pass</span>
            <strong>{formatPercent(passRate)}</strong>
          </div>
        </div>
      </header>

      <div className="portfolio-terminal__grid">
        <aside className="portfolio-terminal__filters">
          <div className="panel-title">Filters</div>
          <div className="filter-group">
            <span>Asset Class</span>
            <div className="chip-row">
              <button type="button" className="chip active">
                Worlds
              </button>
              <button type="button" className="chip">
                Blueprints
              </button>
              <button type="button" className="chip">
                Factories
              </button>
            </div>
          </div>
          <div className="filter-group">
            <span>Style Tag</span>
            <div className="chip-row">
              <button type="button" className="chip">
                Neon
              </button>
              <button type="button" className="chip active">
                Cinematic
              </button>
              <button type="button" className="chip">
                Low-poly
              </button>
            </div>
          </div>
          <div className="filter-group">
            <span>Trust Tier</span>
            <div className="chip-row">
              <button type="button" className="chip">
                Bronze
              </button>
              <button type="button" className="chip">
                Silver
              </button>
              <button type="button" className="chip active">
                Gold
              </button>
            </div>
          </div>
          <div className="filter-group">
            <span>Actions</span>
            <div className="stacked-actions">
              <button type="button" className="action primary">
                Rebalance
              </button>
              <button type="button" className="action">
                Quote Spreads
              </button>
              <button type="button" className="action">
                Lease Strategy
              </button>
            </div>
          </div>
        </aside>

        <section className="portfolio-terminal__positions">
          <div className="panel-title">Holdings / Provenance</div>
          <div className="positions-table">
            <div className="positions-header">
              <span>Asset</span>
              <span>Qty</span>
              <span>Market Value</span>
              <span>Verified</span>
              <span>Verdict</span>
              <span>Lease Hash</span>
              <span>Receipt</span>
            </div>
            {positions.length === 0 ? (
              <div className="positions-empty">
                No holdings yet. Acquire listings from the Syndicate to build exposure.
              </div>
            ) : (
              positions.map((position, index) => {
                const receiptUrl = buildReceiptUrl(serverInfo?.base_url, position.runId);
                const rowKey = position.runId ?? `${position.name}-${index}`;
                return (
                  <div key={`${position.name}-${index}`} className="positions-row">
                    <span>
                      {position.runId ? (
                        <Link
                          className="positions-link"
                          to={buildRunLink(position.runId) ?? "/runs"}
                          title="Open receipt and trust verification"
                        >
                          {position.name}
                        </Link>
                      ) : (
                        position.name
                      )}
                    </span>
                    <span>{position.qty}</span>
                    <span>{position.marketValue}</span>
                    <span className={`badge badge--${position.verified.toLowerCase()}`}>
                      {position.verified}
                    </span>
                    <span className={`badge badge--${position.verdict.toLowerCase()}`}>
                      {position.verdict}
                    </span>
                    <span className="lease-hash" title={position.leaseHash}>
                      {formatLeaseHash(position.leaseHash)}
                    </span>
                    <span>
                      <span className="receipt-actions">
                        {receiptUrl ? (
                          <a
                            className="receipt-link"
                            href={receiptUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Receipt
                          </a>
                        ) : (
                          <span className="receipt-link disabled">Receipt</span>
                        )}
                        <button
                          type="button"
                          className="receipt-copy"
                          onClick={() => handleCopyReceipt(rowKey, receiptUrl)}
                          disabled={!receiptUrl}
                        >
                          {copiedKey === rowKey ? "Copied" : "Copy"}
                        </button>
                      </span>
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <aside className="portfolio-terminal__metrics">
          <div className="panel-title">PnL + Risk</div>
          <div className="metric-card">
            <span className="label">Receipt Coverage (recent)</span>
            <strong className="accent">{receiptSummary.total}</strong>
            <div className="metric-row">
              <span>Signed</span>
              <span>{receiptSummary.signed}</span>
            </div>
            <div className="metric-row">
              <span>Passed</span>
              <span>{receiptSummary.passed}</span>
            </div>
            <div className="sparkline" />
          </div>
          <div className="metric-card">
            <span className="label">Ledger Pulse</span>
            <strong>{ledgerSummary.totalEvents}</strong>
            <div className="metric-row">
              <span>Gate Pass</span>
              <span>{formatPercent(passRate)}</span>
            </div>
            <div className="metric-row">
              <span>Policy Flags</span>
              <span>{ledgerSummary.policyViolations}</span>
            </div>
          </div>
          <div className="metric-card">
            <span className="label">Execution Flow</span>
            <strong>{ledgerSummary.fileWrites} writes</strong>
            <div className="metric-row">
              <span>Tool Calls</span>
              <span>{ledgerSummary.toolCalls}</span>
            </div>
            <div className="metric-row">
              <span>Net Connects</span>
              <span>{ledgerSummary.netConnects}</span>
            </div>
          </div>
        </aside>
      </div>

      <footer className="portfolio-terminal__footer">
        <span>Exposure by Theme</span>
        <div className="exposure-row">
          {exposures.length === 0 ? (
            <span className="exposure-empty">No exposure data yet.</span>
          ) : (
            exposures.map((exposure) => (
              <span key={exposure.label} className="exposure-pill">
                {exposure.label} {exposure.value}
              </span>
            ))
          )}
        </div>
      </footer>
    </div>
  );
}

export default PortfolioTerminalView;
