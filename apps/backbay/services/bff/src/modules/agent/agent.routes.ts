/**
 * Agent API routes with REST CRUD and SSE streaming for chat.
 */

import { Elysia, t } from "elysia";
import { success } from "../../core/types";
import {
  SessionIdParamSchema,
  CreateSessionSchema,
  SendMessageSchema,
  ListMessagesQuerySchema,
} from "./agent.dto";
import * as store from "./agent.store";

export const agentRoutes = new Elysia({ name: "agent-routes", prefix: "/agent" })
  // ---------------------------------------------------------------------------
  // Sessions
  // ---------------------------------------------------------------------------

  // List all sessions
  .get(
    "/sessions",
    async () => {
      const sessions = store.listSessions();
      return success(sessions);
    },
    {
      detail: { tags: ["agent"], summary: "List all agent sessions" },
    }
  )

  // Get single session
  .get(
    "/sessions/:sessionId",
    async ({ params, set }) => {
      const session = store.getSession(params.sessionId);
      if (!session) {
        set.status = 404;
        return { ok: false, error: "Session not found" };
      }
      return success(session);
    },
    {
      params: SessionIdParamSchema,
      detail: { tags: ["agent"], summary: "Get session by ID" },
    }
  )

  // Create session
  .post(
    "/sessions",
    async ({ body }) => {
      const session = store.createSession(body);
      return success(session);
    },
    {
      body: CreateSessionSchema,
      detail: { tags: ["agent"], summary: "Create a new agent session" },
    }
  )

  // Delete session
  .delete(
    "/sessions/:sessionId",
    async ({ params, set }) => {
      const deleted = store.deleteSession(params.sessionId);
      if (!deleted) {
        set.status = 404;
        return { ok: false, error: "Session not found" };
      }
      return success({ deleted: true });
    },
    {
      params: SessionIdParamSchema,
      detail: { tags: ["agent"], summary: "Delete a session" },
    }
  )

  // ---------------------------------------------------------------------------
  // Messages
  // ---------------------------------------------------------------------------

  // Get messages for session
  .get(
    "/sessions/:sessionId/messages",
    async ({ params, query, set }) => {
      const session = store.getSession(params.sessionId);
      if (!session) {
        set.status = 404;
        return { ok: false, error: "Session not found" };
      }

      const messages = store.getMessages(params.sessionId, {
        limit: query.limit,
        before: query.before,
      });

      return success(messages);
    },
    {
      params: SessionIdParamSchema,
      query: ListMessagesQuerySchema,
      detail: { tags: ["agent"], summary: "Get messages for a session" },
    }
  )

  // Send message (triggers agent response)
  .post(
    "/sessions/:sessionId/messages",
    async ({ params, body, set }) => {
      const message = await store.sendMessage(params.sessionId, body);
      if (!message) {
        set.status = 404;
        return { ok: false, error: "Session not found" };
      }
      return success(message);
    },
    {
      params: SessionIdParamSchema,
      body: SendMessageSchema,
      detail: { tags: ["agent"], summary: "Send a message (triggers agent response)" },
    }
  )

  // ---------------------------------------------------------------------------
  // SSE Streams
  // ---------------------------------------------------------------------------

  // Global agent events stream
  .get(
    "/stream",
    async ({ request }) => {
      const encoder = new TextEncoder();

      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          // Send initial connection event with current sessions
          const sessions = store.listSessions();
          controller.enqueue(
            encoder.encode(`event: connected\ndata: ${JSON.stringify({ sessions })}\n\n`)
          );

          // Subscribe to all agent events
          const unsubscribe = store.subscribe((event) => {
            controller.enqueue(
              encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
            );
          });

          // Handle disconnect
          request.signal.addEventListener("abort", () => {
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
          "Access-Control-Allow-Origin": "*",
        },
      });
    },
    {
      detail: { tags: ["agent"], summary: "Global agent events stream (SSE)" },
    }
  )

  // Session-specific events stream (for chat UI)
  .get(
    "/sessions/:sessionId/stream",
    async ({ params, request, set }) => {
      const session = store.getSession(params.sessionId);
      if (!session) {
        set.status = 404;
        return { ok: false, error: "Session not found" };
      }

      const encoder = new TextEncoder();

      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          // Send initial connection event with session state and messages
          const messages = store.getMessages(params.sessionId, { limit: 50 });
          controller.enqueue(
            encoder.encode(
              `event: connected\ndata: ${JSON.stringify({ session, messages })}\n\n`
            )
          );

          // Subscribe to session-specific events
          const unsubscribe = store.subscribeToSession(params.sessionId, (event) => {
            controller.enqueue(
              encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
            );
          });

          // Handle disconnect
          request.signal.addEventListener("abort", () => {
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
          "Access-Control-Allow-Origin": "*",
        },
      });
    },
    {
      params: SessionIdParamSchema,
      detail: { tags: ["agent"], summary: "Session events stream (SSE)" },
    }
  )

  // ---------------------------------------------------------------------------
  // Demo
  // ---------------------------------------------------------------------------

  // Create demo session with welcome message
  .post(
    "/demo",
    async () => {
      const session = store.createDemoSession();
      return success(session);
    },
    {
      detail: { tags: ["agent"], summary: "Create a demo session with welcome message" },
    }
  );
