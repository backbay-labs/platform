import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { success } from "../../core/types";
import {
  AddCollaboratorSchema,
  CollaboratorIdParamSchema,
  CreateWorkspaceSchema,
  ListWorkspacesQuerySchema,
  UpdateCollaboratorSchema,
  UpdateWorkspaceSchema,
  WorkspaceIdParamSchema,
} from "./workspaces.dto";
import { workspacesService } from "./workspaces.service";

export const workspacesRoutes = new Elysia({ name: "workspaces-routes", prefix: "/workspaces" })
  .use(identityMiddleware)
  .get(
    "/",
    async ({ query, identity }) =>
      success(
        await workspacesService.listWorkspaces({
          user_id: identity?.userId ?? "user-demo",
          limit: query.limit,
          offset: query.offset,
        })
      ),
    { query: ListWorkspacesQuerySchema, detail: { tags: ["workspaces"], summary: "List workspaces" } }
  )
  .post(
    "/",
    async ({ body, identity }) =>
      success(
        await workspacesService.createWorkspace({
          name: body.name,
          owner_id: identity?.userId ?? "user-demo",
          spend_cap_usd: body.spend_cap_usd,
          collaborators: body.collaborators,
        })
      ),
    { body: CreateWorkspaceSchema, detail: { tags: ["workspaces"], summary: "Create workspace" } }
  )
  .get(
    "/:id",
    async ({ params, identity }) =>
      success(await workspacesService.getWorkspace(params.id, identity?.userId ?? "user-demo")),
    { params: WorkspaceIdParamSchema, detail: { tags: ["workspaces"], summary: "Get workspace" } }
  )
  .patch(
    "/:id",
    async ({ params, body, identity }) =>
      success(
        await workspacesService.updateWorkspace(params.id, identity?.userId ?? "user-demo", {
          name: body.name,
          spend_cap_usd: body.spend_cap_usd,
        })
      ),
    {
      params: WorkspaceIdParamSchema,
      body: UpdateWorkspaceSchema,
      detail: { tags: ["workspaces"], summary: "Update workspace" },
    }
  )
  .delete(
    "/:id",
    async ({ params, identity }) => {
      await workspacesService.deleteWorkspace(params.id, identity?.userId ?? "user-demo");
      return success({ deleted: true });
    },
    { params: WorkspaceIdParamSchema, detail: { tags: ["workspaces"], summary: "Delete workspace" } }
  )
  // Collaborator endpoints
  .post(
    "/:id/collaborators",
    async ({ params, body, identity }) =>
      success(
        await workspacesService.addCollaborator(params.id, identity?.userId ?? "user-demo", {
          user_id: body.user_id,
          role: body.role,
          royalty_split_bps: body.royalty_split_bps,
        })
      ),
    {
      params: WorkspaceIdParamSchema,
      body: AddCollaboratorSchema,
      detail: { tags: ["workspaces"], summary: "Add collaborator" },
    }
  )
  .patch(
    "/:id/collaborators/:userId",
    async ({ params, body, identity }) =>
      success(
        await workspacesService.updateCollaborator(params.id, identity?.userId ?? "user-demo", params.userId, {
          role: body.role,
          royalty_split_bps: body.royalty_split_bps,
        })
      ),
    {
      params: CollaboratorIdParamSchema,
      body: UpdateCollaboratorSchema,
      detail: { tags: ["workspaces"], summary: "Update collaborator" },
    }
  )
  .delete(
    "/:id/collaborators/:userId",
    async ({ params, identity }) => {
      await workspacesService.removeCollaborator(params.id, identity?.userId ?? "user-demo", params.userId);
      return success({ deleted: true });
    },
    { params: CollaboratorIdParamSchema, detail: { tags: ["workspaces"], summary: "Remove collaborator" } }
  );
