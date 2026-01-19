'use client';

import { create } from 'zustand';
import type {
  AuditLogEntry,
  CouncilProposal,
  CouncilProposalStatus,
  ManifestEntry,
  ManifestEntryKind,
  RealmInvite,
  RealmManifest,
  RealmMember,
  VoteDirection,
  VaultProposalType,
  VaultRole,
} from '@/types/vault';
import { vaultApi } from '@/lib/api/vault';
import {
  seedAuditLog,
  seedCouncilProposals,
  seedRealmInvites,
  seedRealmManifests,
  seedRealmMembers,
} from './vaultSeed';

interface VaultStore {
  realms: RealmManifest[];
  activeRealmId: string;
  proposals: CouncilProposal[];
  members: RealmMember[];
  invites: RealmInvite[];
  auditLog: AuditLogEntry[];
  voteRegistry: Record<string, Record<string, VoteDirection>>;
  isLoading: boolean;
  hasHydrated: boolean;
  error: string | null;
  hydrate: () => Promise<void>;
  refreshProposals: () => Promise<void>;
  loadRealmDetails: (realmId: string) => Promise<void>;
  setActiveRealmId: (id: string) => void;
  upsertRealm: (realm: RealmManifest) => void;
  addEntry: (realmId: string, entry: ManifestEntry) => void;
  upsertEntry: (realmId: string, entry: ManifestEntry) => void;
  removeEntry: (realmId: string, entryId: string) => void;
  createEntry: (realmId: string, input: {
    name: string;
    kind: ManifestEntryKind;
    parentId?: string | null;
  }) => Promise<void>;
  updateEntry: (realmId: string, entryId: string, input: {
    name?: string;
    parentId?: string | null;
    sealed?: boolean;
    checksum?: string | null;
  }) => Promise<void>;
  deleteEntry: (realmId: string, entryId: string) => Promise<void>;
  createUploadSession: (realmId: string, input: {
    filename: string;
    contentType: string;
    sizeBytes: number;
    parentId?: string | null;
    versionGroupId?: string | null;
  }) => Promise<{ entry: ManifestEntry; uploadUrl: string | null } | null>;
  inviteMember: (realmId: string, invitee: string, role: VaultRole) => Promise<void>;
  acceptInvite: (inviteId: string) => Promise<void>;
  createProposal: (input: {
    title: string;
    realmId: string;
    quorum: number;
    proposalType: VaultProposalType;
    targetEntryId?: string | null;
    targetUserId?: string | null;
    targetRole?: VaultRole | null;
  }) => Promise<CouncilProposal | null>;
  upsertProposal: (proposal: CouncilProposal) => void;
  removeProposal: (proposalId: string) => void;
  castVote: (input: { proposalId: string; voterId: string; direction: VoteDirection }) => Promise<void>;
  upsertMember: (member: RealmMember) => void;
  removeMember: (realmId: string, userId: string) => void;
  upsertInvite: (invite: RealmInvite) => void;
  removeInvite: (inviteId: string) => void;
  appendAudit: (entry: AuditLogEntry) => void;
}

const CLOSE_HOURS = 24;

const evaluateStatus = (proposal: CouncilProposal, now = Date.now()): CouncilProposal => {
  if (proposal.status !== 'open') return proposal;
  if (now >= proposal.closesAt) {
    return { ...proposal, status: 'expired' };
  }
  const total = proposal.votesFor + proposal.votesAgainst;
  if (total < proposal.quorum) {
    return proposal;
  }
  const status: CouncilProposalStatus =
    proposal.votesFor > proposal.votesAgainst ? 'passed' : 'failed';
  return { ...proposal, status };
};

const formatEntrySize = (kind: ManifestEntryKind, sizeBytes?: number | null) => {
  if (kind === 'folder') return '-';
  if (typeof sizeBytes === 'number') {
    if (sizeBytes < 1024) return `${sizeBytes}b`;
    if (sizeBytes < 1024 * 1024) return `${Math.round(sizeBytes / 1024)}kb`;
    if (sizeBytes < 1024 * 1024 * 1024) return `${Math.round(sizeBytes / (1024 * 1024))}mb`;
    return `${Math.round(sizeBytes / (1024 * 1024 * 1024))}gb`;
  }
  if (kind === 'contract') return '48kb';
  if (kind === 'relic') return '6mb';
  if (kind === 'index') return '3mb';
  return '12mb';
};

const upsertById = <T extends { id: string }>(items: T[], item: T): T[] => {
  const index = items.findIndex((existing) => existing.id === item.id);
  if (index === -1) {
    return [item, ...items];
  }
  const next = [...items];
  next[index] = item;
  return next;
};

export const useVaultStore = create<VaultStore>((set, get) => ({
  realms: seedRealmManifests,
  activeRealmId: seedRealmManifests[0]?.id ?? '',
  proposals: seedCouncilProposals.map((proposal) => evaluateStatus(proposal)),
  members: seedRealmMembers,
  invites: seedRealmInvites,
  auditLog: seedAuditLog,
  voteRegistry: {},
  isLoading: false,
  hasHydrated: false,
  error: null,
  hydrate: async () => {
    if (get().hasHydrated) return;
    set({ isLoading: true, error: null });
    try {
      const [realms, proposals] = await Promise.all([
        vaultApi.listRealms(),
        vaultApi.listProposals(),
      ]);

      const activeRealmId = get().activeRealmId;
      set({
        realms,
        proposals: proposals.map((proposal) => evaluateStatus(proposal)),
        activeRealmId:
          activeRealmId && realms.some((realm) => realm.id === activeRealmId)
            ? activeRealmId
            : realms[0]?.id ?? '',
        isLoading: false,
        hasHydrated: true,
      });
    } catch (error) {
      set((state) => ({
        realms: state.realms.length ? state.realms : seedRealmManifests,
        proposals: state.proposals.length
          ? state.proposals
          : seedCouncilProposals.map((proposal) => evaluateStatus(proposal)),
        isLoading: false,
        hasHydrated: true,
        error: error instanceof Error ? error.message : 'Failed to load vault data',
      }));
    }
  },
  refreshProposals: async () => {
    try {
      const proposals = await vaultApi.listProposals();
      set({
        proposals: proposals.map((proposal) => evaluateStatus(proposal)),
      });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'Failed to refresh proposals',
      });
    }
  },
  loadRealmDetails: async (realmId) => {
    try {
      const [members, invites, auditLog] = await Promise.all([
        vaultApi.listMembers(realmId),
        vaultApi.listInvites(realmId),
        vaultApi.listAudit(realmId),
      ]);
      set({ members, invites, auditLog });
    } catch (error) {
      set({
        members: seedRealmMembers.filter((member) => member.realmId === realmId),
        invites: seedRealmInvites.filter((invite) => invite.realmId === realmId),
        auditLog: seedAuditLog.filter((entry) => entry.realmId === realmId),
        error: error instanceof Error ? error.message : 'Failed to load realm data',
      });
    }
  },
  setActiveRealmId: (id) => set({ activeRealmId: id }),
  upsertRealm: (realm) =>
    set((state) => {
      const index = state.realms.findIndex((item) => item.id === realm.id);
      if (index === -1) {
        return { realms: [realm, ...state.realms] };
      }
      const existing = state.realms[index];
      const merged: RealmManifest = {
        ...existing,
        ...realm,
        entries: realm.entries?.length ? realm.entries : existing.entries,
      };
      const next = [...state.realms];
      next[index] = merged;
      return { realms: next };
    }),
  addEntry: (realmId, entry) =>
    set((state) => ({
      realms: state.realms.map((realm) =>
        realm.id === realmId
          ? { ...realm, entries: [entry, ...realm.entries] }
          : realm
      ),
    })),
  upsertEntry: (realmId, entry) =>
    set((state) => ({
      realms: state.realms.map((realm) =>
        realm.id === realmId
          ? { ...realm, entries: upsertById(realm.entries, entry) }
          : realm
      ),
    })),
  removeEntry: (realmId, entryId) =>
    set((state) => ({
      realms: state.realms.map((realm) =>
        realm.id === realmId
          ? { ...realm, entries: realm.entries.filter((entry) => entry.id !== entryId) }
          : realm
      ),
    })),
  createEntry: async (realmId, input) => {
    try {
      const updated = await vaultApi.createEntry(realmId, input);
      if (updated) {
        set((state) => ({
          realms: state.realms.map((realm) =>
            realm.id === updated.id ? updated : realm
          ),
        }));
        return;
      }
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to create entry' });
    }

    const fallbackEntry: ManifestEntry = {
      id: `m-${Date.now().toString(36)}`,
      name: input.name,
      kind: input.kind,
      size: formatEntrySize(input.kind),
      updatedAt: 'now',
      access: 'steward',
      parentId: input.parentId ?? null,
      path: `/${input.name}`,
      version: 1,
      versionGroupId: `m-${Date.now().toString(36)}`,
    };
    get().addEntry(realmId, fallbackEntry);
  },
  updateEntry: async (realmId, entryId, input) => {
    try {
      const updated = await vaultApi.updateEntry(realmId, entryId, input);
      if (updated) {
        set((state) => ({
          realms: state.realms.map((realm) =>
            realm.id === updated.id ? updated : realm
          ),
        }));
        return;
      }
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to update entry' });
    }
  },
  deleteEntry: async (realmId, entryId) => {
    try {
      const updated = await vaultApi.deleteEntry(realmId, entryId);
      if (updated) {
        set((state) => ({
          realms: state.realms.map((realm) =>
            realm.id === updated.id ? updated : realm
          ),
        }));
        return;
      }
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to delete entry' });
    }
  },
  createUploadSession: async (realmId, input) => {
    try {
      const session = await vaultApi.createUploadSession(realmId, input);
      if (session?.entry) {
        get().addEntry(realmId, session.entry);
      }
      return session;
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to start upload' });
    }
    return null;
  },
  inviteMember: async (realmId, invitee, role) => {
    try {
      const invite = await vaultApi.inviteMember(realmId, { invitee, role });
      set((state) => ({ invites: [invite, ...state.invites] }));
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to invite member' });
    }
  },
  acceptInvite: async (inviteId) => {
    try {
      const invite = await vaultApi.acceptInvite(inviteId);
      if (invite) {
        set((state) => ({
          invites: state.invites.map((item) => (item.id === inviteId ? invite : item)),
        }));
        await get().loadRealmDetails(invite.realmId);
      }
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to accept invite' });
    }
  },
  upsertMember: (member) =>
    set((state) => {
      if (member.realmId !== state.activeRealmId) return state;
      const index = state.members.findIndex(
        (item) => item.realmId === member.realmId && item.userId === member.userId
      );
      if (index === -1) {
        return { members: [member, ...state.members] };
      }
      const next = [...state.members];
      next[index] = member;
      return { members: next };
    }),
  removeMember: (realmId, userId) =>
    set((state) => {
      if (realmId !== state.activeRealmId) return state;
      return {
        members: state.members.filter(
          (member) => !(member.realmId === realmId && member.userId === userId)
        ),
      };
    }),
  upsertInvite: (invite) =>
    set((state) => {
      if (invite.realmId !== state.activeRealmId) return state;
      const index = state.invites.findIndex((item) => item.id === invite.id);
      if (index === -1) {
        return { invites: [invite, ...state.invites] };
      }
      const next = [...state.invites];
      next[index] = invite;
      return { invites: next };
    }),
  removeInvite: (inviteId) =>
    set((state) => ({
      invites: state.invites.filter((invite) => invite.id !== inviteId),
    })),
  appendAudit: (entry) =>
    set((state) => {
      if (entry.realmId !== state.activeRealmId) return state;
      const next = [entry, ...state.auditLog.filter((item) => item.id !== entry.id)];
      return { auditLog: next.slice(0, 120) };
    }),
  createProposal: async ({ title, realmId, quorum, proposalType, targetEntryId, targetUserId, targetRole }) => {
    try {
      const proposal = await vaultApi.createProposal({
        title,
        realmId,
        quorum,
        proposalType,
        targetEntryId,
        targetUserId,
        targetRole,
      });
      set((state) => ({
        proposals: [proposal, ...state.proposals],
      }));
      return proposal;
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to create proposal' });
    }

    const fallback: CouncilProposal = {
      id: `C-${Date.now().toString(36).toUpperCase()}`,
      title,
      realmId,
      proposalType,
      targetEntryId,
      targetUserId,
      targetRole,
      status: 'open',
      votesFor: 0,
      votesAgainst: 0,
      quorum,
      closesAt: Date.now() + CLOSE_HOURS * 60 * 60 * 1000,
      executedAt: null,
      executionError: null,
    };

    set((state) => ({
      proposals: [fallback, ...state.proposals],
    }));

    return fallback;
  },
  upsertProposal: (proposal) =>
    set((state) => ({
      proposals: upsertById(state.proposals, evaluateStatus(proposal)),
    })),
  removeProposal: (proposalId) =>
    set((state) => ({
      proposals: state.proposals.filter((proposal) => proposal.id !== proposalId),
    })),
  castVote: async ({ proposalId, voterId, direction }) => {
    const existingVotes = get().voteRegistry[proposalId] ?? {};
    if (existingVotes[voterId]) {
      return;
    }

    try {
      const updated = await vaultApi.castVote({ proposalId, direction, voterId });
      if (updated) {
        const proposals = await vaultApi.listProposals();
        set((state) => ({
          proposals: proposals.map((proposal) => evaluateStatus(proposal)),
          voteRegistry: {
            ...state.voteRegistry,
            [proposalId]: { ...existingVotes, [voterId]: direction },
          },
        }));
        return;
      }
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to cast vote' });
    }

    set((state) => {
      const proposals = state.proposals.map((proposal) => {
        if (proposal.id !== proposalId) return proposal;
        if (proposal.status !== 'open') return proposal;
        const updated = {
          ...proposal,
          votesFor: proposal.votesFor + (direction === 'for' ? 1 : 0),
          votesAgainst: proposal.votesAgainst + (direction === 'against' ? 1 : 0),
        };
        return evaluateStatus(updated);
      });

      return {
        proposals,
        voteRegistry: {
          ...state.voteRegistry,
          [proposalId]: { ...existingVotes, [voterId]: direction },
        },
      };
    });
  },
}));
