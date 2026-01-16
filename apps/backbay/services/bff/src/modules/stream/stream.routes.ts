// apps/backbay/services/bff/src/modules/stream/stream.routes.ts

import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { success } from "../../core/types";
import { UnauthorizedError, NotFoundError } from "../../core/errors";
import { streamService } from "./stream.service";
import {
  LiveStreamsQuerySchema,
  GoLiveRequestSchema,
  ChatMessageRequestSchema,
} from "./stream.dto";

export const streamRoutes = new Elysia({ name: "stream-routes", prefix: "/stream" })
  .use(identityMiddleware)

  // List live streams
  .get(
    "/live",
    async ({ query }) => {
      const result = await streamService.listLive({
        category: query.category,
        limit: query.limit,
        cursor: query.cursor,
      });
      return success(result);
    },
    {
      query: LiveStreamsQuerySchema,
      detail: {
        tags: ["stream"],
        summary: "List live streams",
        description: "Get currently live streams, optionally filtered by category",
      },
    }
  )

  // Get specific stream
  .get(
    "/live/:did",
    async ({ params }) => {
      const stream = await streamService.getStream(decodeURIComponent(params.did));
      if (!stream) {
        throw new NotFoundError("stream", params.did);
      }
      return success(stream);
    },
    {
      detail: {
        tags: ["stream"],
        summary: "Get stream by DID",
        description: "Get details of a specific live stream",
      },
    }
  )

  // Get chat messages
  .get(
    "/live/:did/chat",
    async ({ params, query }) => {
      const messages = await streamService.getChatMessages(
        decodeURIComponent(params.did),
        { limit: Number(query.limit) || 50, before: query.before as string }
      );
      return success({ messages });
    },
    {
      detail: {
        tags: ["stream"],
        summary: "Get chat messages",
        description: "Get chat messages for a stream",
      },
    }
  )

  // Send chat message (requires auth)
  .post(
    "/live/:did/chat",
    async ({ params, body, identity }) => {
      if (identity.kind !== "user") {
        throw new UnauthorizedError("Authentication required to send chat messages");
      }
      const message = await streamService.sendChatMessage(
        decodeURIComponent(params.did),
        identity.userId,
        body.text,
        body.reply_to
      );
      return success(message);
    },
    {
      body: ChatMessageRequestSchema,
      detail: {
        tags: ["stream"],
        summary: "Send chat message",
        description: "Send a chat message to a stream (requires authentication)",
      },
    }
  )

  // Go live (requires auth)
  .post(
    "/go-live",
    async ({ body, identity }) => {
      if (identity.kind !== "user") {
        throw new UnauthorizedError("Authentication required to go live");
      }
      const result = await streamService.goLive(identity.userId, body);
      return success(result);
    },
    {
      body: GoLiveRequestSchema,
      detail: {
        tags: ["stream"],
        summary: "Go live",
        description: "Start streaming (requires authentication)",
      },
    }
  )

  // End stream (requires auth)
  .post(
    "/end-stream/:streamId",
    async ({ params, identity }) => {
      if (identity.kind !== "user") {
        throw new UnauthorizedError("Authentication required");
      }
      await streamService.endStream(identity.userId, params.streamId);
      return success({ ended: true });
    },
    {
      detail: {
        tags: ["stream"],
        summary: "End stream",
        description: "End current live stream (requires authentication)",
      },
    }
  );
