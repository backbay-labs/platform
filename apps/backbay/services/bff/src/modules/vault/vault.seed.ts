import type {
  CouncilProposal,
  RealmManifest,
  RealmMember,
  RealmInvite,
  AuditLogEntry,
} from "./vault.types";

const now = Date.now();

export const seedRealmManifests: RealmManifest[] = [
  {
    id: "sanctum-prime",
    name: "Sanctum Prime",
    status: "active",
    steward: "0x71c4a9b7d3e4c0de",
    storageUsed: 418,
    storageTotal: 1024,
    vaultId: "VLT-SP-01",
    storageBucket: "vault-sanctum-prime",
    sigils: ["Council Seal", "Steward Key", "Dock Access"],
    entries: [
      { id: "m-001", name: "Manifest", kind: "folder", size: "-", updatedAt: "2h", access: "council", path: "/Manifest", parentId: null, version: 1, versionGroupId: "m-001" },
      { id: "m-002", name: "Relics", kind: "folder", size: "-", updatedAt: "6h", access: "steward", path: "/Relics", parentId: null, version: 1, versionGroupId: "m-002" },
      { id: "m-003", name: "Covenant-Alpha", kind: "contract", size: "82kb", updatedAt: "1d", access: "council", sealed: true, path: "/Covenant-Alpha", parentId: null, version: 1, versionGroupId: "m-003" },
      { id: "m-004", name: "Ingress-Map", kind: "file", size: "14mb", updatedAt: "3d", access: "open", path: "/Ingress-Map", parentId: null, version: 1, versionGroupId: "m-004", sizeBytes: 14000000, checksum: null },
      { id: "m-005", name: "Index-Prime", kind: "index", size: "6mb", updatedAt: "5d", access: "steward", path: "/Index-Prime", parentId: null, version: 1, versionGroupId: "m-005" },
    ],
  },
  {
    id: "pilgrim-gate",
    name: "Pilgrim Gate",
    status: "building",
    steward: "0x5c14b7f2a8d19b7e",
    storageUsed: 122,
    storageTotal: 768,
    vaultId: "VLT-PG-07",
    storageBucket: "vault-pilgrim-gate",
    sigils: ["Steward Key", "Forge Permit"],
    entries: [
      { id: "m-101", name: "Dock Ledger", kind: "file", size: "2mb", updatedAt: "4h", access: "steward", path: "/Dock Ledger", parentId: null, version: 1, versionGroupId: "m-101", sizeBytes: 2000000, checksum: null },
      { id: "m-102", name: "Pilgrim Relics", kind: "folder", size: "-", updatedAt: "1d", access: "steward", path: "/Pilgrim Relics", parentId: null, version: 1, versionGroupId: "m-102" },
      { id: "m-103", name: "Transit Rights", kind: "contract", size: "45kb", updatedAt: "2d", access: "council", path: "/Transit Rights", parentId: null, version: 1, versionGroupId: "m-103" },
      { id: "m-104", name: "Atlas Shards", kind: "relic", size: "8mb", updatedAt: "5d", access: "open", path: "/Atlas Shards", parentId: null, version: 1, versionGroupId: "m-104" },
    ],
  },
  {
    id: "aegis-ward",
    name: "Aegis Ward",
    status: "archived",
    steward: "0x88d042f1e9a44a21",
    storageUsed: 690,
    storageTotal: 690,
    vaultId: "VLT-AW-12",
    storageBucket: "vault-aegis-ward",
    sigils: ["Council Seal", "Quarantine Lock"],
    entries: [
      { id: "m-201", name: "Ward Archive", kind: "folder", size: "-", updatedAt: "3w", access: "council", sealed: true, path: "/Ward Archive", parentId: null, version: 1, versionGroupId: "m-201" },
      { id: "m-202", name: "Chain Logs", kind: "file", size: "120mb", updatedAt: "1mo", access: "council", sealed: true, path: "/Chain Logs", parentId: null, version: 1, versionGroupId: "m-202", sizeBytes: 120000000, checksum: null },
      { id: "m-203", name: "Vault Index", kind: "index", size: "4mb", updatedAt: "2mo", access: "steward", path: "/Vault Index", parentId: null, version: 1, versionGroupId: "m-203" },
    ],
  },
];

export const seedCouncilProposals: CouncilProposal[] = [
  {
    id: "C-014",
    title: "Authorize Atlas Bridge for Sanctum Prime",
    realmId: "sanctum-prime",
    proposalType: "grant_role",
    targetEntryId: null,
    targetUserId: "0x71c4a9b7d3e4c0de",
    targetRole: "council",
    status: "open",
    votesFor: 62,
    votesAgainst: 12,
    quorum: 90,
    closesAt: now + 12 * 60 * 60 * 1000,
    executedAt: null,
    executionError: null,
  },
  {
    id: "C-011",
    title: "Seal Relic Transit to Pilgrim Gate",
    realmId: "pilgrim-gate",
    proposalType: "seal_entry",
    targetEntryId: "m-104",
    targetUserId: null,
    targetRole: null,
    status: "passed",
    votesFor: 84,
    votesAgainst: 6,
    quorum: 80,
    closesAt: now - 6 * 60 * 60 * 1000,
    executedAt: now - 5 * 60 * 60 * 1000,
    executionError: null,
  },
  {
    id: "C-009",
    title: "Lift Quarantine on Aegis Ward",
    realmId: "aegis-ward",
    proposalType: "unseal_entry",
    targetEntryId: "m-202",
    targetUserId: null,
    targetRole: null,
    status: "failed",
    votesFor: 34,
    votesAgainst: 58,
    quorum: 70,
    closesAt: now - 24 * 60 * 60 * 1000,
    executedAt: null,
    executionError: null,
  },
];

export const seedRealmMembers: RealmMember[] = [
  { realmId: "sanctum-prime", userId: "0x71c4a9b7d3e4c0de", role: "owner", joinedAt: "2025-01-03" },
  { realmId: "pilgrim-gate", userId: "0x5c14b7f2a8d19b7e", role: "steward", joinedAt: "2025-01-10" },
  { realmId: "aegis-ward", userId: "0x88d042f1e9a44a21", role: "council", joinedAt: "2025-01-18" },
];

export const seedRealmInvites: RealmInvite[] = [
  {
    id: "invite-01",
    realmId: "sanctum-prime",
    invitee: "0x93b6e1c402f8b6e9",
    role: "viewer",
    status: "pending",
    inviterId: "0x71c4a9b7d3e4c0de",
    createdAt: "2025-01-20",
    acceptedAt: null,
  },
];

export const seedAuditLog: AuditLogEntry[] = [
  {
    id: "audit-01",
    realmId: "sanctum-prime",
    actorId: "0x71c4a9b7d3e4c0de",
    action: "realm.seeded",
    metadata: { note: "Initial realm provisioning" },
    createdAt: "2025-01-02T10:24:00Z",
  },
];
