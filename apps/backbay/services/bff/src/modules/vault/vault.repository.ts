import { randomUUID } from "crypto";
import { db } from "../../core/db";
import { supabaseAdmin } from "../../lib/supabase";
import type {
  VaultCouncilProposal,
  VaultCouncilVote,
  VaultEntry,
  VaultRealm,
  VaultRealmInvite,
  VaultRealmMember,
} from "../../generated/prisma/client";
import { Prisma } from "../../generated/prisma/client";
import {
  type AuditLogEntry,
  type CouncilProposal,
  type CouncilProposalStatus,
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
import {
  seedAuditLog,
  seedCouncilProposals,
  seedRealmInvites,
  seedRealmManifests,
  seedRealmMembers,
} from "./vault.seed";

const memoryRealms = new Map<string, RealmManifest>(
  seedRealmManifests.map((realm) => [realm.id, realm])
);
let memoryProposals = [...seedCouncilProposals];
const memoryVoteRegistry = new Map<string, Map<string, VoteDirection>>();
const memoryMembers = new Map<string, RealmMember[]>();
const memoryInvites = new Map<string, RealmInvite[]>();
const memoryAudit = new Map<string, AuditLogEntry[]>();

for (const member of seedRealmMembers) {
  const existing = memoryMembers.get(member.realmId) ?? [];
  existing.push(member);
  memoryMembers.set(member.realmId, existing);
}

for (const invite of seedRealmInvites) {
  const existing = memoryInvites.get(invite.realmId) ?? [];
  existing.push(invite);
  memoryInvites.set(invite.realmId, existing);
}

for (const audit of seedAuditLog) {
  const existing = memoryAudit.get(audit.realmId) ?? [];
  existing.push(audit);
  memoryAudit.set(audit.realmId, existing);
}

const CLOSE_HOURS = 24;
const DOWNLOAD_URL_TTL_SECONDS = 300;
let seedPromise: Promise<void> | null = null;

function evaluateProposal(proposal: CouncilProposal, now = Date.now()): CouncilProposal {
  if (proposal.status !== "open") return proposal;
  if (now >= proposal.closesAt) {
    return { ...proposal, status: "expired" };
  }
  const totalVotes = proposal.votesFor + proposal.votesAgainst;
  if (totalVotes < proposal.quorum) {
    return proposal;
  }
  const status: CouncilProposalStatus =
    proposal.votesFor > proposal.votesAgainst ? "passed" : "failed";
  return { ...proposal, status };
}

function formatEntrySize(kind: ManifestEntryKind, sizeBytes?: number | null): string {
  if (kind === "folder") return "-";
  if (typeof sizeBytes === "number") {
    if (sizeBytes < 1024) return `${sizeBytes}b`;
    if (sizeBytes < 1024 * 1024) return `${Math.round(sizeBytes / 1024)}kb`;
    if (sizeBytes < 1024 * 1024 * 1024) return `${Math.round(sizeBytes / (1024 * 1024))}mb`;
    return `${Math.round(sizeBytes / (1024 * 1024 * 1024))}gb`;
  }
  if (kind === "contract") return "48kb";
  if (kind === "relic") return "6mb";
  if (kind === "index") return "3mb";
  return "12mb";
}

function buildPath(name: string, parentPath?: string | null): string {
  if (!parentPath || parentPath === "/") return `/${name}`;
  return `${parentPath}/${name}`;
}

function normalizeSearchQuery(query?: string | null): string | null {
  const trimmed = query?.trim();
  return trimmed ? trimmed.toLowerCase() : null;
}

function applyProposalActionMemory(proposal: CouncilProposal): CouncilProposal {
  if (proposal.status !== "passed" || proposal.executedAt) return proposal;

  let executionError: string | null = null;

  if (proposal.proposalType === "seal_entry" || proposal.proposalType === "unseal_entry") {
    if (!proposal.targetEntryId) {
      executionError = "Missing target entry";
    } else {
      const realm = memoryRealms.get(proposal.realmId);
      if (!realm) {
        executionError = "Realm not found";
      } else {
        let found = false;
        const entries = realm.entries.map((entry) => {
          if (entry.id !== proposal.targetEntryId) return entry;
          found = true;
          return {
            ...entry,
            sealed: proposal.proposalType === "seal_entry",
            updatedAt: "now",
          };
        });
        if (!found) {
          executionError = "Target entry not found";
        } else {
          memoryRealms.set(realm.id, { ...realm, entries });
        }
      }
    }
  }

  if (proposal.proposalType === "grant_role" || proposal.proposalType === "revoke_role") {
    if (!proposal.targetUserId) {
      executionError = "Missing target user";
    } else if (proposal.proposalType === "grant_role") {
      if (!proposal.targetRole) {
        executionError = "Missing target role";
      } else {
        const members = memoryMembers.get(proposal.realmId) ?? [];
        const existing = members.find((member) => member.userId === proposal.targetUserId);
        if (existing) {
          existing.role = proposal.targetRole;
        } else {
          members.push({
            realmId: proposal.realmId,
            userId: proposal.targetUserId,
            role: proposal.targetRole,
            joinedAt: new Date().toISOString(),
          });
        }
        memoryMembers.set(proposal.realmId, members);
      }
    } else {
      const members = memoryMembers.get(proposal.realmId) ?? [];
      memoryMembers.set(
        proposal.realmId,
        members.filter((member) => member.userId !== proposal.targetUserId)
      );
    }
  }

  void logAudit(proposal.realmId, "council", "proposal.execute", {
    proposalId: proposal.id,
    proposalType: proposal.proposalType,
    targetEntryId: proposal.targetEntryId,
    targetUserId: proposal.targetUserId,
    targetRole: proposal.targetRole,
    executionError,
  });

  return {
    ...proposal,
    executedAt: Date.now(),
    executionError,
  };
}

function toManifestEntry(entry: VaultEntry): ManifestEntry {
  return {
    id: entry.id,
    name: entry.name,
    kind: entry.kind,
    size: entry.size,
    updatedAt: entry.updatedLabel,
    access: entry.access,
    sealed: entry.sealed,
    parentId: entry.parentId,
    path: entry.path,
    storageBucket: entry.storageBucket ?? null,
    storagePath: entry.storagePath ?? null,
    sizeBytes: entry.sizeBytes === null || entry.sizeBytes === undefined ? null : Number(entry.sizeBytes),
    checksum: entry.checksum ?? null,
    mimeType: entry.mimeType ?? null,
    version: entry.version,
    versionGroupId: entry.versionGroupId ?? null,
  };
}

function toRealmManifest(realm: VaultRealm & { entries: VaultEntry[] }): RealmManifest {
  return {
    id: realm.id,
    name: realm.name,
    status: realm.status,
    steward: realm.steward,
    storageUsed: realm.storageUsed,
    storageTotal: realm.storageTotal,
    vaultId: realm.vaultId,
    storageBucket: realm.storageBucket,
    sigils: realm.sigils,
    entries: realm.entries.map(toManifestEntry),
  };
}

function toCouncilVotes(votes: VaultCouncilVote[]): CouncilVoteRecord[] {
  return votes.map((vote) => ({
    voterId: vote.voterId,
    direction: vote.direction,
    createdAt: vote.createdAt.getTime(),
  }));
}

function toCouncilProposal(row: VaultCouncilProposal, votes?: VaultCouncilVote[]): CouncilProposal {
  return {
    id: row.id,
    title: row.title,
    realmId: row.realmId,
    proposalType: row.proposalType as VaultProposalType,
    targetEntryId: row.targetEntryId,
    targetUserId: row.targetUserId,
    targetRole: row.targetRole as VaultRole | null,
    status: row.status,
    votesFor: row.votesFor,
    votesAgainst: row.votesAgainst,
    quorum: row.quorum,
    closesAt: row.closesAt.getTime(),
    executedAt: row.executedAt ? row.executedAt.getTime() : null,
    executionError: row.executionError ?? null,
    recentVotes: votes ? toCouncilVotes(votes) : undefined,
  };
}

function toRealmMember(member: VaultRealmMember): RealmMember {
  return {
    realmId: member.realmId,
    userId: member.userId,
    role: member.role as VaultRole,
    joinedAt: member.joinedAt.toISOString(),
  };
}

function toRealmInvite(invite: VaultRealmInvite): RealmInvite {
  return {
    id: invite.id,
    realmId: invite.realmId,
    invitee: invite.invitee,
    role: invite.role as VaultRole,
    status: invite.status,
    inviterId: invite.inviterId,
    createdAt: invite.createdAt.toISOString(),
    acceptedAt: invite.acceptedAt ? invite.acceptedAt.toISOString() : null,
  };
}

function toAuditEntry(entry: { id: string; realmId: string; actorId: string; action: string; metadata: unknown; createdAt: Date }): AuditLogEntry {
  return {
    id: entry.id,
    realmId: entry.realmId,
    actorId: entry.actorId,
    action: entry.action,
    metadata: entry.metadata as Record<string, unknown> | null,
    createdAt: entry.createdAt.toISOString(),
  };
}

async function ensureBucket(bucket: string): Promise<void> {
  if (!supabaseAdmin) return;
  const { data } = await supabaseAdmin.storage.listBuckets();
  if (data?.some((item) => item.name === bucket)) return;
  await supabaseAdmin.storage.createBucket(bucket, {
    public: false,
    fileSizeLimit: "50mb",
  });
}

async function ensureSeeded(): Promise<void> {
  if (!db) return;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    const realmCount = await db.vaultRealm.count();
    if (realmCount === 0) {
      for (const realm of seedRealmManifests) {
        await ensureBucket(realm.storageBucket);
        await db.vaultRealm.create({
          data: {
            id: realm.id,
            name: realm.name,
            status: realm.status,
            steward: realm.steward,
            storageUsed: realm.storageUsed,
            storageTotal: realm.storageTotal,
            vaultId: realm.vaultId,
            storageBucket: realm.storageBucket,
            sigils: realm.sigils,
            entries: {
              create: realm.entries.map((entry) => ({
                id: entry.id,
                parentId: entry.parentId ?? null,
                name: entry.name,
                kind: entry.kind,
                size: entry.size,
                updatedLabel: entry.updatedAt,
                access: entry.access,
                sealed: entry.sealed ?? false,
                path: entry.path,
                storageBucket: entry.storageBucket ?? null,
                storagePath: entry.storagePath ?? null,
                sizeBytes: entry.sizeBytes ?? null,
                checksum: entry.checksum ?? null,
                mimeType: entry.mimeType ?? null,
                version: entry.version ?? 1,
                versionGroupId: entry.versionGroupId ?? entry.id,
              })),
            },
          },
        });
      }
    }

    const proposalCount = await db.vaultCouncilProposal.count();
    if (proposalCount === 0) {
      for (const proposal of seedCouncilProposals) {
        await db.vaultCouncilProposal.create({
          data: {
            id: proposal.id,
            title: proposal.title,
            realmId: proposal.realmId,
            proposalType: proposal.proposalType,
            targetEntryId: proposal.targetEntryId ?? null,
            targetUserId: proposal.targetUserId ?? null,
            targetRole: proposal.targetRole ?? null,
            status: proposal.status,
            votesFor: proposal.votesFor,
            votesAgainst: proposal.votesAgainst,
            quorum: proposal.quorum,
            closesAt: new Date(proposal.closesAt),
            executedAt: proposal.executedAt ? new Date(proposal.executedAt) : null,
            executionError: proposal.executionError ?? null,
          },
        });
      }
    }

    const memberCount = await db.vaultRealmMember.count();
    if (memberCount === 0 && seedRealmMembers.length > 0) {
      await db.vaultRealmMember.createMany({
        data: seedRealmMembers.map((member) => ({
          realmId: member.realmId,
          userId: member.userId,
          role: member.role,
          joinedAt: new Date(member.joinedAt),
        })),
      });
    }

    const inviteCount = await db.vaultRealmInvite.count();
    if (inviteCount === 0 && seedRealmInvites.length > 0) {
      await db.vaultRealmInvite.createMany({
        data: seedRealmInvites.map((invite) => ({
          id: invite.id,
          realmId: invite.realmId,
          invitee: invite.invitee,
          role: invite.role,
          status: invite.status,
          inviterId: invite.inviterId,
          createdAt: new Date(invite.createdAt),
          acceptedAt: invite.acceptedAt ? new Date(invite.acceptedAt) : null,
        })),
      });
    }

    const auditCount = await db.vaultAuditLog.count();
    if (auditCount === 0 && seedAuditLog.length > 0) {
      await db.vaultAuditLog.createMany({
        data: seedAuditLog.map((entry) => ({
          id: entry.id,
          realmId: entry.realmId,
          actorId: entry.actorId,
          action: entry.action,
          metadata: entry.metadata ?? null,
          createdAt: new Date(entry.createdAt),
        })),
      });
    }
  })();

  return seedPromise;
}

async function logAudit(realmId: string, actorId: string, action: string, metadata?: Record<string, unknown>): Promise<void> {
  if (!db) {
    const existing = memoryAudit.get(realmId) ?? [];
    existing.unshift({
      id: `audit-${Date.now()}`,
      realmId,
      actorId,
      action,
      metadata: metadata ?? null,
      createdAt: new Date().toISOString(),
    });
    memoryAudit.set(realmId, existing);
    return;
  }

  await db.vaultAuditLog.create({
    data: { realmId, actorId, action, metadata: metadata ?? null },
  });
}

async function applyProposalAction(
  tx: typeof db,
  proposal: VaultCouncilProposal
): Promise<VaultCouncilProposal> {
  if (!tx) return proposal;
  if (proposal.status !== "passed" || proposal.executedAt) return proposal;

  let executionError: string | null = null;

  if (proposal.proposalType === "seal_entry" || proposal.proposalType === "unseal_entry") {
    if (!proposal.targetEntryId) {
      executionError = "Missing target entry";
    } else {
      const entry = await tx.vaultEntry.findUnique({ where: { id: proposal.targetEntryId } });
      if (!entry) {
        executionError = "Target entry not found";
      } else {
        await tx.vaultEntry.update({
          where: { id: entry.id },
          data: { sealed: proposal.proposalType === "seal_entry", updatedLabel: "now" },
        });
      }
    }
  }

  if (proposal.proposalType === "grant_role" || proposal.proposalType === "revoke_role") {
    if (!proposal.targetUserId) {
      executionError = "Missing target user";
    } else if (proposal.proposalType === "grant_role") {
      if (!proposal.targetRole) {
        executionError = "Missing target role";
      } else {
        await tx.vaultRealmMember.upsert({
          where: {
            realmId_userId: {
              realmId: proposal.realmId,
              userId: proposal.targetUserId,
            },
          },
          create: {
            realmId: proposal.realmId,
            userId: proposal.targetUserId,
            role: proposal.targetRole,
          },
          update: { role: proposal.targetRole },
        });
      }
    } else {
      await tx.vaultRealmMember.delete({
        where: {
          realmId_userId: {
            realmId: proposal.realmId,
            userId: proposal.targetUserId,
          },
        },
      }).catch(() => null);
    }
  }

  const updated = await tx.vaultCouncilProposal.update({
    where: { id: proposal.id },
    data: {
      executedAt: new Date(),
      executionError,
    },
  });

  await tx.vaultAuditLog.create({
    data: {
      realmId: proposal.realmId,
      actorId: "council",
      action: "proposal.execute",
      metadata: {
        proposalId: proposal.id,
        proposalType: proposal.proposalType,
        targetEntryId: proposal.targetEntryId,
        targetUserId: proposal.targetUserId,
        targetRole: proposal.targetRole,
        executionError,
      },
    },
  });

  return updated;
}

export const vaultRepository = {
  async listRealms(): Promise<RealmManifest[]> {
    if (!db) {
      return Array.from(memoryRealms.values());
    }

    await ensureSeeded();
    const rows = await db.vaultRealm.findMany({
      include: {
        entries: { orderBy: { createdAt: "desc" } },
      },
      orderBy: { createdAt: "asc" },
    });
    return rows.map(toRealmManifest);
  },

  async getRealm(id: string): Promise<RealmManifest | null> {
    if (!db) {
      return memoryRealms.get(id) ?? null;
    }

    await ensureSeeded();
    const row = await db.vaultRealm.findUnique({
      where: { id },
      include: {
        entries: { orderBy: { createdAt: "desc" } },
      },
    });
    return row ? toRealmManifest(row) : null;
  },

  async listMembers(realmId: string): Promise<RealmMember[]> {
    if (!db) {
      return memoryMembers.get(realmId) ?? [];
    }
    await ensureSeeded();
    const rows = await db.vaultRealmMember.findMany({
      where: { realmId },
      orderBy: { joinedAt: "asc" },
    });
    return rows.map(toRealmMember);
  },

  async listInvites(realmId: string): Promise<RealmInvite[]> {
    if (!db) {
      return memoryInvites.get(realmId) ?? [];
    }
    await ensureSeeded();
    const rows = await db.vaultRealmInvite.findMany({
      where: { realmId },
      orderBy: { createdAt: "desc" },
    });
    return rows.map(toRealmInvite);
  },

  async inviteMember(
    realmId: string,
    input: { invitee: string; role: VaultRole },
    actorId: string
  ): Promise<RealmInvite> {
    if (!db) {
      const invite: RealmInvite = {
        id: `invite-${Date.now()}`,
        realmId,
        invitee: input.invitee,
        role: input.role,
        status: "pending",
        inviterId: actorId,
        createdAt: new Date().toISOString(),
        acceptedAt: null,
      };
      const existing = memoryInvites.get(realmId) ?? [];
      existing.unshift(invite);
      memoryInvites.set(realmId, existing);
      await logAudit(realmId, actorId, "member.invite", { invitee: input.invitee, role: input.role });
      return invite;
    }

    await ensureSeeded();
    const invite = await db.vaultRealmInvite.create({
      data: {
        realmId,
        invitee: input.invitee,
        role: input.role,
        status: "pending",
        inviterId: actorId,
      },
    });
    await logAudit(realmId, actorId, "member.invite", { invitee: input.invitee, role: input.role });
    return toRealmInvite(invite);
  },

  async acceptInvite(inviteId: string, actorId: string): Promise<RealmInvite | null> {
    if (!db) {
      for (const [realmId, invites] of memoryInvites.entries()) {
        const invite = invites.find((item) => item.id === inviteId);
        if (!invite) continue;
        invite.status = "accepted";
        invite.acceptedAt = new Date().toISOString();
        const members = memoryMembers.get(realmId) ?? [];
        members.push({ realmId, userId: actorId, role: invite.role, joinedAt: new Date().toISOString() });
        memoryMembers.set(realmId, members);
        await logAudit(realmId, actorId, "member.accept", { inviteId });
        return invite;
      }
      return null;
    }

    await ensureSeeded();
    const invite = await db.vaultRealmInvite.findUnique({ where: { id: inviteId } });
    if (!invite || invite.status !== "pending") return null;

    const updated = await db.vaultRealmInvite.update({
      where: { id: inviteId },
      data: { status: "accepted", acceptedAt: new Date() },
    });

    await db.vaultRealmMember.upsert({
      where: {
        realmId_userId: {
          realmId: invite.realmId,
          userId: actorId,
        },
      },
      create: {
        realmId: invite.realmId,
        userId: actorId,
        role: invite.role,
      },
      update: { role: invite.role },
    });

    await logAudit(invite.realmId, actorId, "member.accept", { inviteId });
    return toRealmInvite(updated);
  },

  async updateMemberRole(
    realmId: string,
    userId: string,
    role: VaultRole,
    actorId: string
  ): Promise<RealmMember | null> {
    if (!db) {
      const members = memoryMembers.get(realmId) ?? [];
      const member = members.find((item) => item.userId === userId);
      if (member) {
        member.role = role;
      } else {
        members.push({ realmId, userId, role, joinedAt: new Date().toISOString() });
      }
      memoryMembers.set(realmId, members);
      await logAudit(realmId, actorId, "member.role", { userId, role });
      return members.find((item) => item.userId === userId) ?? null;
    }

    await ensureSeeded();
    const updated = await db.vaultRealmMember.upsert({
      where: { realmId_userId: { realmId, userId } },
      create: { realmId, userId, role },
      update: { role },
    });
    await logAudit(realmId, actorId, "member.role", { userId, role });
    return toRealmMember(updated);
  },

  async removeMember(realmId: string, userId: string, actorId: string): Promise<boolean> {
    if (!db) {
      const members = memoryMembers.get(realmId) ?? [];
      memoryMembers.set(
        realmId,
        members.filter((item) => item.userId !== userId)
      );
      await logAudit(realmId, actorId, "member.remove", { userId });
      return true;
    }

    await ensureSeeded();
    await db.vaultRealmMember.delete({
      where: { realmId_userId: { realmId, userId } },
    });
    await logAudit(realmId, actorId, "member.remove", { userId });
    return true;
  },

  async listAudit(realmId: string, limit = 20): Promise<AuditLogEntry[]> {
    if (!db) {
      return (memoryAudit.get(realmId) ?? []).slice(0, limit);
    }

    await ensureSeeded();
    const rows = await db.vaultAuditLog.findMany({
      where: { realmId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return rows.map(toAuditEntry);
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
    if (!db) {
      const realm = memoryRealms.get(realmId);
      if (!realm) return null;

      const versionGroupId = input.versionGroupId ?? randomUUID();
      const currentVersion = realm.entries
        .filter((entry) => entry.versionGroupId === versionGroupId)
        .reduce((max, entry) => Math.max(max, entry.version), 0);
      const entry: ManifestEntry = {
        id: randomUUID(),
        name: input.name,
        kind: input.kind,
        size: formatEntrySize(input.kind, input.sizeBytes ?? null),
        updatedAt: "now",
        access: "steward",
        parentId: input.parentId ?? null,
        path: buildPath(input.name, input.parentId ? realm.entries.find((item) => item.id === input.parentId)?.path : null),
        storageBucket: input.storageBucket ?? null,
        storagePath: input.storagePath ?? null,
        sizeBytes: input.sizeBytes ?? null,
        checksum: input.checksum ?? null,
        mimeType: input.mimeType ?? null,
        version: currentVersion + 1,
        versionGroupId,
      };

      const updated: RealmManifest = {
        ...realm,
        entries: [entry, ...realm.entries],
      };
      memoryRealms.set(realmId, updated);
      await logAudit(realmId, actorId, "entry.create", { entryId: entry.id, kind: entry.kind });
      return updated;
    }

    await ensureSeeded();
    const realm = await db.vaultRealm.findUnique({ where: { id: realmId } });
    if (!realm) return null;

    const versionGroupId = input.versionGroupId ?? randomUUID();
    const parent = input.parentId
      ? await db.vaultEntry.findUnique({ where: { id: input.parentId } })
      : null;
    const version = (await db.vaultEntry.aggregate({
      where: { versionGroupId },
      _max: { version: true },
    }))._max.version ?? 0;

    await db.vaultEntry.create({
      data: {
        id: randomUUID(),
        realmId,
        parentId: input.parentId ?? null,
        name: input.name,
        kind: input.kind,
        size: formatEntrySize(input.kind, input.sizeBytes ?? null),
        updatedLabel: "now",
        access: "steward",
        sealed: false,
        path: buildPath(input.name, parent?.path ?? null),
        storageBucket: input.storageBucket ?? null,
        storagePath: input.storagePath ?? null,
        sizeBytes: input.sizeBytes ?? null,
        checksum: input.checksum ?? null,
        mimeType: input.mimeType ?? null,
        version: version + 1,
        versionGroupId,
      },
    });

    await logAudit(realmId, actorId, "entry.create", { kind: input.kind });
    return vaultRepository.getRealm(realmId);
  },

  async updateEntry(
    realmId: string,
    entryId: string,
    input: {
      name?: string;
      parentId?: string | null;
      sealed?: boolean;
      checksum?: string | null;
    },
    actorId: string
  ): Promise<RealmManifest | null> {
    if (!db) {
      const realm = memoryRealms.get(realmId);
      if (!realm) return null;

      const target = realm.entries.find((entry) => entry.id === entryId);
      if (!target) return realm;
      const updatedName = input.name ?? target.name;
      const updatedParentId = input.parentId === undefined ? target.parentId : input.parentId;
      const parentPath = updatedParentId
        ? realm.entries.find((item) => item.id === updatedParentId)?.path
        : null;
      const newPath = buildPath(updatedName, parentPath ?? null);
      const oldPath = target.path;

      const entries = realm.entries.map((entry) => {
        if (entry.id === entryId) {
          return {
            ...entry,
            name: updatedName,
            parentId: updatedParentId ?? null,
            sealed: input.sealed ?? entry.sealed,
            checksum: input.checksum ?? entry.checksum,
            updatedAt: "now",
            path: newPath,
          };
        }
        if (entry.path.startsWith(`${oldPath}/`)) {
          return { ...entry, path: entry.path.replace(oldPath, newPath) };
        }
        return entry;
      });

      memoryRealms.set(realmId, { ...realm, entries });
      await logAudit(realmId, actorId, "entry.update", { entryId });
      return memoryRealms.get(realmId) ?? null;
    }

    await ensureSeeded();
    const entry = await db.vaultEntry.findUnique({ where: { id: entryId } });
    if (!entry || entry.realmId !== realmId) return null;

    const updatedName = input.name ?? entry.name;
    const updatedParentId = input.parentId === undefined ? entry.parentId : input.parentId;
    const parent = updatedParentId
      ? await db.vaultEntry.findUnique({ where: { id: updatedParentId } })
      : null;
    const newPath = buildPath(updatedName, parent?.path ?? null);

    const oldPath = entry.path;
    await db.$transaction(async (tx) => {
      await tx.vaultEntry.update({
        where: { id: entry.id },
        data: {
          name: updatedName,
          parentId: updatedParentId,
          sealed: input.sealed ?? entry.sealed,
          checksum: input.checksum ?? entry.checksum,
          updatedLabel: "now",
          path: newPath,
        },
      });

      const descendants = await tx.vaultEntry.findMany({
        where: {
          realmId,
          path: { startsWith: `${oldPath}/` },
        },
      });

      for (const child of descendants) {
        const childPath = child.path.replace(oldPath, newPath);
        await tx.vaultEntry.update({
          where: { id: child.id },
          data: { path: childPath },
        });
      }
    });

    await logAudit(realmId, actorId, "entry.update", { entryId });
    return vaultRepository.getRealm(realmId);
  },

  async deleteEntry(realmId: string, entryId: string, actorId: string): Promise<RealmManifest | null> {
    if (!db) {
      const realm = memoryRealms.get(realmId);
      if (!realm) return null;
      const target = realm.entries.find((entry) => entry.id === entryId);
      if (!target) return realm;
      const entries = realm.entries.filter((entry) => !entry.path.startsWith(`${target.path}/`) && entry.id !== entryId);
      memoryRealms.set(realmId, { ...realm, entries });
      await logAudit(realmId, actorId, "entry.delete", { entryId });
      return memoryRealms.get(realmId) ?? null;
    }

    await ensureSeeded();
    await db.vaultEntry.delete({ where: { id: entryId } });
    await logAudit(realmId, actorId, "entry.delete", { entryId });
    return vaultRepository.getRealm(realmId);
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
    const realm = await vaultRepository.getRealm(realmId);
    if (!realm) throw new Error("Realm not found");

    const safeName = input.filename.replace(/[^a-zA-Z0-9._-]/g, "-");
    const versionGroupId = input.versionGroupId ?? randomUUID();
    const storagePath = `${realmId}/${versionGroupId}/${safeName}`;

    let uploadUrl: string | null = null;
    if (supabaseAdmin) {
      await ensureBucket(realm.storageBucket);
      const { data, error } = await supabaseAdmin
        .storage
        .from(realm.storageBucket)
        .createSignedUploadUrl(storagePath);
      if (!error && data?.signedUrl) {
        uploadUrl = data.signedUrl;
      }
    }

    const updatedRealm = await vaultRepository.createEntry(
      realmId,
      {
        name: input.filename,
        kind: "file",
        parentId: input.parentId ?? null,
        sizeBytes: input.sizeBytes,
        mimeType: input.contentType,
        storageBucket: realm.storageBucket,
        storagePath,
        versionGroupId,
      },
      actorId
    );

    const entry = updatedRealm?.entries.find((item) => item.storagePath === storagePath);
    if (!entry) {
      throw new Error("Upload entry creation failed");
    }

    await logAudit(realmId, actorId, "entry.upload", { entryId: entry.id, storagePath });
    return { entry, uploadUrl };
  },

  async searchEntries(params: {
    realmId: string;
    query?: string | null;
    ancestorId?: string | null;
    limit?: number;
  }): Promise<ManifestEntry[]> {
    const limit = params.limit ?? 200;
    const query = normalizeSearchQuery(params.query);

    if (!db) {
      const realm = memoryRealms.get(params.realmId);
      if (!realm) return [];

      const ancestor = params.ancestorId
        ? realm.entries.find((entry) => entry.id === params.ancestorId)
        : null;
      const scopedEntries = ancestor
        ? realm.entries.filter(
            (entry) =>
              entry.id === ancestor.id ||
              entry.path.startsWith(`${ancestor.path}/`)
          )
        : realm.entries;

      const filtered = query
        ? scopedEntries.filter(
            (entry) =>
              entry.name.toLowerCase().includes(query) ||
              entry.path.toLowerCase().includes(query)
          )
        : scopedEntries;

      return filtered.slice(0, limit);
    }

    await ensureSeeded();
    const ancestor = params.ancestorId
      ? await db.vaultEntry.findUnique({
          where: { id: params.ancestorId },
          select: { path: true, pathLtree: true },
        })
      : null;

    if (params.ancestorId && !ancestor) return [];

    const searchValue = params.query?.trim()
      ? `%${params.query.trim()}%`
      : null;

    const useLtree = ancestor?.pathLtree;
    if (useLtree) {
      const ltreeValue = String(useLtree);
      const rows = await db.$queryRaw<VaultEntry[]>(Prisma.sql`
        SELECT *
        FROM vault_entries
        WHERE "realmId" = ${params.realmId}
          AND path_ltree <@ text2ltree(${ltreeValue})
          ${searchValue ? Prisma.sql`AND (name ILIKE ${searchValue} OR path ILIKE ${searchValue})` : Prisma.sql``}
        ORDER BY name ASC
        LIMIT ${limit}
      `);
      return rows.map(toManifestEntry);
    }

    const where: Prisma.VaultEntryWhereInput = {
      realmId: params.realmId,
      ...(ancestor?.path ? { path: { startsWith: ancestor.path } } : {}),
      ...(searchValue
        ? {
            OR: [
              { name: { contains: params.query?.trim() ?? "", mode: "insensitive" } },
              { path: { contains: params.query?.trim() ?? "", mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const rows = await db.vaultEntry.findMany({
      where,
      orderBy: { name: "asc" },
      take: limit,
    });
    return rows.map(toManifestEntry);
  },

  async createDownloadUrl(
    realmId: string,
    entryId: string,
    actorId: string
  ): Promise<EntryDownload> {
    if (!db) {
      const realm = memoryRealms.get(realmId);
      const entry = realm?.entries.find((item) => item.id === entryId);
      await logAudit(realmId, actorId, "entry.download.request", { entryId });
      return { url: null, expiresIn: DOWNLOAD_URL_TTL_SECONDS };
    }

    await ensureSeeded();
    const entry = await db.vaultEntry.findUnique({ where: { id: entryId } });
    if (!entry || entry.realmId !== realmId) {
      return { url: null, expiresIn: DOWNLOAD_URL_TTL_SECONDS };
    }

    const bucket = entry.storageBucket;
    const path = entry.storagePath;
    if (!bucket || !path || !supabaseAdmin) {
      return { url: null, expiresIn: DOWNLOAD_URL_TTL_SECONDS };
    }

    const { data, error } = await supabaseAdmin
      .storage
      .from(bucket)
      .createSignedUrl(path, DOWNLOAD_URL_TTL_SECONDS);

    await logAudit(realmId, actorId, "entry.download.request", { entryId, storagePath: path });

    if (error || !data?.signedUrl) {
      return { url: null, expiresIn: DOWNLOAD_URL_TTL_SECONDS };
    }

    return { url: data.signedUrl, expiresIn: DOWNLOAD_URL_TTL_SECONDS };
  },

  async listProposals(): Promise<CouncilProposal[]> {
    if (!db) {
      memoryProposals = memoryProposals.map((proposal) => {
        const evaluated = evaluateProposal(proposal);
        return applyProposalActionMemory(evaluated);
      });
      return memoryProposals;
    }

    await ensureSeeded();
    const rows = await db.vaultCouncilProposal.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        votes: { orderBy: { createdAt: "desc" }, take: 5 },
      },
    });

    const evaluated = await db.$transaction(async (tx) => {
      const results: CouncilProposal[] = [];
      for (const row of rows) {
        const proposal = evaluateProposal(toCouncilProposal(row, row.votes));
        if (proposal.status !== row.status) {
          const updated = await tx.vaultCouncilProposal.update({
            where: { id: row.id },
            data: { status: proposal.status },
          });
          const executed = await applyProposalAction(tx, updated);
          results.push(evaluateProposal(toCouncilProposal(executed, row.votes)));
        } else if (proposal.status === "passed" && !row.executedAt) {
          const executed = await applyProposalAction(tx, row);
          results.push(evaluateProposal(toCouncilProposal(executed, row.votes)));
        } else {
          results.push(proposal);
        }
      }
      return results;
    });

    return evaluated;
  },

  async listProposalVotes(proposalId: string, limit = 50): Promise<CouncilVoteRecord[]> {
    if (!db) {
      const votes = memoryVoteRegistry.get(proposalId);
      if (!votes) return [];
      return Array.from(votes.entries())
        .slice(0, limit)
        .map(([voterId, direction]) => ({
          voterId,
          direction,
          createdAt: Date.now(),
        }));
    }

    await ensureSeeded();
    const rows = await db.vaultCouncilVote.findMany({
      where: { proposalId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return toCouncilVotes(rows);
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
    if (!db) {
      const proposal: CouncilProposal = {
        id: `C-${randomUUID().slice(0, 8).toUpperCase()}`,
        title: input.title,
        realmId: input.realmId,
        proposalType: input.proposalType,
        targetEntryId: input.targetEntryId ?? null,
        targetUserId: input.targetUserId ?? null,
        targetRole: input.targetRole ?? null,
        status: "open",
        votesFor: 0,
        votesAgainst: 0,
        quorum: input.quorum,
        closesAt: Date.now() + CLOSE_HOURS * 60 * 60 * 1000,
        executedAt: null,
        executionError: null,
      };

      memoryProposals = [proposal, ...memoryProposals];
      void logAudit(input.realmId, actorId, "proposal.create", {
        proposalId: proposal.id,
        proposalType: input.proposalType,
        targetEntryId: input.targetEntryId ?? null,
        targetUserId: input.targetUserId ?? null,
        targetRole: input.targetRole ?? null,
      });
      return proposal;
    }

    await ensureSeeded();
    const proposal = await db.vaultCouncilProposal.create({
      data: {
        id: `C-${randomUUID().slice(0, 8).toUpperCase()}`,
        title: input.title,
        realmId: input.realmId,
        proposalType: input.proposalType,
        targetEntryId: input.targetEntryId ?? null,
        targetUserId: input.targetUserId ?? null,
        targetRole: input.targetRole ?? null,
        status: "open",
        votesFor: 0,
        votesAgainst: 0,
        quorum: input.quorum,
        closesAt: new Date(Date.now() + CLOSE_HOURS * 60 * 60 * 1000),
      },
    });

    await logAudit(input.realmId, actorId, "proposal.create", {
      proposalId: proposal.id,
      proposalType: input.proposalType,
      targetEntryId: input.targetEntryId ?? null,
      targetUserId: input.targetUserId ?? null,
      targetRole: input.targetRole ?? null,
    });
    return toCouncilProposal(proposal);
  },

  async executeProposal(proposalId: string, actorId: string): Promise<CouncilProposal | null> {
    if (!db) {
      const proposal = memoryProposals.find((item) => item.id === proposalId);
      if (!proposal) return null;

      const evaluated = evaluateProposal(proposal);
      const executed = applyProposalActionMemory(evaluated);
      memoryProposals = memoryProposals.map((item) => (item.id === proposalId ? executed : item));
      await logAudit(executed.realmId, actorId, "proposal.execute.manual", { proposalId });
      return executed;
    }

    await ensureSeeded();
    return db.$transaction(async (tx) => {
      const row = await tx.vaultCouncilProposal.findUnique({
        where: { id: proposalId },
      });
      if (!row) return null;

      let proposal = evaluateProposal(toCouncilProposal(row));
      if (proposal.status !== row.status) {
        const updatedRow = await tx.vaultCouncilProposal.update({
          where: { id: row.id },
          data: { status: proposal.status },
        });
        proposal = toCouncilProposal(updatedRow);
      }

      if (proposal.status !== "passed") {
        return proposal;
      }

      if (row.executedAt) {
        return toCouncilProposal(row);
      }

      const executed = await applyProposalAction(tx, row);
      await tx.vaultAuditLog.create({
        data: {
          realmId: row.realmId,
          actorId,
          action: "proposal.execute.manual",
          metadata: { proposalId },
        },
      });
      return toCouncilProposal(executed);
    });
  },

  async castVote(input: {
    proposalId: string;
    voterId: string;
    direction: VoteDirection;
  }): Promise<CouncilProposal | null> {
    if (!db) {
      const proposal = memoryProposals.find((item) => item.id === input.proposalId);
      if (!proposal) return null;

      if (proposal.status !== "open") {
        return proposal;
      }

      const existing = memoryVoteRegistry.get(proposal.id) ?? new Map<string, VoteDirection>();
      if (existing.has(input.voterId)) {
        return proposal;
      }

      existing.set(input.voterId, input.direction);
      memoryVoteRegistry.set(proposal.id, existing);

      const updated = applyProposalActionMemory(
        evaluateProposal({
          ...proposal,
          votesFor: proposal.votesFor + (input.direction === "for" ? 1 : 0),
          votesAgainst: proposal.votesAgainst + (input.direction === "against" ? 1 : 0),
        })
      );

      memoryProposals = memoryProposals.map((item) => (item.id === proposal.id ? updated : item));
      void logAudit(proposal.realmId, input.voterId, "proposal.vote", {
        proposalId: proposal.id,
        direction: input.direction,
      });
      return updated;
    }

    await ensureSeeded();
    return db.$transaction(async (tx) => {
      const row = await tx.vaultCouncilProposal.findUnique({
        where: { id: input.proposalId },
      });
      if (!row) return null;

      let proposal = evaluateProposal(toCouncilProposal(row));
      if (proposal.status !== row.status) {
        const updatedRow = await tx.vaultCouncilProposal.update({
          where: { id: row.id },
          data: { status: proposal.status },
        });
        proposal = toCouncilProposal(updatedRow);
      }

      if (proposal.status !== "open") {
        return proposal;
      }

      const existingVote = await tx.vaultCouncilVote.findUnique({
        where: {
          proposalId_voterId: {
            proposalId: input.proposalId,
            voterId: input.voterId,
          },
        },
      });
      if (existingVote) {
        return proposal;
      }

      const updatedRow = await tx.vaultCouncilProposal.update({
        where: { id: row.id },
        data: {
          votesFor: { increment: input.direction === "for" ? 1 : 0 },
          votesAgainst: { increment: input.direction === "against" ? 1 : 0 },
        },
      });

      await tx.vaultCouncilVote.create({
        data: {
          proposalId: input.proposalId,
          voterId: input.voterId,
          direction: input.direction,
        },
      });
      await tx.vaultAuditLog.create({
        data: {
          realmId: row.realmId,
          actorId: input.voterId,
          action: "proposal.vote",
          metadata: {
            proposalId: input.proposalId,
            direction: input.direction,
          },
        },
      });

      let evaluated = evaluateProposal(toCouncilProposal(updatedRow));
      if (evaluated.status !== updatedRow.status) {
        const finalRow = await tx.vaultCouncilProposal.update({
          where: { id: updatedRow.id },
          data: { status: evaluated.status },
        });
        evaluated = toCouncilProposal(finalRow);
      }

      if (evaluated.status === "passed" && !updatedRow.executedAt) {
        const executed = await applyProposalAction(tx, updatedRow);
        return toCouncilProposal(executed);
      }

      return evaluated;
    });
  },
};
