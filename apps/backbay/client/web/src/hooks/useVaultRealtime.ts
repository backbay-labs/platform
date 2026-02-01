'use client';

import { useEffect, useRef } from 'react';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { getSupabase } from '@/lib/supabase';
import { useVaultStore } from '@/state/vaultStore';
import type {
  AuditLogEntry,
  CouncilProposal,
  ManifestEntry,
  RealmInvite,
  RealmManifest,
  RealmMember,
} from '@/types/vault';

const readKey = <T>(row: Record<string, unknown>, key: string, fallback?: T): T | undefined => {
  if (key in row) return row[key] as T;
  const snake = key.replace(/[A-Z]/g, (match) => `_${match.toLowerCase()}`);
  if (snake in row) return row[snake] as T;
  return fallback;
};

const parseNumber = (value: unknown, fallback: number | null = null): number | null => {
  if (value === null || value === undefined) return fallback;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const parseTimestamp = (value: unknown): number | null => {
  if (!value) return null;
  if (value instanceof Date) return value.getTime();
  const parsed = new Date(String(value));
  const time = parsed.getTime();
  return Number.isFinite(time) ? time : null;
};

const toManifestEntry = (row: Record<string, unknown>): ManifestEntry => {
  const sizeBytes = parseNumber(readKey(row, 'sizeBytes'));
  const version = parseNumber(readKey(row, 'version'), 1) ?? 1;
  const updatedLabel =
    readKey<string>(row, 'updatedLabel') ??
    readKey<string>(row, 'updatedAt') ??
    'now';

  return {
    id: String(readKey(row, 'id') ?? ''),
    name: String(readKey(row, 'name') ?? ''),
    kind: String(readKey(row, 'kind') ?? 'file') as ManifestEntry['kind'],
    size: String(readKey(row, 'size') ?? '-'),
    updatedAt: updatedLabel,
    access: String(readKey(row, 'access') ?? 'steward') as ManifestEntry['access'],
    sealed: Boolean(readKey(row, 'sealed')),
    parentId: (readKey(row, 'parentId') as string | null | undefined) ?? null,
    path: String(readKey(row, 'path') ?? '/'),
    storageBucket: (readKey(row, 'storageBucket') as string | null | undefined) ?? null,
    storagePath: (readKey(row, 'storagePath') as string | null | undefined) ?? null,
    sizeBytes: sizeBytes ?? null,
    checksum: (readKey(row, 'checksum') as string | null | undefined) ?? null,
    mimeType: (readKey(row, 'mimeType') as string | null | undefined) ?? null,
    version: version,
    versionGroupId: (readKey(row, 'versionGroupId') as string | null | undefined) ?? null,
  };
};

const toCouncilProposal = (row: Record<string, unknown>): CouncilProposal => {
  const closesAt = parseTimestamp(readKey(row, 'closesAt')) ?? Date.now();
  const executedAt = parseTimestamp(readKey(row, 'executedAt'));

  return {
    id: String(readKey(row, 'id') ?? ''),
    title: String(readKey(row, 'title') ?? ''),
    realmId: String(readKey(row, 'realmId') ?? ''),
    proposalType: String(readKey(row, 'proposalType') ?? 'seal_entry') as CouncilProposal['proposalType'],
    targetEntryId: (readKey(row, 'targetEntryId') as string | null | undefined) ?? null,
    targetUserId: (readKey(row, 'targetUserId') as string | null | undefined) ?? null,
    targetRole: (readKey(row, 'targetRole') as CouncilProposal['targetRole'] | null | undefined) ?? null,
    status: String(readKey(row, 'status') ?? 'open') as CouncilProposal['status'],
    votesFor: parseNumber(readKey(row, 'votesFor'), 0) ?? 0,
    votesAgainst: parseNumber(readKey(row, 'votesAgainst'), 0) ?? 0,
    quorum: parseNumber(readKey(row, 'quorum'), 0) ?? 0,
    closesAt,
    executedAt: executedAt ?? null,
    executionError: (readKey(row, 'executionError') as string | null | undefined) ?? null,
  };
};

const toRealmMember = (row: Record<string, unknown>): RealmMember => {
  const joinedAt = readKey(row, 'joinedAt');
  const joinedAtValue =
    joinedAt instanceof Date
      ? joinedAt.toISOString()
      : typeof joinedAt === 'string'
        ? joinedAt
        : new Date().toISOString();

  return {
    realmId: String(readKey(row, 'realmId') ?? ''),
    userId: String(readKey(row, 'userId') ?? ''),
    role: String(readKey(row, 'role') ?? 'viewer') as RealmMember['role'],
    joinedAt: joinedAtValue,
  };
};

const toRealmInvite = (row: Record<string, unknown>): RealmInvite => {
  const createdAt = readKey(row, 'createdAt');
  const acceptedAt = readKey(row, 'acceptedAt');

  return {
    id: String(readKey(row, 'id') ?? ''),
    realmId: String(readKey(row, 'realmId') ?? ''),
    invitee: String(readKey(row, 'invitee') ?? ''),
    role: String(readKey(row, 'role') ?? 'viewer') as RealmInvite['role'],
    status: String(readKey(row, 'status') ?? 'pending') as RealmInvite['status'],
    inviterId: String(readKey(row, 'inviterId') ?? ''),
    createdAt:
      createdAt instanceof Date
        ? createdAt.toISOString()
        : typeof createdAt === 'string'
          ? createdAt
          : new Date().toISOString(),
    acceptedAt:
      acceptedAt instanceof Date
        ? acceptedAt.toISOString()
        : typeof acceptedAt === 'string'
          ? acceptedAt
          : null,
  };
};

const toAuditEntry = (row: Record<string, unknown>): AuditLogEntry => {
  const createdAt = readKey(row, 'createdAt');

  return {
    id: String(readKey(row, 'id') ?? ''),
    realmId: String(readKey(row, 'realmId') ?? ''),
    actorId: String(readKey(row, 'actorId') ?? ''),
    action: String(readKey(row, 'action') ?? ''),
    metadata: (readKey(row, 'metadata') as Record<string, unknown> | null | undefined) ?? null,
    createdAt:
      createdAt instanceof Date
        ? createdAt.toISOString()
        : typeof createdAt === 'string'
          ? createdAt
          : new Date().toISOString(),
  };
};

const toRealmManifest = (row: Record<string, unknown>): RealmManifest => {
  const existing = useVaultStore.getState().realms.find(
    (realm) => realm.id === String(readKey(row, 'id') ?? '')
  );

  return {
    id: String(readKey(row, 'id') ?? ''),
    name: String(readKey(row, 'name') ?? ''),
    status: String(readKey(row, 'status') ?? 'active') as RealmManifest['status'],
    steward: String(readKey(row, 'steward') ?? ''),
    storageUsed: parseNumber(readKey(row, 'storageUsed'), 0) ?? 0,
    storageTotal: parseNumber(readKey(row, 'storageTotal'), 0) ?? 0,
    vaultId: String(readKey(row, 'vaultId') ?? ''),
    storageBucket: String(readKey(row, 'storageBucket') ?? ''),
    sigils: Array.isArray(readKey(row, 'sigils')) ? (readKey(row, 'sigils') as string[]) : [],
    entries: existing?.entries ?? [],
  };
};

const getRealmIdFromPayload = (payload: RealtimePostgresChangesPayload<Record<string, unknown>>): string | null => {
  const row = (payload.new || payload.old) as Record<string, unknown> | null;
  if (!row) return null;
  const realmId = readKey(row, 'realmId') ?? readKey(row, 'realm_id');
  return realmId ? String(realmId) : null;
};

interface UseVaultRealtimeOptions {
  realmId: string | null;
  enabled?: boolean;
}

export function useVaultRealtime({ realmId, enabled = true }: UseVaultRealtimeOptions) {
  const upsertRealm = useVaultStore((state) => state.upsertRealm);
  const upsertEntry = useVaultStore((state) => state.upsertEntry);
  const removeEntry = useVaultStore((state) => state.removeEntry);
  const upsertProposal = useVaultStore((state) => state.upsertProposal);
  const removeProposal = useVaultStore((state) => state.removeProposal);
  const upsertMember = useVaultStore((state) => state.upsertMember);
  const removeMember = useVaultStore((state) => state.removeMember);
  const upsertInvite = useVaultStore((state) => state.upsertInvite);
  const removeInvite = useVaultStore((state) => state.removeInvite);
  const appendAudit = useVaultStore((state) => state.appendAudit);
  const refreshProposals = useVaultStore((state) => state.refreshProposals);

  const refreshTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled || !realmId) return;

    const supabase = getSupabase();
    if (!supabase) return;

    let isMounted = true;

    const syncRealtimeAuth = async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session?.access_token) {
        supabase.realtime.setAuth(data.session.access_token);
      }
    };

    void syncRealtimeAuth();

    const realmFilter = `realmId=eq.${realmId}`;
    const realmByIdFilter = `id=eq.${realmId}`;

    const realmChannel = supabase.channel(`vault-realm:${realmId}`);
    realmChannel
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'vault_entries', filter: realmFilter },
        (payload) => {
          const row = (payload.new || payload.old) as Record<string, unknown> | null;
          if (!row) return;
          const targetRealm = getRealmIdFromPayload(payload);
          if (!targetRealm) return;
          if (payload.eventType === 'DELETE') {
            removeEntry(targetRealm, String(readKey(row, 'id') ?? ''));
            return;
          }
          upsertEntry(targetRealm, toManifestEntry(row));
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'vault_realm_members', filter: realmFilter },
        (payload) => {
          const row = (payload.new || payload.old) as Record<string, unknown> | null;
          if (!row) return;
          if (payload.eventType === 'DELETE') {
            const member = toRealmMember(row);
            removeMember(member.realmId, member.userId);
            return;
          }
          upsertMember(toRealmMember(row));
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'vault_realm_invites', filter: realmFilter },
        (payload) => {
          const row = (payload.new || payload.old) as Record<string, unknown> | null;
          if (!row) return;
          if (payload.eventType === 'DELETE') {
            const inviteId = String(readKey(row, 'id') ?? '');
            removeInvite(inviteId);
            return;
          }
          upsertInvite(toRealmInvite(row));
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'vault_audit_log', filter: realmFilter },
        (payload) => {
          const row = payload.new as Record<string, unknown> | null;
          if (!row) return;
          appendAudit(toAuditEntry(row));
        }
      )
      .subscribe();

    const councilChannel = supabase.channel(`vault-council:${realmId}`);
    councilChannel
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'vault_council_proposals', filter: realmFilter },
        (payload) => {
          const row = (payload.new || payload.old) as Record<string, unknown> | null;
          if (!row) return;
          if (payload.eventType === 'DELETE') {
            const proposalId = String(readKey(row, 'id') ?? '');
            removeProposal(proposalId);
            return;
          }
          upsertProposal(toCouncilProposal(row));
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'vault_council_votes' },
        () => {
          if (!isMounted) return;
          if (refreshTimer.current) {
            window.clearTimeout(refreshTimer.current);
          }
          refreshTimer.current = window.setTimeout(() => {
            void refreshProposals();
          }, 250);
        }
      )
      .subscribe();

    const realmMetaChannel = supabase.channel(`vault-realms:${realmId}`);
    realmMetaChannel
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'vault_realms', filter: realmByIdFilter },
        (payload) => {
          const row = (payload.new || payload.old) as Record<string, unknown> | null;
          if (!row) return;
          if (payload.eventType === 'DELETE') return;
          upsertRealm(toRealmManifest(row));
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      if (refreshTimer.current) {
        window.clearTimeout(refreshTimer.current);
        refreshTimer.current = null;
      }
      supabase.removeChannel(realmChannel);
      supabase.removeChannel(councilChannel);
      supabase.removeChannel(realmMetaChannel);
    };
  }, [appendAudit, enabled, realmId, refreshProposals, removeEntry, removeInvite, removeMember, removeProposal, upsertEntry, upsertInvite, upsertMember, upsertProposal, upsertRealm]);
}
