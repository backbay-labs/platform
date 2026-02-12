/**
 * Terminal API routes with REST endpoints and SSE streaming.
 */

import { Elysia } from "elysia";
import { success } from "../../core/types";
import {
  SessionIdParamSchema,
  CreateSessionSchema,
  WriteInputSchema,
  ResizeSchema,
} from "./terminal.dto";
import * as store from "./terminal.store";

export const terminalRoutes = new Elysia({
  name: "terminal-routes",
  prefix: "/terminal",
})
  // List available workcells
  .get(
    "/workcells",
    async () => {
      const workcells = store.listWorkcells();
      return success(workcells);
    },
    {
      detail: { tags: ["terminal"], summary: "List available Cyntra workcells" },
    }
  )

  // List active sessions
  .get(
    "/sessions",
    async () => {
      const sessions = store.listSessions();
      return success(sessions);
    },
    {
      detail: { tags: ["terminal"], summary: "List active PTY sessions" },
    }
  )

  // Get single session
  .get(
    "/sessions/:id",
    async ({ params, set }) => {
      const session = store.getSession(params.id);
      if (!session) {
        set.status = 404;
        return { ok: false, error: "Session not found" };
      }
      return success(session);
    },
    {
      params: SessionIdParamSchema,
      detail: { tags: ["terminal"], summary: "Get session by ID" },
    }
  )

  // Create new session
  .post(
    "/sessions",
    async ({ body, set }) => {
      try {
        const session = store.createSession(body);
        return success(session);
      } catch (e) {
        console.error("Failed to create session:", e);
        set.status = 500;
        return { ok: false, error: e instanceof Error ? e.message : "Unknown error" };
      }
    },
    {
      body: CreateSessionSchema,
      detail: { tags: ["terminal"], summary: "Create a new PTY session" },
    }
  )

  // Write input to session
  .post(
    "/sessions/:id/write",
    async ({ params, body, set }) => {
      const success_write = store.writeToSession(params.id, body.data);
      if (!success_write) {
        set.status = 404;
        return { ok: false, error: "Session not found or closed" };
      }
      return success({ written: true });
    },
    {
      params: SessionIdParamSchema,
      body: WriteInputSchema,
      detail: { tags: ["terminal"], summary: "Write input to PTY session" },
    }
  )

  // Resize session
  .post(
    "/sessions/:id/resize",
    async ({ params, body, set }) => {
      const success_resize = store.resizeSession(params.id, body);
      if (!success_resize) {
        set.status = 404;
        return { ok: false, error: "Session not found or closed" };
      }
      return success({ resized: true });
    },
    {
      params: SessionIdParamSchema,
      body: ResizeSchema,
      detail: { tags: ["terminal"], summary: "Resize PTY session" },
    }
  )

  // Kill session
  .delete(
    "/sessions/:id",
    async ({ params, set }) => {
      const deleted = store.killSession(params.id);
      if (!deleted) {
        set.status = 404;
        return { ok: false, error: "Session not found" };
      }
      return success({ killed: true });
    },
    {
      params: SessionIdParamSchema,
      detail: { tags: ["terminal"], summary: "Kill PTY session" },
    }
  )

  // Get session history
  .get(
    "/sessions/:id/history",
    async ({ params, set }) => {
      const session = store.getSession(params.id);
      if (!session) {
        set.status = 404;
        return { ok: false, error: "Session not found" };
      }
      const history = store.getSessionHistory(params.id);
      return success({ history: history.join("") });
    },
    {
      params: SessionIdParamSchema,
      detail: { tags: ["terminal"], summary: "Get session output history" },
    }
  )

  // SSE stream for a workcell — proxies to its active session's stream
  .get(
    "/workcells/:id/stream",
    async ({ params, request, set }) => {
      const workcell = store.getWorkcell(params.id);
      if (!workcell) {
        set.status = 404;
        return { ok: false, error: "Workcell not found" };
      }

      const encoder = new TextEncoder();
      const activeSession = store.getActiveSessionForWorkcell(params.id);

      // If no active session, emit a single "no_session" event and close
      if (!activeSession) {
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(
              encoder.encode(
                `event: no_session\ndata: ${JSON.stringify({
                  workcellId: params.id,
                  message: "No active session for this workcell",
                })}\n\n`
              )
            );
            controller.close();
          },
        });

        const origin = request.headers.get("origin") || "http://localhost:3000";
        return new Response(stream, {
          headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            Connection: "keep-alive",
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Credentials": "true",
          },
        });
      }

      // Proxy to the active session's stream
      const sessionId = activeSession.id;

      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          // Send initial connection event with workcell + session info
          controller.enqueue(
            encoder.encode(
              `event: connected\ndata: ${JSON.stringify({
                workcellId: params.id,
                session: activeSession,
              })}\n\n`
            )
          );

          // Send buffered history
          const history = store.getSessionHistory(sessionId);
          if (history.length > 0) {
            controller.enqueue(
              encoder.encode(
                `event: output\ndata: ${JSON.stringify({
                  type: "output",
                  sessionId,
                  data: history.join(""),
                })}\n\n`
              )
            );
          }

          // Subscribe to session events
          const unsubscribe = store.subscribeToSession(sessionId, (event) => {
            controller.enqueue(
              encoder.encode(
                `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`
              )
            );
          });

          // Handle disconnect
          request.signal.addEventListener("abort", () => {
            unsubscribe();
            controller.close();
          });
        },
      });

      const origin = request.headers.get("origin") || "http://localhost:3000";

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Credentials": "true",
        },
      });
    },
    {
      params: SessionIdParamSchema,
      detail: { tags: ["terminal"], summary: "Workcell output stream (SSE) — proxies to active session" },
    }
  )

  // SSE stream for session output
  .get(
    "/sessions/:id/stream",
    async ({ params, request, set }) => {
      const session = store.getSession(params.id);
      if (!session) {
        set.status = 404;
        return { ok: false, error: "Session not found" };
      }

      const encoder = new TextEncoder();

      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          // Send initial connection event with session info
          controller.enqueue(
            encoder.encode(
              `event: connected\ndata: ${JSON.stringify({ session })}\n\n`
            )
          );

          // Send buffered history
          const history = store.getSessionHistory(params.id);
          if (history.length > 0) {
            controller.enqueue(
              encoder.encode(
                `event: output\ndata: ${JSON.stringify({
                  type: "output",
                  sessionId: params.id,
                  data: history.join(""),
                })}\n\n`
              )
            );
          }

          // Subscribe to session events
          const unsubscribe = store.subscribeToSession(params.id, (event) => {
            controller.enqueue(
              encoder.encode(
                `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`
              )
            );
          });

          // Handle disconnect
          request.signal.addEventListener("abort", () => {
            unsubscribe();
            controller.close();
          });
        },
      });

      // Get origin from request for CORS
      const origin = request.headers.get("origin") || "http://localhost:3000";

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Credentials": "true",
        },
      });
    },
    {
      params: SessionIdParamSchema,
      detail: { tags: ["terminal"], summary: "Session output stream (SSE)" },
    }
  );
