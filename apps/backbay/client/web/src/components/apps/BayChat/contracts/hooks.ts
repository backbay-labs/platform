/**
 * React Hooks for Speakeasy Contracts
 *
 * Provides reactive access to speakeasy registry and bounty contracts.
 * Uses mock implementations for now, will switch to real contracts later.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  mockSpeakeasyRegistry,
  mockSpeakeasyBounty,
  getMockUserAddress,
} from './mocks';
import type {
  Address,
  Wei,
  Speakeasy,
  SpeakeasyMember,
  Bounty,
  SpeakeasyEvent,
  BountyEvent,
  CreateSpeakeasyParams,
  JoinSpeakeasyParams,
  CreateBountyParams,
  SubmitSolutionParams,
  VerifySubmissionParams,
  TxResult,
} from './types';
import { StakingTier, BountyStatus, TIER_STAKES, TIER_NAMES } from './types';

// =============================================================================
// Types
// =============================================================================

export interface UseSpeakeasyRegistryState {
  /** All speakeasies */
  speakeasies: Speakeasy[];
  /** Loading state */
  loading: boolean;
  /** Error state */
  error: Error | null;
  /** Current user address */
  userAddress: Address;
}

export interface UseSpeakeasyRegistryActions {
  /** Create a new speakeasy */
  createSpeakeasy: (params: CreateSpeakeasyParams) => Promise<TxResult<string>>;
  /** Join a speakeasy */
  joinSpeakeasy: (params: JoinSpeakeasyParams) => Promise<TxResult>;
  /** Leave a speakeasy */
  leaveSpeakeasy: (speakeasyId: string) => Promise<TxResult<Wei>>;
  /** Get speakeasy details */
  getSpeakeasy: (speakeasyId: string) => Promise<Speakeasy | null>;
  /** Get members of a speakeasy */
  getMembers: (speakeasyId: string) => Promise<SpeakeasyMember[]>;
  /** Check if current user is member */
  isMember: (speakeasyId: string) => Promise<boolean>;
  /** Refresh the speakeasy list */
  refresh: () => Promise<void>;
}

export type UseSpeakeasyRegistryReturn = UseSpeakeasyRegistryState & UseSpeakeasyRegistryActions;

export interface UseBountiesState {
  /** Bounties for the speakeasy */
  bounties: Bounty[];
  /** Loading state */
  loading: boolean;
  /** Error state */
  error: Error | null;
}

export interface UseBountiesActions {
  /** Create a new bounty */
  createBounty: (params: Omit<CreateBountyParams, 'speakeasyId'>) => Promise<TxResult<string>>;
  /** Claim a bounty */
  claimBounty: (bountyId: string) => Promise<TxResult>;
  /** Submit a solution */
  submitSolution: (params: SubmitSolutionParams) => Promise<TxResult>;
  /** Verify a submission */
  verifySubmission: (params: VerifySubmissionParams) => Promise<TxResult>;
  /** Settle a bounty */
  settleBounty: (bountyId: string) => Promise<TxResult>;
  /** Cancel a bounty */
  cancelBounty: (bountyId: string) => Promise<TxResult<Wei>>;
  /** Get bounty details */
  getBounty: (bountyId: string) => Promise<Bounty | null>;
  /** Filter bounties by status */
  filterByStatus: (status: BountyStatus | null) => void;
  /** Refresh bounties */
  refresh: () => Promise<void>;
}

export type UseBountiesReturn = UseBountiesState & UseBountiesActions;

export interface UseBountiesOptions {
  /** Initial status filter */
  status?: BountyStatus;
  /** Enable real-time updates */
  realtime?: boolean;
}

// =============================================================================
// useSpeakeasyRegistry Hook
// =============================================================================

export function useSpeakeasyRegistry(): UseSpeakeasyRegistryReturn {
  const [speakeasies, setSpeakeasies] = useState<Speakeasy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const userAddress = useMemo(() => getMockUserAddress(), []);

  // Fetch speakeasies
  const fetchSpeakeasies = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const list = await mockSpeakeasyRegistry.listSpeakeasies();
      setSpeakeasies(list);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch speakeasies'));
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial fetch
  useEffect(() => {
    fetchSpeakeasies();
  }, [fetchSpeakeasies]);

  // Subscribe to events
  useEffect(() => {
    const unsubscribe = mockSpeakeasyRegistry.onEvent((event: SpeakeasyEvent) => {
      // Update local state based on events
      switch (event.type) {
        case 'SpeakeasyCreated':
          // Refetch to get full speakeasy data
          fetchSpeakeasies();
          break;
        case 'MemberJoined':
        case 'MemberLeft':
          // Update member count for affected speakeasy
          setSpeakeasies((prev) =>
            prev.map((s) => {
              if (s.id !== event.speakeasyId) return s;
              return {
                ...s,
                memberCount:
                  event.type === 'MemberJoined'
                    ? s.memberCount + 1
                    : s.memberCount - 1,
                totalStaked:
                  event.type === 'MemberJoined'
                    ? s.totalStaked + event.stakedAmount
                    : s.totalStaked - event.unstakedAmount,
              };
            })
          );
          break;
      }
    });

    return unsubscribe;
  }, [fetchSpeakeasies]);

  // Actions
  const createSpeakeasy = useCallback(
    async (params: CreateSpeakeasyParams): Promise<TxResult<string>> => {
      const result = await mockSpeakeasyRegistry.createSpeakeasy(params);
      if (result.success) {
        await fetchSpeakeasies();
      }
      return result;
    },
    [fetchSpeakeasies]
  );

  const joinSpeakeasy = useCallback(
    async (params: JoinSpeakeasyParams): Promise<TxResult> => {
      return mockSpeakeasyRegistry.joinSpeakeasy(params);
    },
    []
  );

  const leaveSpeakeasy = useCallback(
    async (speakeasyId: string): Promise<TxResult<Wei>> => {
      return mockSpeakeasyRegistry.leaveSpeakeasy(speakeasyId);
    },
    []
  );

  const getSpeakeasy = useCallback(
    async (speakeasyId: string): Promise<Speakeasy | null> => {
      return mockSpeakeasyRegistry.getSpeakeasy(speakeasyId);
    },
    []
  );

  const getMembers = useCallback(
    async (speakeasyId: string): Promise<SpeakeasyMember[]> => {
      return mockSpeakeasyRegistry.getMembers(speakeasyId);
    },
    []
  );

  const isMember = useCallback(
    async (speakeasyId: string): Promise<boolean> => {
      return mockSpeakeasyRegistry.isMember(speakeasyId, userAddress);
    },
    [userAddress]
  );

  return {
    speakeasies,
    loading,
    error,
    userAddress,
    createSpeakeasy,
    joinSpeakeasy,
    leaveSpeakeasy,
    getSpeakeasy,
    getMembers,
    isMember,
    refresh: fetchSpeakeasies,
  };
}

// =============================================================================
// useBounties Hook
// =============================================================================

export function useBounties(
  speakeasyId: string,
  options: UseBountiesOptions = {}
): UseBountiesReturn {
  const { status: initialStatus, realtime = true } = options;

  const [allBounties, setAllBounties] = useState<Bounty[]>([]);
  const [statusFilter, setStatusFilter] = useState<BountyStatus | null>(initialStatus ?? null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  // Filter bounties by status
  const bounties = useMemo(() => {
    if (!statusFilter) return allBounties;
    return allBounties.filter((b) => b.status === statusFilter);
  }, [allBounties, statusFilter]);

  // Fetch bounties
  const fetchBounties = useCallback(async () => {
    if (!speakeasyId) return;

    setLoading(true);
    setError(null);

    try {
      const list = await mockSpeakeasyBounty.listBounties(speakeasyId);
      setAllBounties(list);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch bounties'));
    } finally {
      setLoading(false);
    }
  }, [speakeasyId]);

  // Initial fetch
  useEffect(() => {
    fetchBounties();
  }, [fetchBounties]);

  // Subscribe to events
  useEffect(() => {
    if (!realtime || !speakeasyId) return;

    const unsubscribe = mockSpeakeasyBounty.onEvent((event: BountyEvent) => {
      // Update local state based on events
      switch (event.type) {
        case 'BountyCreated':
          // Refetch to get full bounty data
          fetchBounties();
          break;
        case 'BountyClaimed':
          setAllBounties((prev) =>
            prev.map((b) =>
              b.id === event.bountyId
                ? { ...b, status: BountyStatus.Claimed, claimant: event.claimant }
                : b
            )
          );
          break;
        case 'BountySubmitted':
          setAllBounties((prev) =>
            prev.map((b) =>
              b.id === event.bountyId
                ? { ...b, status: BountyStatus.Submitted, capsuleId: event.capsuleId }
                : b
            )
          );
          break;
        case 'BountyVerified':
          if (!event.passed) {
            // Failed verification - bounty reopens
            setAllBounties((prev) =>
              prev.map((b) =>
                b.id === event.bountyId
                  ? {
                      ...b,
                      status: BountyStatus.Open,
                      claimant: undefined,
                      capsuleId: undefined,
                      verdict: {
                        passed: false,
                        verifier: event.verifier,
                        reason: event.reason,
                        verifiedAt: event.timestamp,
                      },
                    }
                  : b
              )
            );
          } else {
            setAllBounties((prev) =>
              prev.map((b) =>
                b.id === event.bountyId
                  ? {
                      ...b,
                      verdict: {
                        passed: true,
                        verifier: event.verifier,
                        reason: event.reason,
                        verifiedAt: event.timestamp,
                      },
                    }
                  : b
              )
            );
          }
          break;
        case 'BountySettled':
          setAllBounties((prev) =>
            prev.map((b) =>
              b.id === event.bountyId ? { ...b, status: BountyStatus.Settled } : b
            )
          );
          break;
      }
    }, speakeasyId);

    return unsubscribe;
  }, [speakeasyId, realtime, fetchBounties]);

  // Actions
  const createBounty = useCallback(
    async (params: Omit<CreateBountyParams, 'speakeasyId'>): Promise<TxResult<string>> => {
      const result = await mockSpeakeasyBounty.createBounty({
        ...params,
        speakeasyId,
      });
      if (result.success) {
        await fetchBounties();
      }
      return result;
    },
    [speakeasyId, fetchBounties]
  );

  const claimBounty = useCallback(
    async (bountyId: string): Promise<TxResult> => {
      return mockSpeakeasyBounty.claimBounty(bountyId);
    },
    []
  );

  const submitSolution = useCallback(
    async (params: SubmitSolutionParams): Promise<TxResult> => {
      return mockSpeakeasyBounty.submitSolution(params);
    },
    []
  );

  const verifySubmission = useCallback(
    async (params: VerifySubmissionParams): Promise<TxResult> => {
      return mockSpeakeasyBounty.verifySubmission(params);
    },
    []
  );

  const settleBounty = useCallback(
    async (bountyId: string): Promise<TxResult> => {
      return mockSpeakeasyBounty.settleBounty(bountyId);
    },
    []
  );

  const cancelBounty = useCallback(
    async (bountyId: string): Promise<TxResult<Wei>> => {
      const result = await mockSpeakeasyBounty.cancelBounty(bountyId);
      if (result.success) {
        setAllBounties((prev) =>
          prev.map((b) =>
            b.id === bountyId ? { ...b, status: BountyStatus.Cancelled } : b
          )
        );
      }
      return result;
    },
    []
  );

  const getBounty = useCallback(
    async (bountyId: string): Promise<Bounty | null> => {
      return mockSpeakeasyBounty.getBounty(bountyId);
    },
    []
  );

  const filterByStatus = useCallback((status: BountyStatus | null) => {
    setStatusFilter(status);
  }, []);

  return {
    bounties,
    loading,
    error,
    createBounty,
    claimBounty,
    submitSolution,
    verifySubmission,
    settleBounty,
    cancelBounty,
    getBounty,
    filterByStatus,
    refresh: fetchBounties,
  };
}

// =============================================================================
// Utility Hooks
// =============================================================================

/**
 * Hook to get staking tier info
 */
export function useStakingTiers() {
  return useMemo(
    () => ({
      tiers: Object.values(StakingTier).filter((t) => typeof t === 'number') as StakingTier[],
      stakes: TIER_STAKES,
      names: TIER_NAMES,
      getStake: (tier: StakingTier) => TIER_STAKES[tier],
      getName: (tier: StakingTier) => TIER_NAMES[tier],
      formatStake: (stake: Wei) => {
        const eth = Number(stake) / 1e18;
        return `${eth} ETH`;
      },
    }),
    []
  );
}

/**
 * Hook to get user's membership status across speakeasies
 */
export function useUserMemberships() {
  const { speakeasies, userAddress } = useSpeakeasyRegistry();
  const [memberships, setMemberships] = useState<Map<string, boolean>>(new Map());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function checkMemberships() {
      setLoading(true);
      const results = new Map<string, boolean>();

      await Promise.all(
        speakeasies.map(async (s) => {
          const isMember = await mockSpeakeasyRegistry.isMember(s.id, userAddress);
          results.set(s.id, isMember);
        })
      );

      setMemberships(results);
      setLoading(false);
    }

    if (speakeasies.length > 0) {
      checkMemberships();
    }
  }, [speakeasies, userAddress]);

  return {
    memberships,
    loading,
    isMember: (speakeasyId: string) => memberships.get(speakeasyId) ?? false,
    getMySpeakeasies: () =>
      speakeasies.filter((s) => memberships.get(s.id) === true),
  };
}

/**
 * Hook for user's active bounties (claimed by user)
 */
export function useMyBounties() {
  const [bounties, setBounties] = useState<Bounty[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const userAddress = useMemo(() => getMockUserAddress(), []);

  useEffect(() => {
    async function fetchMyBounties() {
      setLoading(true);
      setError(null);

      try {
        const claimed = await mockSpeakeasyBounty.getBountiesByClaimant(userAddress);
        const created = await mockSpeakeasyBounty.getBountiesByCreator(userAddress);

        // Combine and dedupe
        const all = [...claimed, ...created];
        const unique = Array.from(new Map(all.map((b) => [b.id, b])).values());

        setBounties(unique);
      } catch (err) {
        setError(err instanceof Error ? err : new Error('Failed to fetch bounties'));
      } finally {
        setLoading(false);
      }
    }

    fetchMyBounties();
  }, [userAddress]);

  return {
    bounties,
    loading,
    error,
    claimedBounties: bounties.filter((b) => b.claimant === userAddress),
    createdBounties: bounties.filter((b) => b.creator === userAddress),
  };
}
