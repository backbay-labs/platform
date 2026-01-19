import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { success } from "../../core/types";
import {
  CastVoteSchema,
  CreateEntrySchema,
  CreateProposalSchema,
  CreateUploadSchema,
  EntryParamsSchema,
  InviteIdParamSchema,
  InviteMemberSchema,
  MemberParamsSchema,
  UpdateEntrySchema,
  UpdateMemberSchema,
  AuditQuerySchema,
  ProposalIdParamSchema,
  ProposalVotesQuerySchema,
  RealmIdParamSchema,
  VaultSearchQuerySchema,
} from "./vault.dto";
import { vaultService } from "./vault.service";

export const vaultRoutes = new Elysia({ name: "vault-routes", prefix: "/vault" })
  .use(identityMiddleware)
  .get(
    "/realms",
    async () => success(await vaultService.listRealms()),
    { detail: { tags: ["vault"], summary: "List realms" } }
  )
  .get(
    "/realms/:id",
    async ({ params }) => {
      const realm = await vaultService.getRealm(params.id);
      return success(realm);
    },
    { params: RealmIdParamSchema, detail: { tags: ["vault"], summary: "Get realm manifest" } }
  )
  .get(
    "/realms/:id/members",
    async ({ params }) => success(await vaultService.listMembers(params.id)),
    { params: RealmIdParamSchema, detail: { tags: ["vault"], summary: "List realm members" } }
  )
  .get(
    "/realms/:id/invites",
    async ({ params }) => success(await vaultService.listInvites(params.id)),
    { params: RealmIdParamSchema, detail: { tags: ["vault"], summary: "List realm invites" } }
  )
  .post(
    "/realms/:id/invites",
    async ({ params, body, identity }) => {
      const invite = await vaultService.inviteMember(
        params.id,
        { invitee: body.invitee, role: body.role },
        identity.userId
      );
      return success(invite);
    },
    { params: RealmIdParamSchema, body: InviteMemberSchema, detail: { tags: ["vault"], summary: "Invite member" } }
  )
  .post(
    "/invites/:id/accept",
    async ({ params, identity }) => {
      const invite = await vaultService.acceptInvite(params.id, identity.userId);
      return success(invite);
    },
    { params: InviteIdParamSchema, detail: { tags: ["vault"], summary: "Accept invite" } }
  )
  .patch(
    "/realms/:realmId/members/:userId",
    async ({ params, body, identity }) => {
      const member = await vaultService.updateMemberRole(
        params.realmId,
        params.userId,
        body.role,
        identity.userId
      );
      return success(member);
    },
    {
      params: MemberParamsSchema,
      body: UpdateMemberSchema,
      detail: { tags: ["vault"], summary: "Update member role" },
    }
  )
  .delete(
    "/realms/:realmId/members/:userId",
    async ({ params, identity }) => {
      const removed = await vaultService.removeMember(params.realmId, params.userId, identity.userId);
      return success(removed);
    },
    {
      params: MemberParamsSchema,
      detail: { tags: ["vault"], summary: "Remove member" },
    }
  )
  .get(
    "/realms/:id/audit",
    async ({ params, query }) => {
      const entries = await vaultService.listAudit(params.id, query.limit);
      return success(entries);
    },
    {
      params: RealmIdParamSchema,
      query: AuditQuerySchema,
      detail: { tags: ["vault"], summary: "List audit log" },
    }
  )
  .post(
    "/realms/:id/entries",
    async ({ params, body, identity }) => {
      const realm = await vaultService.createEntry(
        params.id,
        {
          name: body.name,
          kind: body.kind,
          parentId: body.parentId,
          sizeBytes: body.sizeBytes,
          checksum: body.checksum,
          storageBucket: body.storageBucket,
          storagePath: body.storagePath,
          mimeType: body.mimeType,
          versionGroupId: body.versionGroupId,
        },
        identity.userId
      );
      return success(realm);
    },
    {
      params: RealmIdParamSchema,
      body: CreateEntrySchema,
      detail: { tags: ["vault"], summary: "Create realm entry" },
    }
  )
  .post(
    "/realms/:id/uploads",
    async ({ params, body, identity }) => {
      const session = await vaultService.createUploadSession(
        params.id,
        {
          filename: body.filename,
          contentType: body.contentType,
          sizeBytes: body.sizeBytes,
          parentId: body.parentId,
          versionGroupId: body.versionGroupId,
        },
        identity.userId
      );
      return success(session);
    },
    {
      params: RealmIdParamSchema,
      body: CreateUploadSchema,
      detail: { tags: ["vault"], summary: "Create upload session" },
    }
  )
  .get(
    "/realms/:id/entries/search",
    async ({ params, query }) =>
      success(
        await vaultService.searchEntries({
          realmId: params.id,
          query: query.query,
          ancestorId: query.ancestor_id ?? null,
          limit: query.limit,
        })
      ),
    {
      params: RealmIdParamSchema,
      query: VaultSearchQuerySchema,
      detail: { tags: ["vault"], summary: "Search realm entries" },
    }
  )
  .get(
    "/realms/:realmId/entries/:entryId/download",
    async ({ params, identity }) => {
      const download = await vaultService.createDownloadUrl(
        params.realmId,
        params.entryId,
        identity.userId
      );
      return success(download);
    },
    {
      params: EntryParamsSchema,
      detail: { tags: ["vault"], summary: "Create entry download URL" },
    }
  )
  .patch(
    "/realms/:realmId/entries/:entryId",
    async ({ params, body, identity }) => {
      const realm = await vaultService.updateEntry(
        params.realmId,
        params.entryId,
        {
          name: body.name,
          parentId: body.parentId,
          sealed: body.sealed,
          checksum: body.checksum,
        },
        identity.userId
      );
      return success(realm);
    },
    {
      params: EntryParamsSchema,
      body: UpdateEntrySchema,
      detail: { tags: ["vault"], summary: "Update entry" },
    }
  )
  .delete(
    "/realms/:realmId/entries/:entryId",
    async ({ params, identity }) => {
      const realm = await vaultService.deleteEntry(params.realmId, params.entryId, identity.userId);
      return success(realm);
    },
    {
      params: EntryParamsSchema,
      detail: { tags: ["vault"], summary: "Delete entry" },
    }
  )
  .get(
    "/council/proposals",
    async () => success(await vaultService.listProposals()),
    { detail: { tags: ["vault"], summary: "List council proposals" } }
  )
  .get(
    "/council/proposals/:id/votes",
    async ({ params, query }) =>
      success(await vaultService.listProposalVotes(params.id, query.limit)),
    {
      params: ProposalIdParamSchema,
      query: ProposalVotesQuerySchema,
      detail: { tags: ["vault"], summary: "List proposal votes" },
    }
  )
  .post(
    "/council/proposals",
    async ({ body, identity }) => {
      const proposal = await vaultService.createProposal(
        {
          title: body.title,
          realmId: body.realmId,
          quorum: body.quorum,
          proposalType: body.proposalType,
          targetEntryId: body.targetEntryId,
          targetUserId: body.targetUserId,
          targetRole: body.targetRole,
        },
        identity.userId
      );
      return success(proposal);
    },
    { body: CreateProposalSchema, detail: { tags: ["vault"], summary: "Create council proposal" } }
  )
  .post(
    "/council/proposals/:id/execute",
    async ({ params, identity }) =>
      success(await vaultService.executeProposal(params.id, identity.userId)),
    {
      params: ProposalIdParamSchema,
      detail: { tags: ["vault"], summary: "Execute council proposal" },
    }
  )
  .post(
    "/council/proposals/:id/votes",
    async ({ params, body, identity }) => {
      const voterId = body.voterId ?? identity.userId;
      const proposal = await vaultService.castVote({
        proposalId: params.id,
        voterId,
        direction: body.direction,
      });
      return success(proposal);
    },
    {
      params: ProposalIdParamSchema,
      body: CastVoteSchema,
      detail: { tags: ["vault"], summary: "Cast council vote" },
    }
  );
