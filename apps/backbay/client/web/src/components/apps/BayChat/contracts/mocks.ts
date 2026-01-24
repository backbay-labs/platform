/**
 * Mock Implementations for Speakeasy Contracts
 *
 * In-memory state that mimics contract behavior with simulated transaction delays.
 * Will be replaced with actual Web3 contract calls when connecting to Base L2.
 */

import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import type {
  Address,
  TxHash,
  Wei,
  UnixTimestamp,
  Speakeasy,
  SpeakeasyMember,
  Bounty,
  BountyVerdict,
  SpeakeasyEvent,
  BountyEvent,
  CreateSpeakeasyParams,
  JoinSpeakeasyParams,
  CreateBountyParams,
  SubmitSolutionParams,
  VerifySubmissionParams,
  TxResult,
  EventCallback,
  ISpeakeasyRegistry,
  ISpeakeasyBounty,
} from './types';
import { StakingTier, BountyStatus, TIER_STAKES } from './types';

// =============================================================================
// Helpers
// =============================================================================

/** Generate a mock transaction hash */
function generateTxHash(): TxHash {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return `0x${bytesToHex(bytes)}` as TxHash;
}

/** Generate a deterministic ID from inputs */
function generateId(...parts: string[]): string {
  const hash = sha256(utf8ToBytes(parts.join('|')));
  return bytesToHex(hash);
}

/** Get current Unix timestamp */
function now(): UnixTimestamp {
  return Math.floor(Date.now() / 1000);
}

/** Simulate transaction delay (500-1500ms) */
function simulateDelay(): Promise<void> {
  const delay = 500 + Math.random() * 1000;
  return new Promise((resolve) => setTimeout(resolve, delay));
}

/** Default mock address for current user */
const DEFAULT_USER: Address = '0x742d35Cc6634C0532925a3b844Bc9e7595f1b2b0';

// =============================================================================
// Mock State Store
// =============================================================================

interface MockState {
  speakeasies: Map<string, Speakeasy>;
  members: Map<string, Map<Address, SpeakeasyMember>>;
  bounties: Map<string, Bounty>;
  userAddress: Address;
}

function createInitialState(): MockState {
  const state: MockState = {
    speakeasies: new Map(),
    members: new Map(),
    bounties: new Map(),
    userAddress: DEFAULT_USER,
  };

  // Seed with example speakeasies
  const seededSpeakeasies: Array<Omit<Speakeasy, 'id'>> = [
    {
      name: 'Backbay Builders',
      tier: StakingTier.Bronze,
      owner: DEFAULT_USER,
      totalStaked: TIER_STAKES[StakingTier.Bronze] * BigInt(3),
      memberCount: 3,
      createdAt: now() - 86400 * 7, // 7 days ago
      active: true,
    },
    {
      name: 'AI Agents Guild',
      tier: StakingTier.Silver,
      owner: '0x1234567890abcdef1234567890abcdef12345678' as Address,
      totalStaked: TIER_STAKES[StakingTier.Silver] * BigInt(5),
      memberCount: 5,
      createdAt: now() - 86400 * 14, // 14 days ago
      active: true,
    },
    {
      name: 'Imperium Council',
      tier: StakingTier.Gold,
      owner: '0xabcdef1234567890abcdef1234567890abcdef12' as Address,
      totalStaked: TIER_STAKES[StakingTier.Gold] * BigInt(2),
      memberCount: 2,
      createdAt: now() - 86400 * 30, // 30 days ago
      active: true,
    },
  ];

  seededSpeakeasies.forEach((s, i) => {
    const id = generateId('speakeasy', s.name, s.owner);
    state.speakeasies.set(id, { ...s, id });
    state.members.set(id, new Map());

    // Add owner as first member
    state.members.get(id)!.set(s.owner, {
      address: s.owner,
      stakedAmount: TIER_STAKES[s.tier],
      joinedAt: s.createdAt,
    });

    // Add DEFAULT_USER as member of first speakeasy
    if (i === 0 && s.owner !== DEFAULT_USER) {
      state.members.get(id)!.set(DEFAULT_USER, {
        address: DEFAULT_USER,
        stakedAmount: TIER_STAKES[s.tier],
        joinedAt: s.createdAt + 3600,
      });
    }
  });

  // Seed with example bounties
  const speakeasyEntries = Array.from(state.speakeasies.entries());
  const firstSpeakeasyId = speakeasyEntries.length > 0 ? speakeasyEntries[0][0] : '';
  const seededBounties: Array<Omit<Bounty, 'id'>> = [
    {
      speakeasyId: firstSpeakeasyId,
      creator: DEFAULT_USER,
      description: 'Implement dark mode toggle for the chat interface',
      reward: BigInt('50000000000000000'), // 0.05 ETH
      deadline: now() + 86400 * 7,
      status: BountyStatus.Open,
      createdAt: now() - 3600,
    },
    {
      speakeasyId: firstSpeakeasyId,
      creator: '0x1234567890abcdef1234567890abcdef12345678' as Address,
      description: 'Fix memory leak in sentinel response handler',
      reward: BigInt('100000000000000000'), // 0.1 ETH
      deadline: now() + 86400 * 3,
      status: BountyStatus.Claimed,
      claimant: DEFAULT_USER,
      createdAt: now() - 7200,
    },
  ];

  seededBounties.forEach((b) => {
    const id = generateId('bounty', b.speakeasyId, b.creator, b.createdAt.toString());
    state.bounties.set(id, { ...b, id });
  });

  return state;
}

// Global mock state (singleton for now, could be made into context later)
let mockState = createInitialState();

/** Reset mock state to initial values (useful for testing) */
export function resetMockState(): void {
  mockState = createInitialState();
}

/** Set the current user address */
export function setMockUserAddress(address: Address): void {
  mockState.userAddress = address;
}

/** Get the current user address */
export function getMockUserAddress(): Address {
  return mockState.userAddress;
}

// =============================================================================
// Event Emitter
// =============================================================================

type Listener<E> = (event: E) => void;

class EventEmitter<E> {
  private listeners: Set<Listener<E>> = new Set();

  subscribe(callback: Listener<E>): () => void {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  emit(event: E): void {
    this.listeners.forEach((listener) => {
      try {
        listener(event);
      } catch (err) {
        console.error('Event listener error:', err);
      }
    });
  }
}

const speakeasyEvents = new EventEmitter<SpeakeasyEvent>();
const bountyEvents = new EventEmitter<BountyEvent>();

// =============================================================================
// Mock SpeakeasyRegistry Implementation
// =============================================================================

export class MockSpeakeasyRegistry implements ISpeakeasyRegistry {
  async createSpeakeasy(params: CreateSpeakeasyParams): Promise<TxResult<string>> {
    await simulateDelay();

    const { name, tier, stake } = params;
    const userAddress = mockState.userAddress;

    // Validate tier stake
    const requiredStake = TIER_STAKES[tier];
    if (stake < requiredStake) {
      return {
        success: false,
        error: `Insufficient stake. Required: ${requiredStake}, provided: ${stake}`,
      };
    }

    // Check for duplicate name
    const existingSpeakeasies = Array.from(mockState.speakeasies.values());
    for (let i = 0; i < existingSpeakeasies.length; i++) {
      const s = existingSpeakeasies[i];
      if (s.name.toLowerCase() === name.toLowerCase()) {
        return {
          success: false,
          error: 'Speakeasy name already exists',
        };
      }
    }

    const id = generateId('speakeasy', name, userAddress, now().toString());
    const txHash = generateTxHash();
    const timestamp = now();

    const speakeasy: Speakeasy = {
      id,
      name,
      tier,
      owner: userAddress,
      totalStaked: stake,
      memberCount: 1,
      createdAt: timestamp,
      active: true,
    };

    mockState.speakeasies.set(id, speakeasy);
    mockState.members.set(id, new Map());
    mockState.members.get(id)!.set(userAddress, {
      address: userAddress,
      stakedAmount: stake,
      joinedAt: timestamp,
    });

    speakeasyEvents.emit({
      type: 'SpeakeasyCreated',
      speakeasyId: id,
      name,
      tier,
      owner: userAddress,
      timestamp,
      txHash,
    });

    return { success: true, txHash, data: id };
  }

  async joinSpeakeasy(params: JoinSpeakeasyParams): Promise<TxResult> {
    await simulateDelay();

    const { speakeasyId, stake } = params;
    const userAddress = mockState.userAddress;

    const speakeasy = mockState.speakeasies.get(speakeasyId);
    if (!speakeasy) {
      return { success: false, error: 'Speakeasy not found' };
    }

    if (!speakeasy.active) {
      return { success: false, error: 'Speakeasy is not active' };
    }

    const requiredStake = TIER_STAKES[speakeasy.tier];
    if (stake < requiredStake) {
      return {
        success: false,
        error: `Insufficient stake. Required: ${requiredStake}, provided: ${stake}`,
      };
    }

    const members = mockState.members.get(speakeasyId)!;
    if (members.has(userAddress)) {
      return { success: false, error: 'Already a member' };
    }

    const txHash = generateTxHash();
    const timestamp = now();

    members.set(userAddress, {
      address: userAddress,
      stakedAmount: stake,
      joinedAt: timestamp,
    });

    speakeasy.memberCount += 1;
    speakeasy.totalStaked += stake;

    speakeasyEvents.emit({
      type: 'MemberJoined',
      speakeasyId,
      member: userAddress,
      stakedAmount: stake,
      timestamp,
      txHash,
    });

    return { success: true, txHash };
  }

  async leaveSpeakeasy(speakeasyId: string): Promise<TxResult<Wei>> {
    await simulateDelay();

    const userAddress = mockState.userAddress;
    const speakeasy = mockState.speakeasies.get(speakeasyId);

    if (!speakeasy) {
      return { success: false, error: 'Speakeasy not found' };
    }

    const members = mockState.members.get(speakeasyId)!;
    const member = members.get(userAddress);

    if (!member) {
      return { success: false, error: 'Not a member' };
    }

    if (speakeasy.owner === userAddress && speakeasy.memberCount > 1) {
      return { success: false, error: 'Owner cannot leave while other members exist' };
    }

    const txHash = generateTxHash();
    const timestamp = now();
    const unstakedAmount = member.stakedAmount;

    members.delete(userAddress);
    speakeasy.memberCount -= 1;
    speakeasy.totalStaked -= unstakedAmount;

    // Deactivate speakeasy if no members left
    if (speakeasy.memberCount === 0) {
      speakeasy.active = false;
    }

    speakeasyEvents.emit({
      type: 'MemberLeft',
      speakeasyId,
      member: userAddress,
      unstakedAmount,
      timestamp,
      txHash,
    });

    return { success: true, txHash, data: unstakedAmount };
  }

  async getSpeakeasy(speakeasyId: string): Promise<Speakeasy | null> {
    await simulateDelay();
    return mockState.speakeasies.get(speakeasyId) ?? null;
  }

  async listSpeakeasies(): Promise<Speakeasy[]> {
    await simulateDelay();
    return Array.from(mockState.speakeasies.values()).filter((s) => s.active);
  }

  async getMembers(speakeasyId: string): Promise<SpeakeasyMember[]> {
    await simulateDelay();
    const members = mockState.members.get(speakeasyId);
    if (!members) return [];
    return Array.from(members.values());
  }

  async isMember(speakeasyId: string, address: Address): Promise<boolean> {
    const members = mockState.members.get(speakeasyId);
    if (!members) return false;
    return members.has(address);
  }

  async getStakedAmount(speakeasyId: string, address: Address): Promise<Wei> {
    const members = mockState.members.get(speakeasyId);
    if (!members) return BigInt(0);
    return members.get(address)?.stakedAmount ?? BigInt(0);
  }

  onEvent(callback: EventCallback<SpeakeasyEvent>): () => void {
    return speakeasyEvents.subscribe(callback);
  }
}

// =============================================================================
// Mock SpeakeasyBounty Implementation
// =============================================================================

export class MockSpeakeasyBounty implements ISpeakeasyBounty {
  async createBounty(params: CreateBountyParams): Promise<TxResult<string>> {
    await simulateDelay();

    const { speakeasyId, description, reward, deadline } = params;
    const userAddress = mockState.userAddress;

    // Verify speakeasy exists
    const speakeasy = mockState.speakeasies.get(speakeasyId);
    if (!speakeasy) {
      return { success: false, error: 'Speakeasy not found' };
    }

    // Verify creator is member
    const members = mockState.members.get(speakeasyId)!;
    if (!members.has(userAddress)) {
      return { success: false, error: 'Must be a member to create bounties' };
    }

    // Validate deadline
    if (deadline <= now()) {
      return { success: false, error: 'Deadline must be in the future' };
    }

    // Validate reward
    if (reward <= BigInt(0)) {
      return { success: false, error: 'Reward must be greater than 0' };
    }

    const id = generateId('bounty', speakeasyId, userAddress, now().toString());
    const txHash = generateTxHash();
    const timestamp = now();

    const bounty: Bounty = {
      id,
      speakeasyId,
      creator: userAddress,
      description,
      reward,
      deadline,
      status: BountyStatus.Open,
      createdAt: timestamp,
    };

    mockState.bounties.set(id, bounty);

    bountyEvents.emit({
      type: 'BountyCreated',
      bountyId: id,
      speakeasyId,
      creator: userAddress,
      reward,
      deadline,
      timestamp,
      txHash,
    });

    return { success: true, txHash, data: id };
  }

  async claimBounty(bountyId: string): Promise<TxResult> {
    await simulateDelay();

    const userAddress = mockState.userAddress;
    const bounty = mockState.bounties.get(bountyId);

    if (!bounty) {
      return { success: false, error: 'Bounty not found' };
    }

    if (bounty.status !== 'open') {
      return { success: false, error: `Cannot claim bounty with status: ${bounty.status}` };
    }

    if (bounty.deadline <= now()) {
      return { success: false, error: 'Bounty has expired' };
    }

    // Verify claimant is member of speakeasy
    const members = mockState.members.get(bounty.speakeasyId)!;
    if (!members.has(userAddress)) {
      return { success: false, error: 'Must be a member to claim bounties' };
    }

    // Cannot claim own bounty
    if (bounty.creator === userAddress) {
      return { success: false, error: 'Cannot claim your own bounty' };
    }

    const txHash = generateTxHash();
    const timestamp = now();

    bounty.status = BountyStatus.Claimed;
    bounty.claimant = userAddress;

    bountyEvents.emit({
      type: 'BountyClaimed',
      bountyId,
      claimant: userAddress,
      timestamp,
      txHash,
    });

    return { success: true, txHash };
  }

  async submitSolution(params: SubmitSolutionParams): Promise<TxResult> {
    await simulateDelay();

    const { bountyId, capsuleId } = params;
    const userAddress = mockState.userAddress;
    const bounty = mockState.bounties.get(bountyId);

    if (!bounty) {
      return { success: false, error: 'Bounty not found' };
    }

    if (bounty.status !== 'claimed') {
      return { success: false, error: `Cannot submit to bounty with status: ${bounty.status}` };
    }

    if (bounty.claimant !== userAddress) {
      return { success: false, error: 'Only the claimant can submit a solution' };
    }

    const txHash = generateTxHash();
    const timestamp = now();

    bounty.status = BountyStatus.Submitted;
    bounty.capsuleId = capsuleId;

    bountyEvents.emit({
      type: 'BountySubmitted',
      bountyId,
      claimant: userAddress,
      capsuleId,
      timestamp,
      txHash,
    });

    return { success: true, txHash };
  }

  async verifySubmission(params: VerifySubmissionParams): Promise<TxResult> {
    await simulateDelay();

    const { bountyId, passed, reason } = params;
    const userAddress = mockState.userAddress;
    const bounty = mockState.bounties.get(bountyId);

    if (!bounty) {
      return { success: false, error: 'Bounty not found' };
    }

    if (bounty.status !== 'submitted') {
      return { success: false, error: `Cannot verify bounty with status: ${bounty.status}` };
    }

    // In production, would verify caller is a sentinel
    // For mock, we allow any speakeasy member who isn't the claimant
    const members = mockState.members.get(bounty.speakeasyId)!;
    if (!members.has(userAddress)) {
      return { success: false, error: 'Must be a member to verify' };
    }

    if (bounty.claimant === userAddress) {
      return { success: false, error: 'Claimant cannot verify their own submission' };
    }

    const txHash = generateTxHash();
    const timestamp = now();

    const verdict: BountyVerdict = {
      passed,
      verifier: userAddress,
      reason,
      verifiedAt: timestamp,
    };

    bounty.verdict = verdict;

    // If verification failed, reopen the bounty
    if (!passed) {
      bounty.status = BountyStatus.Open;
      bounty.claimant = undefined;
      bounty.capsuleId = undefined;
    }

    bountyEvents.emit({
      type: 'BountyVerified',
      bountyId,
      verifier: userAddress,
      passed,
      reason,
      timestamp,
      txHash,
    });

    return { success: true, txHash };
  }

  async settleBounty(bountyId: string): Promise<TxResult> {
    await simulateDelay();

    const bounty = mockState.bounties.get(bountyId);

    if (!bounty) {
      return { success: false, error: 'Bounty not found' };
    }

    if (bounty.status !== 'submitted') {
      return { success: false, error: `Cannot settle bounty with status: ${bounty.status}` };
    }

    if (!bounty.verdict?.passed) {
      return { success: false, error: 'Bounty must be verified as passed before settlement' };
    }

    const txHash = generateTxHash();
    const timestamp = now();

    bounty.status = BountyStatus.Settled;

    bountyEvents.emit({
      type: 'BountySettled',
      bountyId,
      winner: bounty.claimant!,
      reward: bounty.reward,
      timestamp,
      txHash,
    });

    return { success: true, txHash };
  }

  async cancelBounty(bountyId: string): Promise<TxResult<Wei>> {
    await simulateDelay();

    const userAddress = mockState.userAddress;
    const bounty = mockState.bounties.get(bountyId);

    if (!bounty) {
      return { success: false, error: 'Bounty not found' };
    }

    if (bounty.creator !== userAddress) {
      return { success: false, error: 'Only the creator can cancel a bounty' };
    }

    if (bounty.status !== BountyStatus.Open) {
      return { success: false, error: 'Can only cancel open bounties' };
    }

    bounty.status = BountyStatus.Cancelled;

    return { success: true, txHash: generateTxHash(), data: bounty.reward };
  }

  async getBounty(bountyId: string): Promise<Bounty | null> {
    await simulateDelay();
    return mockState.bounties.get(bountyId) ?? null;
  }

  async listBounties(speakeasyId: string, status?: BountyStatus): Promise<Bounty[]> {
    await simulateDelay();

    return Array.from(mockState.bounties.values()).filter((b) => {
      if (b.speakeasyId !== speakeasyId) return false;
      if (status && b.status !== status) return false;
      return true;
    });
  }

  async getBountiesByCreator(creator: Address): Promise<Bounty[]> {
    await simulateDelay();
    return Array.from(mockState.bounties.values()).filter((b) => b.creator === creator);
  }

  async getBountiesByClaimant(claimant: Address): Promise<Bounty[]> {
    await simulateDelay();
    return Array.from(mockState.bounties.values()).filter((b) => b.claimant === claimant);
  }

  onEvent(callback: EventCallback<BountyEvent>, speakeasyId?: string): () => void {
    if (!speakeasyId) {
      return bountyEvents.subscribe(callback);
    }

    // Filter events by speakeasy
    return bountyEvents.subscribe((event) => {
      if ('speakeasyId' in event && event.speakeasyId === speakeasyId) {
        callback(event);
      } else if ('bountyId' in event) {
        // Look up bounty to check speakeasy
        const bounty = mockState.bounties.get(event.bountyId);
        if (bounty?.speakeasyId === speakeasyId) {
          callback(event);
        }
      }
    });
  }
}

// =============================================================================
// Singleton Instances
// =============================================================================

export const mockSpeakeasyRegistry = new MockSpeakeasyRegistry();
export const mockSpeakeasyBounty = new MockSpeakeasyBounty();
