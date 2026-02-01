/**
 * Speakeasy Smart Contract Module
 *
 * TypeScript interfaces and mock implementations for the Speakeasy
 * staking and bounty contracts. Will connect to Base L2 in production.
 */

// Types and Interfaces
export type {
  // Common types
  Address,
  TxHash,
  Wei,
  UnixTimestamp,
  // Speakeasy types
  Speakeasy,
  SpeakeasyMember,
  // Bounty types
  Bounty,
  BountyVerdict,
  // Params
  CreateSpeakeasyParams,
  JoinSpeakeasyParams,
  CreateBountyParams,
  SubmitSolutionParams,
  VerifySubmissionParams,
  TxResult,
  EventCallback,
  // Contract interfaces
  ISpeakeasyRegistry,
  ISpeakeasyBounty,
  // Events
  SpeakeasyCreatedEvent,
  MemberJoinedEvent,
  MemberLeftEvent,
  BountyCreatedEvent,
  BountyClaimedEvent,
  BountySubmittedEvent,
  BountyVerifiedEvent,
  BountySettledEvent,
  SpeakeasyEvent,
  BountyEvent,
  ContractEvent,
} from './types';

export { StakingTier, BountyStatus, TIER_STAKES, TIER_NAMES } from './types';

// Mock implementations
export {
  MockSpeakeasyRegistry,
  MockSpeakeasyBounty,
  mockSpeakeasyRegistry,
  mockSpeakeasyBounty,
  resetMockState,
  setMockUserAddress,
  getMockUserAddress,
} from './mocks';

// React hooks
export {
  useSpeakeasyRegistry,
  useBounties,
  useStakingTiers,
  useUserMemberships,
  useMyBounties,
} from './hooks';

export type {
  UseSpeakeasyRegistryState,
  UseSpeakeasyRegistryActions,
  UseSpeakeasyRegistryReturn,
  UseBountiesState,
  UseBountiesActions,
  UseBountiesReturn,
  UseBountiesOptions,
} from './hooks';
