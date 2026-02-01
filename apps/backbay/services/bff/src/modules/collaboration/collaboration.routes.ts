import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { success } from "../../core/types";
import { collaborationService } from "./collaboration.service";
import {
  CommentIdParamSchema,
  CreateCommentSchema,
  ListCommentsQuerySchema,
  PresenceUpdateSchema,
  ProjectIdParamSchema,
  ReplyCommentSchema,
  ResolveCommentSchema,
} from "./collaboration.dto";

export const collaborationRoutes = new Elysia({ name: "collaboration-routes" })
  .use(identityMiddleware)
  .get(
    "/projects/:id/comments",
    async ({ params, query, identity }) =>
      success(
        await collaborationService.listComments({
          project_id: params.id,
          user_id: identity.userId,
          document_id: query.document_id,
          resolved: query.resolved,
        })
      ),
    {
      params: ProjectIdParamSchema,
      query: ListCommentsQuerySchema,
      detail: { tags: ["collaboration"], summary: "List comments for project" },
    }
  )
  .post(
    "/projects/:id/comments",
    async ({ params, body, identity }) =>
      success(
        await collaborationService.createComment({
          project_id: params.id,
          user_id: identity.userId,
          body: body.body,
          document_id: body.document_id,
          anchor: body.anchor,
        })
      ),
    {
      params: ProjectIdParamSchema,
      body: CreateCommentSchema,
      detail: { tags: ["collaboration"], summary: "Create comment thread" },
    }
  )
  .post(
    "/comments/:id/replies",
    async ({ params, body, identity }) =>
      success(
        await collaborationService.addReply({
          comment_id: params.id,
          user_id: identity.userId,
          body: body.body,
        })
      ),
    {
      params: CommentIdParamSchema,
      body: ReplyCommentSchema,
      detail: { tags: ["collaboration"], summary: "Reply to comment thread" },
    }
  )
  .patch(
    "/comments/:id",
    async ({ params, body, identity }) =>
      success(
        await collaborationService.updateComment({
          comment_id: params.id,
          user_id: identity.userId,
          resolved: body.resolved,
        })
      ),
    {
      params: CommentIdParamSchema,
      body: ResolveCommentSchema,
      detail: { tags: ["collaboration"], summary: "Resolve or reopen comment thread" },
    }
  )
  .get(
    "/projects/:id/presence",
    async ({ params, identity }) =>
      success(
        await collaborationService.listPresence({
          project_id: params.id,
          user_id: identity.userId,
        })
      ),
    {
      params: ProjectIdParamSchema,
      detail: { tags: ["collaboration"], summary: "List project presence" },
    }
  )
  .post(
    "/projects/:id/presence",
    async ({ params, body, identity }) =>
      success(
        await collaborationService.updatePresence({
          project_id: params.id,
          user_id: identity.userId,
          status: body.status,
          display_name: body.display_name,
        })
      ),
    {
      params: ProjectIdParamSchema,
      body: PresenceUpdateSchema,
      detail: { tags: ["collaboration"], summary: "Update project presence" },
    }
  )
  .get(
    "/projects/:id/presence/stream",
    async ({ params, identity, request }) => {
      const encoder = new TextEncoder();
      const projectId = params.id;

      const snapshot = await collaborationService.listPresence({
        project_id: projectId,
        user_id: identity.userId,
      });

      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          controller.enqueue(
            encoder.encode(`event: connected\ndata: {"project_id":"${projectId}"}\n\n`)
          );
          controller.enqueue(
            encoder.encode(`event: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`)
          );

          const unsubscribe = await collaborationService.subscribeToPresence(
            projectId,
            identity.userId,
            (entry) => {
              controller.enqueue(
                encoder.encode(`event: update\ndata: ${JSON.stringify(entry)}\n\n`)
              );
            }
          );

          const ping = setInterval(() => {
            controller.enqueue(encoder.encode(`event: ping\ndata: {}\n\n`));
          }, 15_000);

          request.signal.addEventListener("abort", () => {
            clearInterval(ping);
            unsubscribe();
            controller.close();
          });
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        },
      });
    },
    {
      params: ProjectIdParamSchema,
      detail: { tags: ["collaboration"], summary: "Project presence stream (SSE)" },
    }
  );
