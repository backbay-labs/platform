export type RealmStatus = "active" | "building" | "archived";
export type ManifestEntryKind = "folder" | "file" | "contract" | "relic" | "index";
export type ManifestAccess = "council" | "steward" | "open";
export type VaultRole = "owner" | "steward" | "council" | "viewer";
export type VaultInviteStatus = "pending" | "accepted" | "revoked";
export type VaultProposalType = "seal_entry" | "unseal_entry" | "grant_role" | "revoke_role";

export interface ManifestEntry {
  id: string;
  name: string;
  kind: ManifestEntryKind;
  size: string;
  updatedAt: string;
  access: ManifestAccess;
  sealed?: boolean;
  parentId?: string | null;
  path: string;
  storageBucket?: string | null;
  storagePath?: string | null;
  sizeBytes?: number | null;
  checksum?: string | null;
  mimeType?: string | null;
  version: number;
  versionGroupId?: string | null;
}

export interface RealmManifest {
  id: string;
  name: string;
  status: RealmStatus;
  steward: string;
  storageUsed: number;
  storageTotal: number;
  vaultId: string;
  storageBucket: string;
  sigils: string[];
  entries: ManifestEntry[];
}

export type CouncilProposalStatus = "open" | "passed" | "failed" | "expired";
export type VoteDirection = "for" | "against";

export interface CouncilVoteRecord {
  voterId: string;
  direction: VoteDirection;
  createdAt: number;
}

export interface CouncilProposal {
  id: string;
  title: string;
  realmId: string;
  proposalType: VaultProposalType;
  targetEntryId?: string | null;
  targetUserId?: string | null;
  targetRole?: VaultRole | null;
  status: CouncilProposalStatus;
  votesFor: number;
  votesAgainst: number;
  quorum: number;
  closesAt: number;
  executedAt?: number | null;
  executionError?: string | null;
  recentVotes?: CouncilVoteRecord[];
}

export interface RealmMember {
  realmId: string;
  userId: string;
  role: VaultRole;
  joinedAt: string;
}

export interface RealmInvite {
  id: string;
  realmId: string;
  invitee: string;
  role: VaultRole;
  status: VaultInviteStatus;
  inviterId: string;
  createdAt: string;
  acceptedAt?: string | null;
}

export interface AuditLogEntry {
  id: string;
  realmId: string;
  actorId: string;
  action: string;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface EntryDownload {
  url: string | null;
  expiresIn: number;
}
