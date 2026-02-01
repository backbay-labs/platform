import {
  type AuditLogEntry,
  type CouncilProposal,
  type CouncilVoteRecord,
  type EntryDownload,
  type ManifestEntry,
  type ManifestEntryKind,
  type RealmInvite,
  type RealmManifest,
  type RealmMember,
  type VoteDirection,
  type VaultProposalType,
  type VaultRole,
} from "./vault.types";
import { vaultRepository } from "./vault.repository";

export const vaultService = {
  async listRealms(): Promise<RealmManifest[]> {
    return vaultRepository.listRealms();
  },

  async getRealm(id: string): Promise<RealmManifest | null> {
    return vaultRepository.getRealm(id);
  },

  async listMembers(realmId: string): Promise<RealmMember[]> {
    return vaultRepository.listMembers(realmId);
  },

  async listInvites(realmId: string): Promise<RealmInvite[]> {
    return vaultRepository.listInvites(realmId);
  },

  async inviteMember(
    realmId: string,
    input: { invitee: string; role: VaultRole },
    actorId: string
  ): Promise<RealmInvite> {
    return vaultRepository.inviteMember(realmId, input, actorId);
  },

  async acceptInvite(inviteId: string, actorId: string): Promise<RealmInvite | null> {
    return vaultRepository.acceptInvite(inviteId, actorId);
  },

  async updateMemberRole(
    realmId: string,
    userId: string,
    role: VaultRole,
    actorId: string
  ): Promise<RealmMember | null> {
    return vaultRepository.updateMemberRole(realmId, userId, role, actorId);
  },

  async removeMember(realmId: string, userId: string, actorId: string): Promise<boolean> {
    return vaultRepository.removeMember(realmId, userId, actorId);
  },

  async listAudit(realmId: string, limit?: number): Promise<AuditLogEntry[]> {
    return vaultRepository.listAudit(realmId, limit);
  },

  async createEntry(
    realmId: string,
    input: {
      name: string;
      kind: ManifestEntryKind;
      parentId?: string | null;
      sizeBytes?: number | null;
      checksum?: string | null;
      storageBucket?: string | null;
      storagePath?: string | null;
      mimeType?: string | null;
      versionGroupId?: string | null;
    },
    actorId: string
  ): Promise<RealmManifest | null> {
    return vaultRepository.createEntry(realmId, input, actorId);
  },

  async updateEntry(
    realmId: string,
    entryId: string,
    input: { name?: string; parentId?: string | null; sealed?: boolean; checksum?: string | null },
    actorId: string
  ): Promise<RealmManifest | null> {
    return vaultRepository.updateEntry(realmId, entryId, input, actorId);
  },

  async deleteEntry(realmId: string, entryId: string, actorId: string): Promise<RealmManifest | null> {
    return vaultRepository.deleteEntry(realmId, entryId, actorId);
  },

  async createUploadSession(
    realmId: string,
    input: {
      filename: string;
      contentType: string;
      sizeBytes: number;
      parentId?: string | null;
      versionGroupId?: string | null;
    },
    actorId: string
  ): Promise<{ entry: ManifestEntry; uploadUrl: string | null }> {
    return vaultRepository.createUploadSession(realmId, input, actorId);
  },

  async searchEntries(params: {
    realmId: string;
    query?: string | null;
    ancestorId?: string | null;
    limit?: number;
  }): Promise<ManifestEntry[]> {
    return vaultRepository.searchEntries(params);
  },

  async createDownloadUrl(
    realmId: string,
    entryId: string,
    actorId: string
  ): Promise<EntryDownload> {
    return vaultRepository.createDownloadUrl(realmId, entryId, actorId);
  },

  async listProposals(): Promise<CouncilProposal[]> {
    return vaultRepository.listProposals();
  },

  async listProposalVotes(
    proposalId: string,
    limit?: number
  ): Promise<CouncilVoteRecord[]> {
    return vaultRepository.listProposalVotes(proposalId, limit);
  },

  async createProposal(
    input: {
      title: string;
      realmId: string;
      quorum: number;
      proposalType: VaultProposalType;
      targetEntryId?: string | null;
      targetUserId?: string | null;
      targetRole?: VaultRole | null;
    },
    actorId: string
  ): Promise<CouncilProposal> {
    return vaultRepository.createProposal(input, actorId);
  },

  async executeProposal(
    proposalId: string,
    actorId: string
  ): Promise<CouncilProposal | null> {
    return vaultRepository.executeProposal(proposalId, actorId);
  },

  async castVote(input: {
    proposalId: string;
    voterId: string;
    direction: VoteDirection;
  }): Promise<CouncilProposal | null> {
    return vaultRepository.castVote(input);
  },
};
