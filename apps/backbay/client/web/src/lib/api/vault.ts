import { del, get, patch, post } from './client';
import type {
  AuditLogEntry,
  CouncilProposal,
  CouncilVoteRecord,
  ManifestEntry,
  ManifestEntryKind,
  RealmInvite,
  RealmMember,
  RealmManifest,
  VoteDirection,
  VaultProposalType,
  VaultRole,
} from '@/types/vault';

export const vaultApi = {
  listRealms(): Promise<RealmManifest[]> {
    return get<RealmManifest[]>('/vault/realms');
  },

  getRealm(realmId: string): Promise<RealmManifest | null> {
    return get<RealmManifest | null>(`/vault/realms/${realmId}`);
  },

  listMembers(realmId: string): Promise<RealmMember[]> {
    return get<RealmMember[]>(`/vault/realms/${realmId}/members`);
  },

  listInvites(realmId: string): Promise<RealmInvite[]> {
    return get<RealmInvite[]>(`/vault/realms/${realmId}/invites`);
  },

  inviteMember(realmId: string, input: { invitee: string; role: VaultRole }): Promise<RealmInvite> {
    return post<RealmInvite>(`/vault/realms/${realmId}/invites`, input);
  },

  acceptInvite(inviteId: string): Promise<RealmInvite | null> {
    return post<RealmInvite | null>(`/vault/invites/${inviteId}/accept`);
  },

  updateMemberRole(realmId: string, userId: string, role: VaultRole): Promise<RealmMember | null> {
    return patch<RealmMember | null>(`/vault/realms/${realmId}/members/${userId}`, { role });
  },

  removeMember(realmId: string, userId: string): Promise<boolean> {
    return del<boolean>(`/vault/realms/${realmId}/members/${userId}`);
  },

  listAudit(realmId: string, limit = 20): Promise<AuditLogEntry[]> {
    return get<AuditLogEntry[]>(`/vault/realms/${realmId}/audit?limit=${limit}`);
  },

  createEntry(realmId: string, input: {
    name: string;
    kind: ManifestEntryKind;
    parentId?: string | null;
    sizeBytes?: number | null;
    checksum?: string | null;
    storageBucket?: string | null;
    storagePath?: string | null;
    mimeType?: string | null;
    versionGroupId?: string | null;
  }): Promise<RealmManifest | null> {
    return post<RealmManifest | null>(`/vault/realms/${realmId}/entries`, input);
  },

  updateEntry(realmId: string, entryId: string, input: {
    name?: string;
    parentId?: string | null;
    sealed?: boolean;
    checksum?: string | null;
  }): Promise<RealmManifest | null> {
    return patch<RealmManifest | null>(`/vault/realms/${realmId}/entries/${entryId}`, input);
  },

  deleteEntry(realmId: string, entryId: string): Promise<RealmManifest | null> {
    return del<RealmManifest | null>(`/vault/realms/${realmId}/entries/${entryId}`);
  },

  createUploadSession(realmId: string, input: {
    filename: string;
    contentType: string;
    sizeBytes: number;
    parentId?: string | null;
    versionGroupId?: string | null;
  }): Promise<{ entry: ManifestEntry; uploadUrl: string | null }> {
    return post<{ entry: ManifestEntry; uploadUrl: string | null }>(`/vault/realms/${realmId}/uploads`, input);
  },

  searchEntries(realmId: string, input: { query?: string; ancestorId?: string | null; limit?: number }): Promise<ManifestEntry[]> {
    const params = new URLSearchParams();
    if (input.query) params.set('query', input.query);
    if (input.ancestorId) params.set('ancestor_id', input.ancestorId);
    if (input.limit) params.set('limit', String(input.limit));
    const query = params.toString();
    return get<ManifestEntry[]>(`/vault/realms/${realmId}/entries/search${query ? `?${query}` : ''}`);
  },

  getDownloadUrl(realmId: string, entryId: string): Promise<{ url: string | null; expiresIn: number }> {
    return get<{ url: string | null; expiresIn: number }>(`/vault/realms/${realmId}/entries/${entryId}/download`);
  },

  listProposals(): Promise<CouncilProposal[]> {
    return get<CouncilProposal[]>('/vault/council/proposals');
  },

  listProposalVotes(proposalId: string, limit = 50): Promise<CouncilVoteRecord[]> {
    return get<CouncilVoteRecord[]>(`/vault/council/proposals/${proposalId}/votes?limit=${limit}`);
  },

  createProposal(input: {
    title: string;
    realmId: string;
    quorum: number;
    proposalType: VaultProposalType;
    targetEntryId?: string | null;
    targetUserId?: string | null;
    targetRole?: VaultRole | null;
  }): Promise<CouncilProposal> {
    return post<CouncilProposal>('/vault/council/proposals', input);
  },

  executeProposal(proposalId: string): Promise<CouncilProposal | null> {
    return post<CouncilProposal | null>(`/vault/council/proposals/${proposalId}/execute`);
  },

  castVote(input: { proposalId: string; direction: VoteDirection; voterId?: string }): Promise<CouncilProposal | null> {
    return post<CouncilProposal | null>(`/vault/council/proposals/${input.proposalId}/votes`, {
      direction: input.direction,
      voterId: input.voterId,
    });
  },
};
