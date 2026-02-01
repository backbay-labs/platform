/**
 * Avatar API routes with REST CRUD and SSE streaming for motion data.
 */

import { Elysia } from "elysia";
import { success } from "../../core/types";
import {
  SessionIdParamSchema,
  CreateSessionSchema,
  SubmitFrameSchema,
} from "./avatar.dto";
import * as store from "./avatar.store";

export const avatarRoutes = new Elysia({ name: "avatar-routes", prefix: "/avatar" })
  // ---------------------------------------------------------------------------
  // Sessions
  // ---------------------------------------------------------------------------

  // Create session
  .post(
    "/sessions",
    async ({ body }) => {
      const session = store.createSession(body);
      return success({
        sessionId: session.id,
        streamUrl: session.streamUrl,
      });
    },
    {
      body: CreateSessionSchema,
      detail: { tags: ["avatar"], summary: "Create a new avatar session" },
    }
  )

  // Submit frame for processing
  .post(
    "/sessions/:id/frames",
    async ({ params, body, set }) => {
      const queued = store.queueFrame(params.id, body);
      if (!queued) {
        set.status = 404;
        return { ok: false, error: "Session not found or not active" };
      }
      return success({ queued: true });
    },
    {
      params: SessionIdParamSchema,
      body: SubmitFrameSchema,
      detail: { tags: ["avatar"], summary: "Submit a frame for avatar processing" },
    }
  )

  // SSE stream for motion data
  .get(
    "/sessions/:id/stream",
    async ({ params, request, set }) => {
      const session = store.getSession(params.id);
      if (!session) {
        set.status = 404;
        return { ok: false, error: "Session not found" };
      }

      if (session.status !== "active") {
        set.status = 400;
        return { ok: false, error: "Session is not active" };
      }

      const encoder = new TextEncoder();

      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          // Send initial connection event
          controller.enqueue(
            encoder.encode(
              `event: connected\ndata: ${JSON.stringify({ sessionId: session.id })}\n\n`
            )
          );

          // Subscribe to session events
          const unsubscribe = store.subscribeToSession(params.id, (event) => {
            try {
              controller.enqueue(
                encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
              );
            } catch {
              // Controller might be closed
            }
          });

          // Handle disconnect
          request.signal.addEventListener("abort", () => {
            unsubscribe();
            try {
              controller.close();
            } catch {
              // Already closed
            }
          });
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
          "Access-Control-Allow-Origin": "*",
        },
      });
    },
    {
      params: SessionIdParamSchema,
      detail: { tags: ["avatar"], summary: "Stream avatar motion data (SSE)" },
    }
  )

  // End session
  .delete(
    "/sessions/:id",
    async ({ params, set }) => {
      const ended = store.endSession(params.id);
      if (!ended) {
        set.status = 404;
        return { ok: false, error: "Session not found" };
      }
      return success({ ended: true });
    },
    {
      params: SessionIdParamSchema,
      detail: { tags: ["avatar"], summary: "End an avatar session" },
    }
  );
