import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { success } from "../../core/types";
import {
  ArtifactIdParamSchema,
  CreateArtifactSchema,
  ListArtifactsQuerySchema,
  ProjectIdParamSchema,
  UpdateArtifactSchema,
} from "./artifacts.dto";
import { artifactsService } from "./artifacts.service";

export const artifactsRoutes = new Elysia({ name: "artifacts-routes", prefix: "/artifacts" })
  .use(identityMiddleware)
  // Direct artifact access by ID
  .get(
    "/:id",
    async ({ params, identity }) =>
      success(await artifactsService.getArtifact(params.id, identity?.userId ?? "user-demo")),
    { params: ArtifactIdParamSchema, detail: { tags: ["artifacts"], summary: "Get artifact by ID" } }
  )
  .get(
    "/:id/provenance",
    async ({ params, identity }) =>
      success(await artifactsService.getProvenance(params.id, identity?.userId ?? "user-demo")),
    { params: ArtifactIdParamSchema, detail: { tags: ["artifacts"], summary: "Get artifact provenance" } }
  )
  .get(
    "/:id/versions",
    async ({ params, identity }) =>
      success(await artifactsService.getVersionHistory(params.id, identity?.userId ?? "user-demo")),
    { params: ArtifactIdParamSchema, detail: { tags: ["artifacts"], summary: "Get artifact version history" } }
  )
  .patch(
    "/:id",
    async ({ params, body, identity }) =>
      success(
        await artifactsService.updateArtifact(params.id, identity?.userId ?? "user-demo", {
          name: body.name,
          mintable: body.mintable,
          metadata: body.metadata,
        })
      ),
    {
      params: ArtifactIdParamSchema,
      body: UpdateArtifactSchema,
      detail: { tags: ["artifacts"], summary: "Update artifact" },
    }
  )
  .delete(
    "/:id",
    async ({ params, identity }) => {
      await artifactsService.deleteArtifact(params.id, identity?.userId ?? "user-demo");
      return success({ deleted: true });
    },
    { params: ArtifactIdParamSchema, detail: { tags: ["artifacts"], summary: "Delete artifact" } }
  );

// Project-scoped artifact routes (nested under projects)
export const projectArtifactsRoutes = new Elysia({ name: "project-artifacts-routes" })
  .use(identityMiddleware)
  .get(
    "/projects/:id/artifacts",
    async ({ params, query, identity }) =>
      success(
        await artifactsService.listArtifacts({
          project_id: params.id,
          user_id: identity?.userId ?? "user-demo",
          type: query.type,
          mintable: query.mintable === true ? true : query.mintable === false ? false : undefined,
          limit: query.limit,
          offset: query.offset,
        })
      ),
    {
      params: ProjectIdParamSchema,
      query: ListArtifactsQuerySchema,
      detail: { tags: ["artifacts"], summary: "List artifacts in project" },
    }
  )
  .post(
    "/projects/:id/artifacts",
    async ({ params, body, identity }) =>
      success(
        await artifactsService.createArtifact({
          project_id: params.id,
          user_id: identity?.userId ?? "user-demo",
          name: body.name,
          type: body.type,
          mime_type: body.mime_type,
          storage_uri: body.storage_uri,
          size_bytes: body.size_bytes,
          sha256: body.sha256,
          creator_type: body.creator_type,
          creator_id: body.creator_id,
          creator_name: body.creator_name,
          run_id: body.run_id,
          parent_id: body.parent_id,
          mintable: body.mintable,
          metadata: body.metadata,
        })
      ),
    {
      params: ProjectIdParamSchema,
      body: CreateArtifactSchema,
      detail: { tags: ["artifacts"], summary: "Create artifact in project" },
    }
  );
