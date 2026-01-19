import { t } from "elysia";

export const RealmIdParamSchema = t.Object({
  id: t.String(),
});

export const EntryParamsSchema = t.Object({
  realmId: t.String(),
  entryId: t.String(),
});

export const VaultSearchQuerySchema = t.Object({
  query: t.Optional(t.String()),
  ancestor_id: t.Optional(t.String()),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 200 })),
});

export const CreateEntrySchema = t.Object({
  name: t.String(),
  kind: t.Union([
    t.Literal("folder"),
    t.Literal("file"),
    t.Literal("contract"),
    t.Literal("relic"),
    t.Literal("index"),
  ]),
  parentId: t.Optional(t.Union([t.String(), t.Null()])),
  sizeBytes: t.Optional(t.Number()),
  checksum: t.Optional(t.String()),
  storageBucket: t.Optional(t.String()),
  storagePath: t.Optional(t.String()),
  mimeType: t.Optional(t.String()),
  versionGroupId: t.Optional(t.String()),
});

export const UpdateEntrySchema = t.Object({
  name: t.Optional(t.String()),
  parentId: t.Optional(t.Union([t.String(), t.Null()])),
  sealed: t.Optional(t.Boolean()),
  checksum: t.Optional(t.String()),
});

export const CreateUploadSchema = t.Object({
  filename: t.String(),
  contentType: t.String(),
  sizeBytes: t.Number(),
  parentId: t.Optional(t.Union([t.String(), t.Null()])),
  versionGroupId: t.Optional(t.String()),
});

export const InviteMemberSchema = t.Object({
  invitee: t.String(),
  role: t.Union([
    t.Literal("owner"),
    t.Literal("steward"),
    t.Literal("council"),
    t.Literal("viewer"),
  ]),
});

export const MemberParamsSchema = t.Object({
  realmId: t.String(),
  userId: t.String(),
});

export const InviteIdParamSchema = t.Object({
  id: t.String(),
});

export const UpdateMemberSchema = t.Object({
  role: t.Union([
    t.Literal("owner"),
    t.Literal("steward"),
    t.Literal("council"),
    t.Literal("viewer"),
  ]),
});

export const AuditQuerySchema = t.Object({
  limit: t.Optional(t.Numeric({ minimum: 1 })),
});

export const CreateProposalSchema = t.Object({
  title: t.String(),
  realmId: t.String(),
  quorum: t.Numeric({ minimum: 1 }),
  proposalType: t.Union([
    t.Literal("seal_entry"),
    t.Literal("unseal_entry"),
    t.Literal("grant_role"),
    t.Literal("revoke_role"),
  ]),
  targetEntryId: t.Optional(t.Union([t.String(), t.Null()])),
  targetUserId: t.Optional(t.Union([t.String(), t.Null()])),
  targetRole: t.Optional(
    t.Union([
      t.Literal("owner"),
      t.Literal("steward"),
      t.Literal("council"),
      t.Literal("viewer"),
    ])
  ),
});

export const ProposalIdParamSchema = t.Object({
  id: t.String(),
});

export const ProposalVotesQuerySchema = t.Object({
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 200 })),
});

export const CastVoteSchema = t.Object({
  direction: t.Union([t.Literal("for"), t.Literal("against")]),
  voterId: t.Optional(t.String()),
});
