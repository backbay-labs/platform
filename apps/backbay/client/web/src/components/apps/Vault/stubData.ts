import type { VaultState, TierUpgradeRequirement } from '@/types/entities';

export const stubVaultState: VaultState = {
  collateral_deposited: 5000,
  collateral_locked: 1200,
  collateral_available: 3800,
  credits_balance: 2340,
  burn_rate: 12.4,
  trust_tier: 'silver',
  max_exposure: 10000,
  current_exposure: 7200,
  max_parallel_jobs: 4,
  active_jobs: 2,
  slashing_at_risk: 240,
  policy_violations: 0,
  disputes_pending: 1,
  pending_withdrawals: [
    {
      id: 'WTH-001',
      amount: 500,
      requested_at: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
      available_at: new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString(),
    },
  ],
};

export const stubTierUpgradeRequirements: TierUpgradeRequirement[] = [
  { label: 'Stake additional collateral', current: 0, required: 2500, met: false },
  { label: 'Maintain clean record (days)', current: 30, required: 30, met: true },
  { label: 'Complete verified runs', current: 42, required: 50, met: false },
];
