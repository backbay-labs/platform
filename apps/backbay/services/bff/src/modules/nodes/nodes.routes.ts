import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { requireIngest } from "../../core/ingest";
import { NotFoundError } from "../../core/errors";
import { success } from "../../core/types";
import { NodeIdParamSchema, UpsertNodeSchema } from "./nodes.dto";
import { nodesService } from "./nodes.service";

export const nodesRoutes = new Elysia({ name: "nodes-routes", prefix: "/nodes" })
  .use(identityMiddleware)
  .get(
    "/",
    async () => success(await nodesService.list()),
    { detail: { tags: ["nodes"], summary: "List nodes" } }
  )
  .get(
    "/:id",
    async ({ params }) => {
      const node = await nodesService.get(params.id);
      if (!node) throw new NotFoundError("Node", params.id);
      return success(node);
    },
    { params: NodeIdParamSchema, detail: { tags: ["nodes"], summary: "Get node" } }
  )
  .use(requireIngest)
  .post(
    "/",
    async ({ body }) => {
      const node = await nodesService.upsert({ ...body, offers: body.offers ?? [] });
      return success(node);
    },
    { body: UpsertNodeSchema, detail: { tags: ["nodes"], summary: "Upsert node (ingest)" } }
  );
