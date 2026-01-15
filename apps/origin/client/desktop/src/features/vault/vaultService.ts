/**
 * Vault Service - ledger + escrow backed mock balances.
 */

import { getLedgerStats } from "@/services";
import type { LedgerStats } from "@/types";
import { workOrderService } from "../work-orders/workOrderService";
import type { VaultSnapshot, VaultLedgerPulse } from "./types";

const STORAGE_KEY = "cyntra.vault.collateral.usd";
const DEFAULT_COLLATERAL_USD = 2500;
const CREDIT_MULTIPLIER = 20;

function isStorageAvailable(): boolean {
  try {
    return typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

function readCollateralUsd(): number {
  if (!isStorageAvailable()) return DEFAULT_COLLATERAL_USD;
  const raw = localStorage.getItem(STORAGE_KEY);
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) ? Math.max(parsed, 0) : DEFAULT_COLLATERAL_USD;
}

function writeCollateralUsd(value: number): void {
  if (!isStorageAvailable()) return;
  localStorage.setItem(STORAGE_KEY, String(Math.max(value, 0)));
}

function buildLedgerPulse(stats: LedgerStats | null): VaultLedgerPulse {
  const byType = stats?.byType ?? {};
  return {
    totalEvents: stats?.total ?? 0,
    runsStarted: byType.run_started ?? byType.run_start ?? 0,
    gatesPassed: byType.gate_passed ?? 0,
    gatesFailed: byType.gate_failed ?? 0,
    policyViolations: byType.policy_violation ?? byType.policy_violation_detected ?? 0,
  };
}

function computeGatePassRate(pulse: VaultLedgerPulse): number | null {
  const total = pulse.gatesPassed + pulse.gatesFailed;
  if (total === 0) return null;
  return pulse.gatesPassed / total;
}

function computeRiskLabel(passRate: number | null): string {
  if (passRate === null) return "Unrated";
  if (passRate >= 0.9) return "Aggressive";
  if (passRate >= 0.8) return "Balanced";
  return "Conservative";
}

async function computeEscrowSummary(): Promise<{ lockedUsd: number; orderCount: number }> {
  try {
    const orders = await workOrderService.getMyOrders();
    const funded = orders.filter(
      (order) => order.escrow && ["funded", "partially_released"].includes(order.escrow.status)
    );
    const lockedCents = funded.reduce((sum, order) => {
      const escrow = order.escrow!;
      return sum + Math.max(escrow.fundedAmountCents - escrow.releasedAmountCents, 0);
    }, 0);
    return { lockedUsd: lockedCents / 100, orderCount: funded.length };
  } catch {
    return { lockedUsd: 0, orderCount: 0 };
  }
}

export async function getVaultSnapshot(projectRoot?: string): Promise<VaultSnapshot> {
  const collateralUsd = readCollateralUsd();
  let ledgerStats: LedgerStats | null = null;

  if (projectRoot) {
    try {
      ledgerStats = await getLedgerStats({ projectRoot });
    } catch {
      ledgerStats = null;
    }
  }

  const ledger = buildLedgerPulse(ledgerStats);
  const passRate = computeGatePassRate(ledger);
  const { lockedUsd, orderCount } = await computeEscrowSummary();

  const creditsTotal = Math.round(collateralUsd * CREDIT_MULTIPLIER);
  const ledgerPressure = Math.min(1, ledger.totalEvents / 500);
  const creditsCommitted = Math.round(
    Math.min(creditsTotal, creditsTotal * (0.12 + ledgerPressure * 0.38))
  );
  const escrowLockedCredits = Math.round(lockedUsd * CREDIT_MULTIPLIER);
  const creditsAvailable = Math.max(0, creditsTotal - creditsCommitted - escrowLockedCredits);

  const riskBudget = Math.round(
    creditsTotal * (0.08 + (passRate ?? 0.8) * 0.12)
  );

  return {
    collateralUsd,
    creditsTotal,
    creditsAvailable,
    creditsCommitted,
    escrowLockedUsd: lockedUsd,
    escrowOrders: orderCount,
    riskBudget,
    riskLabel: computeRiskLabel(passRate),
    gatePassRate: passRate,
    ledger,
    asOf: new Date().toISOString(),
  };
}

export function setCollateralUsd(value: number): void {
  writeCollateralUsd(value);
}

export function adjustCollateralUsd(delta: number): void {
  const current = readCollateralUsd();
  writeCollateralUsd(current + delta);
}
