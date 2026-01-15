/**
 * Vault balance snapshot types.
 */

export interface VaultLedgerPulse {
  totalEvents: number;
  runsStarted: number;
  gatesPassed: number;
  gatesFailed: number;
  policyViolations: number;
}

export interface VaultSnapshot {
  collateralUsd: number;
  creditsTotal: number;
  creditsAvailable: number;
  creditsCommitted: number;
  escrowLockedUsd: number;
  escrowOrders: number;
  riskBudget: number;
  riskLabel: string;
  gatePassRate: number | null;
  ledger: VaultLedgerPulse;
  asOf: string;
}
