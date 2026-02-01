import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { success } from "../../core/types";
import { CreateConsecrateRunSchema, PlaybookQuerySchema } from "./consecrate.dto";
import { consecrateService } from "./consecrate.service";

export const consecrateRoutes = new Elysia({ name: "consecrate-routes", prefix: "/consecrate" })
  .use(identityMiddleware)
  .post(
    "/run",
    async ({ body, identity }) =>
      success(
        await consecrateService.createRun({
          ...body,
          user_id: identity.userId,
          is_guest: identity.isGuest,
        })
      ),
    { body: CreateConsecrateRunSchema, detail: { tags: ["canon"], summary: "Start consecrate workflow run" } }
  )
  .get(
    "/playbook",
    async ({ query, set }) => {
      const playbook = consecrateService.buildPlaybook(query);
      set.headers["Content-Type"] = "text/markdown; charset=utf-8";
      set.headers["Content-Disposition"] = `attachment; filename="${playbook.filename}"`;
      set.headers["Content-Length"] = Buffer.byteLength(playbook.content).toString();
      return playbook.content;
    },
    { query: PlaybookQuerySchema, detail: { tags: ["canon"], summary: "Download consecrate playbook" } }
  );
