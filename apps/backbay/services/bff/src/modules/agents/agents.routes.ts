import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { success } from "../../core/types";
import { AgentIdParamSchema, ListAgentsQuerySchema } from "./agents.dto";
import { agentsService } from "./agents.service";

export const agentsRoutes = new Elysia({ name: "agents-routes", prefix: "/agents" })
  .use(identityMiddleware)
  .get(
    "/",
    async ({ query }) =>
      success(
        await agentsService.listAgents({
          domain: query.domain,
          task: query.task,
          provider: query.provider,
          verification_status: query.verification_status,
          limit: query.limit,
          offset: query.offset,
        })
      ),
    { query: ListAgentsQuerySchema, detail: { tags: ["agents"], summary: "List available agents" } }
  )
  .get(
    "/:id",
    async ({ params }) => success(await agentsService.getAgent(params.id)),
    { params: AgentIdParamSchema, detail: { tags: ["agents"], summary: "Get agent details" } }
  );
