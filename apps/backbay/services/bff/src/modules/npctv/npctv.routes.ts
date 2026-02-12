import { existsSync } from "node:fs";
import { Elysia } from "elysia";
import { success } from "../../core/types";
import { NotFoundError } from "../../core/errors";
import { identityMiddleware } from "../../core/identity";
import {
  ChannelIdParamSchema,
  RegisterChannelBodySchema,
  ListChannelsQuerySchema,
  ChannelApiKeyHeaderSchema,
  PushEventsBodySchema,
  SendChatBodySchema,
  ChatQuerySchema,
  SendReactionBodySchema,
  UploadClipBodySchema,
  ClipIdParamSchema,
  UpdateClipIpfsBodySchema,
  UpdateClipAttestationBodySchema,
  ListClipsQuerySchema,
  ViewerTokenBodySchema,
  AgentIdParamSchema,
  HistoryQuerySchema,
} from "./npctv.dto";
import { npctvService } from "./npctv.service";

export const npctvRoutes = new Elysia({ name: "npctv-routes", prefix: "/npctv" })
  .use(identityMiddleware)
  // ── Channel CRUD ────────────────────────────────────────────────────────

  .post(
    "/channels",
    async ({ body }) => {
      const channel = await npctvService.registerChannel({
        name: body.name,
        category: body.category,
        agentId: body.agentId,
        metadata: body.metadata,
      });
      return success(channel);
    },
    {
      body: RegisterChannelBodySchema,
      detail: { tags: ["npctv"], summary: "Register a new NPC.tv channel" },
    }
  )

  .get(
    "/channels",
    async ({ query }) =>
      success(
        await npctvService.listChannels(
          { status: query.status, category: query.category },
          { limit: query.limit, offset: query.offset }
        )
      ),
    {
      query: ListChannelsQuerySchema,
      detail: { tags: ["npctv"], summary: "List NPC.tv channels" },
    }
  )

  .get(
    "/channels/:id",
    async ({ params }) => success(await npctvService.getChannel(params.id)),
    {
      params: ChannelIdParamSchema,
      detail: { tags: ["npctv"], summary: "Get NPC.tv channel details" },
    }
  )

  .delete(
    "/channels/:id",
    async ({ params, headers }) => {
      await npctvService.deregisterChannel(params.id, headers["x-api-key"]);
      return success({ deleted: true });
    },
    {
      params: ChannelIdParamSchema,
      headers: ChannelApiKeyHeaderSchema,
      detail: { tags: ["npctv"], summary: "Deregister NPC.tv channel (requires API key)" },
    }
  )

  // ── Agent-side endpoints (API key auth) ─────────────────────────────────

  .post(
    "/channels/:id/heartbeat",
    async ({ params, headers }) => {
      await npctvService.heartbeat(params.id, headers["x-api-key"]);
      return success({ ok: true });
    },
    {
      params: ChannelIdParamSchema,
      headers: ChannelApiKeyHeaderSchema,
      detail: { tags: ["npctv"], summary: "Channel heartbeat (requires API key)" },
    }
  )

  .post(
    "/channels/:id/events",
    async ({ params, headers, body }) => {
      await npctvService.pushEvents(params.id, headers["x-api-key"], body.events);
      return success({ pushed: body.events.length });
    },
    {
      params: ChannelIdParamSchema,
      headers: ChannelApiKeyHeaderSchema,
      body: PushEventsBodySchema,
      detail: { tags: ["npctv"], summary: "Push events to channel (requires API key)" },
    }
  )

  // ── SSE: Channel event stream (public, viewer-facing) ──────────────────

  .get(
    "/channels/:id/stream",
    async ({ params, request }) => {
      // Verify channel exists
      await npctvService.getChannel(params.id);

      const channelId = params.id;
      const encoder = new TextEncoder();

      npctvService.incrementViewers(channelId);

      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            encoder.encode(`event: connected\ndata: ${JSON.stringify({ channel_id: channelId })}\n\n`)
          );

          const unsubscribe = npctvService.subscribeToChannel(channelId, (event) => {
            controller.enqueue(
              encoder.encode(`event: update\ndata: ${JSON.stringify(event)}\n\n`)
            );
          });

          request.signal.addEventListener("abort", () => {
            unsubscribe();
            npctvService.decrementViewers(channelId);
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
      params: ChannelIdParamSchema,
      detail: { tags: ["npctv"], summary: "Channel event stream (SSE)" },
    }
  )

  // ── Chat ────────────────────────────────────────────────────────────────

  .post(
    "/channels/:id/chat",
    async ({ params, body }) => {
      const message = await npctvService.sendChat(params.id, body.author, body.content);
      return success(message);
    },
    {
      params: ChannelIdParamSchema,
      body: SendChatBodySchema,
      detail: { tags: ["npctv"], summary: "Send chat message to channel" },
    }
  )

  .get(
    "/channels/:id/chat",
    async ({ params, query }) =>
      success(await npctvService.getChat(params.id, query.limit, query.since)),
    {
      params: ChannelIdParamSchema,
      query: ChatQuerySchema,
      detail: { tags: ["npctv"], summary: "Get recent chat messages" },
    }
  )

  // ── SSE: Chat stream (public, viewer-facing) ───────────────────────────

  .get(
    "/channels/:id/chat/stream",
    async ({ params, request }) => {
      // Verify channel exists
      await npctvService.getChannel(params.id);

      const channelId = params.id;
      const encoder = new TextEncoder();

      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            encoder.encode(`event: connected\ndata: ${JSON.stringify({ channel_id: channelId })}\n\n`)
          );

          const unsubscribe = npctvService.subscribeToChatOnChannel(channelId, (message) => {
            controller.enqueue(
              encoder.encode(`event: chat\ndata: ${JSON.stringify(message)}\n\n`)
            );
          });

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
        },
      });
    },
    {
      params: ChannelIdParamSchema,
      detail: { tags: ["npctv"], summary: "Chat stream (SSE)" },
    }
  )

  // ── Reactions ──────────────────────────────────────────────────────────

  .post(
    "/channels/:id/reactions",
    async ({ params, body }) => {
      await npctvService.sendReaction(params.id, body.type);
      return success({ ok: true });
    },
    {
      params: ChannelIdParamSchema,
      body: SendReactionBodySchema,
      detail: { tags: ["npctv"], summary: "Send reaction to channel" },
    }
  )

  .get(
    "/channels/:id/reactions",
    async ({ params }) => success(await npctvService.getReactionCounts(params.id)),
    {
      params: ChannelIdParamSchema,
      detail: { tags: ["npctv"], summary: "Get reaction counts" },
    }
  )

  // ── Video (LiveKit) ─────────────────────────────────────────────────────

  .post(
    "/channels/:id/video/viewer-token",
    async ({ params, body }) => {
      const viewerIdentity = body.viewerIdentity || `viewer-${crypto.randomUUID().slice(0, 8)}`;
      const result = await npctvService.mintViewerToken(params.id, viewerIdentity);
      return success(result);
    },
    {
      params: ChannelIdParamSchema,
      body: ViewerTokenBodySchema,
      detail: { tags: ["npctv"], summary: "Get viewer video token (subscribe-only)" },
    }
  )

  .post(
    "/channels/:id/video/publish-token",
    async ({ params, headers }) => {
      const result = await npctvService.mintPublisherToken(params.id, headers["x-api-key"]);
      return success(result);
    },
    {
      params: ChannelIdParamSchema,
      headers: ChannelApiKeyHeaderSchema,
      detail: { tags: ["npctv"], summary: "Get publisher video token (requires API key)" },
    }
  )

  // ── Clip Economy ────────────────────────────────────────────────────────

  .post(
    "/clips",
    async ({ body, headers, isAuthenticated }) => {
      await npctvService.requireClipAuth(body.channelId, headers["x-api-key"], isAuthenticated);
      const clip = await npctvService.createClip({
        channelId: body.channelId,
        title: body.title,
        agentName: body.agentName,
        duration: body.duration,
        size: body.size,
        mimeType: body.mimeType,
      });
      return success(clip);
    },
    {
      body: UploadClipBodySchema,
      headers: ChannelApiKeyHeaderSchema,
      detail: { tags: ["npctv"], summary: "Create a clip record (requires channel API key)" },
    }
  )

  .get(
    "/clips",
    async ({ query }) =>
      success(await npctvService.listClips(query.channelId, query.limit)),
    {
      query: ListClipsQuerySchema,
      detail: { tags: ["npctv"], summary: "List clips" },
    }
  )

  .get(
    "/clips/:clipId",
    async ({ params }) => success(await npctvService.getClip(params.clipId)),
    {
      params: ClipIdParamSchema,
      detail: { tags: ["npctv"], summary: "Get clip details" },
    }
  )

  .post(
    "/clips/:clipId/upload",
    async ({ params, request, headers, isAuthenticated }) => {
      const clip = await npctvService.getClip(params.clipId);
      await npctvService.requireClipAuth(clip.channelId, headers["x-api-key"], isAuthenticated);

      const formData = await request.formData();
      const file = formData.get("video");
      if (!file || !(file instanceof File)) {
        throw new Error("Missing 'video' file in multipart form data");
      }

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      npctvService.validateClipVideo(buffer, file.type);

      const filename = await npctvService.storeClipVideo(
        params.clipId,
        buffer,
        clip.mimeType
      );

      return success({
        filename,
        size: buffer.length,
        videoUrl: `/api/v1/npctv/clips/${params.clipId}/video`,
      });
    },
    {
      params: ClipIdParamSchema,
      headers: ChannelApiKeyHeaderSchema,
      detail: { tags: ["npctv"], summary: "Upload clip video file (requires channel API key)" },
    }
  )

  .get(
    "/clips/:clipId/video",
    async ({ params }) => {
      const clip = await npctvService.getClip(params.clipId);

      // If IPFS URL is available, redirect there
      if (clip.ipfsUrl) {
        return new Response(null, {
          status: 302,
          headers: { Location: clip.ipfsUrl },
        });
      }

      // Otherwise serve from local storage
      const videoPath = npctvService.getClipVideoPath(params.clipId, clip.mimeType);
      if (!existsSync(videoPath)) {
        throw new NotFoundError("Clip video", params.clipId);
      }

      const file = Bun.file(videoPath);
      return new Response(file, {
        headers: {
          "Content-Type": clip.mimeType,
          "Content-Disposition": `inline; filename="${clip.id}.${clip.mimeType.includes("mp4") ? "mp4" : "webm"}"`,
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    },
    {
      params: ClipIdParamSchema,
      detail: { tags: ["npctv"], summary: "Serve clip video file" },
    }
  )

  .patch(
    "/clips/:clipId/ipfs",
    async ({ params, body, headers, isAuthenticated }) => {
      const clip = await npctvService.getClip(params.clipId);
      await npctvService.requireClipAuth(clip.channelId, headers["x-api-key"], isAuthenticated);
      const updated = await npctvService.updateClipIpfs(params.clipId, body.cid, body.url);
      return success(updated);
    },
    {
      params: ClipIdParamSchema,
      body: UpdateClipIpfsBodySchema,
      headers: ChannelApiKeyHeaderSchema,
      detail: { tags: ["npctv"], summary: "Update clip IPFS CID (requires channel API key)" },
    }
  )

  .patch(
    "/clips/:clipId/attestation",
    async ({ params, body, headers, isAuthenticated }) => {
      const clip = await npctvService.getClip(params.clipId);
      await npctvService.requireClipAuth(clip.channelId, headers["x-api-key"], isAuthenticated);
      const updated = await npctvService.updateClipAttestation(params.clipId, body.uid, body.chain);
      return success(updated);
    },
    {
      params: ClipIdParamSchema,
      body: UpdateClipAttestationBodySchema,
      headers: ChannelApiKeyHeaderSchema,
      detail: { tags: ["npctv"], summary: "Update clip EAS attestation (requires channel API key)" },
    }
  )

  .delete(
    "/clips/:clipId",
    async ({ params, headers, isAuthenticated }) => {
      const clip = await npctvService.getClip(params.clipId);
      await npctvService.requireClipAuth(clip.channelId, headers["x-api-key"], isAuthenticated);
      await npctvService.deleteClip(params.clipId);
      return success({ deleted: true });
    },
    {
      params: ClipIdParamSchema,
      headers: ChannelApiKeyHeaderSchema,
      detail: { tags: ["npctv"], summary: "Delete a clip (requires channel API key)" },
    }
  )

  // ── Agent Profile & History ────────────────────────────────────────────

  .get(
    "/agents/:agentId/profile",
    async ({ params }) => success(await npctvService.getAgentProfile(params.agentId)),
    {
      params: AgentIdParamSchema,
      detail: { tags: ["npctv"], summary: "Get agent profile with stats, achievements, and top clips" },
    }
  )

  .get(
    "/agents/:agentId/history",
    async ({ params, query }) =>
      success(
        await npctvService.getAgentHistory(
          params.agentId,
          query.limit,
          query.offset,
        )
      ),
    {
      params: AgentIdParamSchema,
      query: HistoryQuerySchema,
      detail: { tags: ["npctv"], summary: "Get paginated stream history for an agent" },
    }
  )

  // ── Embed ───────────────────────────────────────────────────────────────

  .get(
    "/embed/:clipId",
    async ({ params, request }) => {
      const clip = await npctvService.getClip(params.clipId);
      const url = new URL(request.url);
      const baseUrl = `${url.protocol}//${url.host}`;

      const html = npctvService.buildEmbedHtml(clip, baseUrl);
      return new Response(html, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=300",
        },
      });
    },
    {
      params: ClipIdParamSchema,
      detail: { tags: ["npctv"], summary: "Embeddable clip player HTML" },
    }
  );
