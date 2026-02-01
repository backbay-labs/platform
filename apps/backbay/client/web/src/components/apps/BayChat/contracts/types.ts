/**
 * Speakeasy Smart Contract Interfaces
 *
 * TypeScript interfaces for the Speakeasy staking and bounty contracts.
 * These will eventually connect to Base L2 smart contracts.
 */

// =============================================================================
// Common Types
// =============================================================================

/** Ethereum address (0x prefixed) */
export type Address = `0x${string}`;

/** Transaction hash */
export type TxHash = `0x${string}`;

/** Wei amount as bigint */
export type Wei = bigint;

/** Timestamp in seconds (Unix epoch) */
export type UnixTimestamp = number;

// =============================================================================
// Staking Tiers
// =============================================================================

export enum StakingTier {
  Free = 0,
  Bronze = 1,
  Silver = 2,
  Gold = 3,
}

/** Stake amounts in ETH (as bigint wei) */
export const TIER_STAKES: Record<StakingTier, Wei> = {
  [StakingTier.Free]: BigInt(0),
  [StakingTier.Bronze]: BigInt('10000000000000000'), // 0.01 ETH
  [StakingTier.Silver]: BigInt('100000000000000000'), // 0.1 ETH
  [StakingTier.Gold]: BigInt('1000000000000000000'), // 1 ETH
};

/** Tier names for display */
export const TIER_NAMES: Record<StakingTier, string> = {
  [StakingTier.Free]: 'Free',
  [StakingTier.Bronze]: 'Bronze',
  [StakingTier.Silver]: 'Silver',
  [StakingTier.Gold]: 'Gold',
};

// =============================================================================
// Speakeasy Types
// =============================================================================

export interface Speakeasy {
  /** Unique speakeasy ID (bytes32 hash) */
  id: string;
  /** Display name */
  name: string;
  /** Required staking tier to join */
  tier: StakingTier;
  /** Creator address */
  owner: Address;
  /** Total staked amount */
  totalStaked: Wei;
  /** Number of members */
  memberCount: number;
  /** Creation timestamp */
  createdAt: UnixTimestamp;
  /** Whether the speakeasy is active */
  active: boolean;
}

export interface SpeakeasyMember {
  /** Member address */
  address: Address;
  /** Amount staked */
  stakedAmount: Wei;
  /** Join timestamp */
  joinedAt: UnixTimestamp;
}

// =============================================================================
// Bounty Types
// =============================================================================

export enum BountyStatus {
  /** Bounty is open for claims */
  Open = 'open',
  /** Someone has claimed to work on it */
  Claimed = 'claimed',
  /** Solution has been submitted, awaiting verification */
  Submitted = 'submitted',
  /** Verified and funds released */
  Settled = 'settled',
  /** Bounty expired or cancelled */
  Cancelled = 'cancelled',
}

export interface Bounty {
  /** Unique bounty ID */
  id: string;
  /** Parent speakeasy ID */
  speakeasyId: string;
  /** Bounty creator */
  creator: Address;
  /** Description of the work */
  description: string;
  /** Reward amount in wei */
  reward: Wei;
  /** Deadline timestamp */
  deadline: UnixTimestamp;
  /** Current status */
  status: BountyStatus;
  /** Address of who claimed it (if claimed) */
  claimant?: Address;
  /** Submitted capsule ID (if submitted) */
  capsuleId?: string;
  /** Verification verdict (if verified) */
  verdict?: BountyVerdict;
  /** Creation timestamp */
  createdAt: UnixTimestamp;
}

export interface BountyVerdict {
  /** Whether the submission passed verification */
  passed: boolean;
  /** Sentinel who verified */
  verifier: Address;
  /** Optional reason/notes */
  reason?: string;
  /** Verification timestamp */
  verifiedAt: UnixTimestamp;
}

// =============================================================================
// Contract Events
// =============================================================================

export interface SpeakeasyCreatedEvent {
  type: 'SpeakeasyCreated';
  speakeasyId: string;
  name: string;
  tier: StakingTier;
  owner: Address;
  timestamp: UnixTimestamp;
  txHash: TxHash;
}

export interface MemberJoinedEvent {
  type: 'MemberJoined';
  speakeasyId: string;
  member: Address;
  stakedAmount: Wei;
  timestamp: UnixTimestamp;
  txHash: TxHash;
}

export interface MemberLeftEvent {
  type: 'MemberLeft';
  speakeasyId: string;
  member: Address;
  unstakedAmount: Wei;
  timestamp: UnixTimestamp;
  txHash: TxHash;
}

export interface BountyCreatedEvent {
  type: 'BountyCreated';
  bountyId: string;
  speakeasyId: string;
  creator: Address;
  reward: Wei;
  deadline: UnixTimestamp;
  timestamp: UnixTimestamp;
  txHash: TxHash;
}

export interface BountyClaimedEvent {
  type: 'BountyClaimed';
  bountyId: string;
  claimant: Address;
  timestamp: UnixTimestamp;
  txHash: TxHash;
}

export interface BountySubmittedEvent {
  type: 'BountySubmitted';
  bountyId: string;
  claimant: Address;
  capsuleId: string;
  timestamp: UnixTimestamp;
  txHash: TxHash;
}

export interface BountyVerifiedEvent {
  type: 'BountyVerified';
  bountyId: string;
  verifier: Address;
  passed: boolean;
  reason?: string;
  timestamp: UnixTimestamp;
  txHash: TxHash;
}

export interface BountySettledEvent {
  type: 'BountySettled';
  bountyId: string;
  winner: Address;
  reward: Wei;
  timestamp: UnixTimestamp;
  txHash: TxHash;
}

export type SpeakeasyEvent =
  | SpeakeasyCreatedEvent
  | MemberJoinedEvent
  | MemberLeftEvent;

export type BountyEvent =
  | BountyCreatedEvent
  | BountyClaimedEvent
  | BountySubmittedEvent
  | BountyVerifiedEvent
  | BountySettledEvent;

export type ContractEvent = SpeakeasyEvent | BountyEvent;

// =============================================================================
// Contract Interfaces
// =============================================================================

export interface CreateSpeakeasyParams {
  name: string;
  tier: StakingTier;
  stake: Wei;
}

export interface JoinSpeakeasyParams {
  speakeasyId: string;
  stake: Wei;
}

export interface CreateBountyParams {
  speakeasyId: string;
  description: string;
  reward: Wei;
  deadline: UnixTimestamp;
}

export interface SubmitSolutionParams {
  bountyId: string;
  capsuleId: string;
}

export interface VerifySubmissionParams {
  bountyId: string;
  passed: boolean;
  reason?: string;
}

/** Transaction result from contract calls */
export interface TxResult<T = void> {
  success: boolean;
  txHash?: TxHash;
  data?: T;
  error?: string;
}

/** Event callback type */
export type EventCallback<E extends ContractEvent = ContractEvent> = (event: E) => void;

/**
 * SpeakeasyRegistry Contract Interface
 *
 * Manages speakeasy creation, membership, and staking.
 */
export interface ISpeakeasyRegistry {
  /**
   * Create a new speakeasy
   * @param params - Name, tier, and initial stake
   * @returns Transaction result with speakeasy ID
   */
  createSpeakeasy(params: CreateSpeakeasyParams): Promise<TxResult<string>>;

  /**
   * Join an existing speakeasy with required stake
   * @param params - Speakeasy ID and stake amount
   * @returns Transaction result
   */
  joinSpeakeasy(params: JoinSpeakeasyParams): Promise<TxResult>;

  /**
   * Leave a speakeasy and unstake funds
   * @param speakeasyId - ID of speakeasy to leave
   * @returns Transaction result with unstaked amount
   */
  leaveSpeakeasy(speakeasyId: string): Promise<TxResult<Wei>>;

  /**
   * Get speakeasy details
   * @param speakeasyId - Speakeasy ID
   * @returns Speakeasy info or null if not found
   */
  getSpeakeasy(speakeasyId: string): Promise<Speakeasy | null>;

  /**
   * List all speakeasies
   * @returns Array of all speakeasies
   */
  listSpeakeasies(): Promise<Speakeasy[]>;

  /**
   * Get members of a speakeasy
   * @param speakeasyId - Speakeasy ID
   * @returns Array of members
   */
  getMembers(speakeasyId: string): Promise<SpeakeasyMember[]>;

  /**
   * Check if address is member of speakeasy
   * @param speakeasyId - Speakeasy ID
   * @param address - Address to check
   * @returns True if member
   */
  isMember(speakeasyId: string, address: Address): Promise<boolean>;

  /**
   * Get user's staked amount in a speakeasy
   * @param speakeasyId - Speakeasy ID
   * @param address - User address
   * @returns Staked amount
   */
  getStakedAmount(speakeasyId: string, address: Address): Promise<Wei>;

  /**
   * Subscribe to registry events
   * @param callback - Event handler
   * @returns Unsubscribe function
   */
  onEvent(callback: EventCallback<SpeakeasyEvent>): () => void;
}

/**
 * SpeakeasyBounty Contract Interface
 *
 * Manages bounty creation, claims, submissions, and settlement.
 */
export interface ISpeakeasyBounty {
  /**
   * Create a new bounty
   * @param params - Speakeasy ID, description, reward, deadline
   * @returns Transaction result with bounty ID
   */
  createBounty(params: CreateBountyParams): Promise<TxResult<string>>;

  /**
   * Claim a bounty to work on it
   * @param bountyId - ID of bounty to claim
   * @returns Transaction result
   */
  claimBounty(bountyId: string): Promise<TxResult>;

  /**
   * Submit a Run Capsule as solution
   * @param params - Bounty ID and capsule ID
   * @returns Transaction result
   */
  submitSolution(params: SubmitSolutionParams): Promise<TxResult>;

  /**
   * Verify a submission (sentinel only)
   * @param params - Bounty ID and verdict
   * @returns Transaction result
   */
  verifySubmission(params: VerifySubmissionParams): Promise<TxResult>;

  /**
   * Settle bounty and release funds to winner
   * @param bountyId - ID of bounty to settle
   * @returns Transaction result
   */
  settleBounty(bountyId: string): Promise<TxResult>;

  /**
   * Cancel an open bounty (creator only)
   * @param bountyId - ID of bounty to cancel
   * @returns Transaction result with refunded amount
   */
  cancelBounty(bountyId: string): Promise<TxResult<Wei>>;

  /**
   * Get bounty details
   * @param bountyId - Bounty ID
   * @returns Bounty info or null if not found
   */
  getBounty(bountyId: string): Promise<Bounty | null>;

  /**
   * List bounties for a speakeasy
   * @param speakeasyId - Speakeasy ID
   * @param status - Optional status filter
   * @returns Array of bounties
   */
  listBounties(speakeasyId: string, status?: BountyStatus): Promise<Bounty[]>;

  /**
   * Get bounties created by an address
   * @param creator - Creator address
   * @returns Array of bounties
   */
  getBountiesByCreator(creator: Address): Promise<Bounty[]>;

  /**
   * Get bounties claimed by an address
   * @param claimant - Claimant address
   * @returns Array of bounties
   */
  getBountiesByClaimant(claimant: Address): Promise<Bounty[]>;

  /**
   * Subscribe to bounty events
   * @param callback - Event handler
   * @param speakeasyId - Optional filter by speakeasy
   * @returns Unsubscribe function
   */
  onEvent(callback: EventCallback<BountyEvent>, speakeasyId?: string): () => void;
}
