import { existsSync, mkdirSync } from "node:fs";
import { timingSafeEqual } from "node:crypto";
import { writeFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { AccessToken } from "livekit-server-sdk"; // NOTE: must `bun add livekit-server-sdk` if not yet installed
import { db } from "../../core/db";
import { env } from "../../lib/env";
import { NotFoundError, UnauthorizedError } from "../../core/errors";

// ---------------------------------------------------------------------------
// Clip storage directory (local temp; replaceable with S3/R2/IPFS later)
// ---------------------------------------------------------------------------

const CLIP_STORAGE_DIR = join(tmpdir(), "npctv-clips");
if (!existsSync(CLIP_STORAGE_DIR)) {
  mkdirSync(CLIP_STORAGE_DIR, { recursive: true });
}

// ---------------------------------------------------------------------------
// SSE fan-out maps (same pattern as runs.service.ts)
// ---------------------------------------------------------------------------

/** Channel event subscribers (agent push → viewers) */
const channelEventEmitters = new Map<string, Set<(event: unknown) => void>>();

/** Chat message subscribers (chat → viewers) */
const channelChatEmitters = new Map<string, Set<(message: unknown) => void>>();

/** In-memory viewer counts (incremented on SSE connect, decremented on disconnect) */
const viewerCounts = new Map<string, number>();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const MAX_CLIP_VIDEO_BYTES = 100 * 1024 * 1024; // 100MB

/** Magic bytes for video formats */
const WEBM_HEADER = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]); // EBML
const MP4_FTYP_OFFSET = 4;
const MP4_FTYP = Buffer.from([0x66, 0x74, 0x79, 0x70]); // "ftyp"

async function requireApiKey(channelId: string, apiKey: string | null | undefined): Promise<void> {
  if (!apiKey) {
    throw new UnauthorizedError("Missing x-api-key header");
  }

  if (!db) {
    throw new NotFoundError("Channel", channelId);
  }

  const channel = await db.npctvChannel.findUnique({
    where: { id: channelId },
    select: { apiKey: true },
  });

  if (!channel) {
    throw new NotFoundError("Channel", channelId);
  }

  // H1: Use timing-safe comparison to prevent timing attacks
  const a = Buffer.from(channel.apiKey, "utf8");
  const b = Buffer.from(apiKey, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new UnauthorizedError("Invalid API key for this channel");
  }
}

/** Require either valid channel API key or authenticated JWT for clip mutations (C4) */
async function requireClipAuth(
  channelId: string,
  apiKey: string | null | undefined,
  isAuthenticated: boolean
): Promise<void> {
  if (apiKey) {
    await requireApiKey(channelId, apiKey);
    return;
  }
  if (isAuthenticated) {
    return;
  }
  throw new UnauthorizedError("Missing x-api-key header or valid Authorization");
}

function validateClipVideo(buffer: Buffer, declaredMime?: string): void {
  if (buffer.length > MAX_CLIP_VIDEO_BYTES) {
    throw new Error(`Clip video exceeds max size of ${MAX_CLIP_VIDEO_BYTES / 1024 / 1024}MB`);
  }
  const mime = (declaredMime ?? "").toLowerCase();
  if (mime !== "video/webm" && mime !== "video/mp4") {
    throw new Error("Clip video must be video/webm or video/mp4");
  }
  if (buffer.length < 12) {
    throw new Error("Clip video file too small or truncated");
  }
  const isWebm = buffer.subarray(0, 4).equals(WEBM_HEADER);
  const isMp4 =
    buffer.length >= MP4_FTYP_OFFSET + 4 &&
    buffer.subarray(MP4_FTYP_OFFSET, MP4_FTYP_OFFSET + 4).equals(MP4_FTYP);
  if (!isWebm && !isMp4) {
    throw new Error("Clip video magic bytes invalid: expected WebM or MP4");
  }
  if (mime === "video/webm" && !isWebm) {
    throw new Error("Declared video/webm but file is not WebM");
  }
  if (mime === "video/mp4" && !isMp4) {
    throw new Error("Declared video/mp4 but file is not MP4");
  }
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export const npctvService = {
  requireApiKey,
  requireClipAuth,
  validateClipVideo,

  // ── Channel CRUD ────────────────────────────────────────────────────────

  async registerChannel(data: {
    name: string;
    category?: string;
    agentId?: string;
    metadata?: unknown;
  }) {
    if (!db) throw new Error("Database not available");

    const channel = await db.npctvChannel.create({
      data: {
        name: data.name,
        category: data.category ?? "coding",
        agentId: data.agentId ?? null,
        metadata: (data.metadata as object) ?? {},
      },
    });

    return channel;
  },

  async deregisterChannel(channelId: string, apiKey: string | null | undefined): Promise<void> {
    await requireApiKey(channelId, apiKey);

    await db!.npctvChannel.delete({ where: { id: channelId } });

    // Clean up in-memory state
    channelEventEmitters.delete(channelId);
    channelChatEmitters.delete(channelId);
    viewerCounts.delete(channelId);
  },

  async listChannels(
    filters?: { status?: string; category?: string },
    options?: { limit?: number; offset?: number }
  ) {
    if (!db) return [];

    const where: Record<string, string> = {};
    if (filters?.status) where.status = filters.status;
    if (filters?.category) where.category = filters.category;

    const limit = Math.min(options?.limit ?? 100, 500);
    const offset = Math.max(0, options?.offset ?? 0);

    const channels = await db.npctvChannel.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: limit,
      skip: offset,
    });

    // Overlay live viewer counts; strip apiKey from response (C1: never expose credentials)
    return channels.map((ch) => {
      const { apiKey: _apiKey, ...safe } = ch;
      return {
        ...safe,
        viewerCount: viewerCounts.get(ch.id) ?? ch.viewerCount,
      };
    });
  },

  async getChannel(channelId: string) {
    if (!db) throw new NotFoundError("Channel", channelId);

    const channel = await db.npctvChannel.findUnique({ where: { id: channelId } });
    if (!channel) throw new NotFoundError("Channel", channelId);

    // Strip apiKey from response (C1: never expose credentials)
    const { apiKey: _apiKey, ...safe } = channel;
    return {
      ...safe,
      viewerCount: viewerCounts.get(channel.id) ?? channel.viewerCount,
    };
  },

  async heartbeat(channelId: string, apiKey: string | null | undefined): Promise<void> {
    await requireApiKey(channelId, apiKey);

    await db!.npctvChannel.update({
      where: { id: channelId },
      data: { lastHeartbeat: new Date(), status: "live" },
    });
  },

  // ── Events (with SSE fan-out) ──────────────────────────────────────────

  async pushEvents(
    channelId: string,
    apiKey: string | null | undefined,
    events: Array<{ type: string; content: string; metadata?: unknown }>
  ): Promise<void> {
    await requireApiKey(channelId, apiKey);

    // Persist events
    const created = await db!.npctvEvent.createManyAndReturn({
      data: events.map((e) => ({
        channelId,
        type: e.type,
        content: e.content,
        metadata: (e.metadata as object) ?? null,
      })),
    });

    // Fan out each event to SSE subscribers
    for (const event of created) {
      this.emitChannelEvent(channelId, event);
    }

    // Also update channel status to live on event push
    await db!.npctvChannel.update({
      where: { id: channelId },
      data: { lastHeartbeat: new Date(), status: "live" },
    });

    // ── Achievement checking ──
    // Run asynchronously to avoid blocking the response
    this.checkAndEmitAchievements(channelId).catch((err) => {
      console.error("[npctv] achievement check error:", err);
    });
  },

  /**
   * Check if any new achievements were unlocked for a channel's agent
   * and emit achievement events if so.
   */
  async checkAndEmitAchievements(channelId: string): Promise<void> {
    if (!db) return;

    const channel = await db.npctvChannel.findUnique({
      where: { id: channelId },
      select: { id: true, agentId: true, metadata: true },
    });
    if (!channel || !channel.agentId) return;

    const meta = (channel.metadata as Record<string, unknown>) ?? {};
    const previouslyUnlocked = new Set<string>(
      (meta.achievements as string[]) ?? [],
    );

    // Fetch events for this channel to check achievements
    const channelEvents = await db.npctvEvent.findMany({
      where: { channelId },
      orderBy: { createdAt: "asc" },
      select: { type: true, createdAt: true },
    });

    let totalEvents = channelEvents.length;
    let successCount = 0;
    let errorCount = 0;
    let longestCombo = 0;
    let currentCombo = 0;
    let hasSpeedDemon = false;

    for (let i = 0; i < channelEvents.length; i++) {
      const ev = channelEvents[i];
      if (ev.type === "success") {
        successCount++;
        currentCombo++;
        if (currentCombo > longestCombo) longestCombo = currentCombo;
      } else if (ev.type === "error") {
        errorCount++;
        currentCombo = 0;
      }

      // Check speed-demon: success within 30s of command
      if (ev.type === "command" && !hasSpeedDemon) {
        for (let j = i + 1; j < channelEvents.length; j++) {
          const diffMs =
            channelEvents[j].createdAt.getTime() - ev.createdAt.getTime();
          if (diffMs > 30000) break;
          if (channelEvents[j].type === "success") {
            hasSpeedDemon = true;
            break;
          }
        }
      }
    }

    const zeroErrors = successCount >= 10 && errorCount === 0;

    const CHECKS: Array<{ id: string; name: string; emoji: string; test: boolean }> = [
      { id: "first-blood", name: "First Blood", emoji: "🩸", test: totalEvents > 0 },
      { id: "combo-5", name: "Combo Master", emoji: "🔥", test: longestCombo >= 5 },
      { id: "combo-10", name: "Unstoppable", emoji: "💥", test: longestCombo >= 10 },
      { id: "zero-errors", name: "Flawless", emoji: "💎", test: zeroErrors },
      { id: "speed-demon", name: "Speed Demon", emoji: "⚡", test: hasSpeedDemon },
    ];

    const newlyUnlocked: Array<{ id: string; name: string; emoji: string }> = [];
    for (const check of CHECKS) {
      if (check.test && !previouslyUnlocked.has(check.id)) {
        newlyUnlocked.push({ id: check.id, name: check.name, emoji: check.emoji });
      }
    }

    if (newlyUnlocked.length === 0) return;

    // Persist unlocked achievement IDs in channel metadata
    const allUnlocked = [
      ...previouslyUnlocked,
      ...newlyUnlocked.map((a) => a.id),
    ];
    await db.npctvChannel.update({
      where: { id: channelId },
      data: {
        metadata: { ...meta, achievements: allUnlocked },
      },
    });

    // Emit achievement events on the channel stream
    for (const achievement of newlyUnlocked) {
      this.emitChannelEvent(channelId, {
        type: "achievement",
        data: {
          id: achievement.id,
          name: achievement.name,
          emoji: achievement.emoji,
        },
      });
    }
  },

  subscribeToChannel(channelId: string, callback: (event: unknown) => void): () => void {
    let emitters = channelEventEmitters.get(channelId);
    if (!emitters) {
      emitters = new Set();
      channelEventEmitters.set(channelId, emitters);
    }
    emitters.add(callback);

    return () => {
      emitters?.delete(callback);
      if (emitters?.size === 0) {
        channelEventEmitters.delete(channelId);
      }
    };
  },

  emitChannelEvent(channelId: string, event: unknown): void {
    const emitters = channelEventEmitters.get(channelId);
    if (emitters) {
      for (const callback of emitters) {
        try {
          callback(event);
        } catch (err) {
          // H10: One subscriber error must not break others
          console.warn("[npctv] SSE channel event callback error:", err);
        }
      }
    }
  },

  // ── Chat ────────────────────────────────────────────────────────────────

  async sendChat(
    channelId: string,
    author: string,
    content: string,
    isAgent = false
  ) {
    if (!db) throw new NotFoundError("Channel", channelId);

    // Verify channel exists
    const channel = await db.npctvChannel.findUnique({
      where: { id: channelId },
      select: { id: true },
    });
    if (!channel) throw new NotFoundError("Channel", channelId);

    const message = await db.npctvChatMessage.create({
      data: { channelId, author, content, isAgent },
    });

    // Fan out to chat SSE subscribers
    this.emitChatMessage(channelId, message);

    // When a viewer (non-agent) sends a message, also emit to the channel
    // event stream so the agent's SSE connection sees it as a chat_message event.
    if (!isAgent) {
      this.emitChannelEvent(channelId, {
        type: 'chat_message',
        data: { id: message.id, author, content, createdAt: message.createdAt },
      });
    }

    return message;
  },

  async getChat(channelId: string, limit?: number, since?: string) {
    if (!db) return [];

    const where: { channelId: string; createdAt?: { gt: Date } } = { channelId };
    if (since) {
      where.createdAt = { gt: new Date(since) };
    }

    return db.npctvChatMessage.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit ?? 50,
    });
  },

  subscribeToChatOnChannel(channelId: string, callback: (message: unknown) => void): () => void {
    let emitters = channelChatEmitters.get(channelId);
    if (!emitters) {
      emitters = new Set();
      channelChatEmitters.set(channelId, emitters);
    }
    emitters.add(callback);

    return () => {
      emitters?.delete(callback);
      if (emitters?.size === 0) {
        channelChatEmitters.delete(channelId);
      }
    };
  },

  emitChatMessage(channelId: string, message: unknown): void {
    const emitters = channelChatEmitters.get(channelId);
    if (emitters) {
      for (const callback of emitters) {
        try {
          callback(message);
        } catch (err) {
          // H10: One subscriber error must not break others
          console.warn("[npctv] SSE chat callback error:", err);
        }
      }
    }
  },

  // ── Reactions ──────────────────────────────────────────────────────────

  async sendReaction(channelId: string, type: string): Promise<void> {
    if (!db) throw new NotFoundError("Channel", channelId);

    // Verify channel exists
    const channel = await db.npctvChannel.findUnique({
      where: { id: channelId },
      select: { id: true },
    });
    if (!channel) throw new NotFoundError("Channel", channelId);

    await db.npctvReaction.create({ data: { channelId, type } });

    // Emit reaction to event stream subscribers so viewers see it in real time
    this.emitChannelEvent(channelId, { type: "reaction", reaction: type });
  },

  async getReactionCounts(channelId: string): Promise<{ love: number; fire: number; clip: number }> {
    if (!db) return { love: 0, fire: 0, clip: 0 };

    const counts = await db.npctvReaction.groupBy({
      by: ["type"],
      where: { channelId },
      _count: { type: true },
    });

    const result: { love: number; fire: number; clip: number } = { love: 0, fire: 0, clip: 0 };
    for (const row of counts) {
      if (row.type === "love" || row.type === "fire" || row.type === "clip") {
        result[row.type] = row._count.type;
      }
    }

    return result;
  },

  // ── Viewer presence ────────────────────────────────────────────────────

  incrementViewers(channelId: string): void {
    const current = viewerCounts.get(channelId) ?? 0;
    viewerCounts.set(channelId, current + 1);
  },

  decrementViewers(channelId: string): void {
    const current = viewerCounts.get(channelId) ?? 0;
    viewerCounts.set(channelId, Math.max(0, current - 1));
    if (current - 1 <= 0) {
      viewerCounts.delete(channelId);
    }
  },

  // ── Clip Economy ────────────────────────────────────────────────────────

  /**
   * Create a clip record (metadata only — video uploaded separately)
   */
  async createClip(data: {
    channelId: string;
    title: string;
    agentName: string;
    duration: number;
    size: number;
    mimeType?: string;
    creatorId?: string;
    metadata?: unknown;
  }) {
    if (!db) throw new Error("Database not available");

    // Verify channel exists
    const channel = await db.npctvChannel.findUnique({
      where: { id: data.channelId },
      select: { id: true },
    });
    if (!channel) throw new NotFoundError("Channel", data.channelId);

    const clip = await db.npctvClip.create({
      data: {
        channelId: data.channelId,
        title: data.title,
        agentName: data.agentName,
        duration: data.duration,
        size: data.size,
        mimeType: data.mimeType ?? "video/webm",
        creatorId: data.creatorId ?? null,
        metadata: (data.metadata as object) ?? null,
      },
    });

    return clip;
  },

  /**
   * Get a single clip by ID
   */
  async getClip(clipId: string) {
    if (!db) throw new NotFoundError("Clip", clipId);

    const clip = await db.npctvClip.findUnique({ where: { id: clipId } });
    if (!clip) throw new NotFoundError("Clip", clipId);

    return clip;
  },

  /**
   * List clips, optionally filtered by channel
   */
  async listClips(channelId?: string, limit?: number) {
    if (!db) return [];

    const where = channelId ? { channelId } : {};

    return db.npctvClip.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit ?? 50,
    });
  },

  /**
   * Store uploaded clip video file to local temp storage
   */
  async storeClipVideo(clipId: string, videoBuffer: Buffer, mimeType: string): Promise<string> {
    const ext = mimeType.includes("mp4") ? "mp4" : "webm";
    const filename = `${clipId}.${ext}`;
    const filepath = join(CLIP_STORAGE_DIR, filename);

    await writeFile(filepath, videoBuffer);

    return filename;
  },

  /**
   * Get the filesystem path for a clip's video file
   */
  getClipVideoPath(clipId: string, mimeType?: string): string {
    const ext = mimeType?.includes("mp4") ? "mp4" : "webm";
    return join(CLIP_STORAGE_DIR, `${clipId}.${ext}`);
  },

  /**
   * Update clip with IPFS CID and gateway URL after upload
   */
  async updateClipIpfs(clipId: string, cid: string, url: string) {
    if (!db) throw new NotFoundError("Clip", clipId);

    const existing = await db.npctvClip.findUnique({ where: { id: clipId } });
    if (!existing) throw new NotFoundError("Clip", clipId);

    return db.npctvClip.update({
      where: { id: clipId },
      data: { ipfsCid: cid, ipfsUrl: url },
    });
  },

  /**
   * Update clip with EAS attestation details
   */
  async updateClipAttestation(clipId: string, uid: string, chain: string) {
    if (!db) throw new NotFoundError("Clip", clipId);

    const existing = await db.npctvClip.findUnique({ where: { id: clipId } });
    if (!existing) throw new NotFoundError("Clip", clipId);

    return db.npctvClip.update({
      where: { id: clipId },
      data: { attestationUid: uid, attestationChain: chain },
    });
  },

  /**
   * Delete a clip record and its video file
   */
  async deleteClip(clipId: string): Promise<void> {
    if (!db) throw new NotFoundError("Clip", clipId);

    const clip = await db.npctvClip.findUnique({ where: { id: clipId } });
    if (!clip) throw new NotFoundError("Clip", clipId);

    await db.npctvClip.delete({ where: { id: clipId } });

    // Best-effort delete the video file
    try {
      const webmPath = join(CLIP_STORAGE_DIR, `${clipId}.webm`);
      const mp4Path = join(CLIP_STORAGE_DIR, `${clipId}.mp4`);
      await unlink(webmPath).catch(() => {});
      await unlink(mp4Path).catch(() => {});
    } catch {
      // Non-fatal: file may not exist
    }
  },

  /**
   * Build the embed HTML page for a clip
   */
  buildEmbedHtml(clip: {
    id: string;
    title: string;
    agentName: string;
    duration: number;
    ipfsUrl: string | null;
    attestationUid: string | null;
    attestationChain: string | null;
    createdAt: Date;
  }, baseUrl: string): string {
    const videoUrl = clip.ipfsUrl
      ? clip.ipfsUrl
      : `${baseUrl}/api/v1/npctv/clips/${clip.id}/video`;
    const embedUrl = `${baseUrl}/api/v1/npctv/embed/${clip.id}`;
    const timestamp = clip.createdAt.toISOString();
    const durationFormatted = `${Math.floor(clip.duration / 60)}:${String(Math.floor(clip.duration % 60)).padStart(2, "0")}`;
    const attestationBadge = clip.attestationUid
      ? `<div class="badge verified">
           <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
           Verified on-chain
         </div>`
      : "";
    const ipfsBadge = clip.ipfsUrl
      ? `<div class="badge ipfs">
           <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
           Stored on IPFS
         </div>`
      : "";

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(clip.title)} — NPC.tv</title>
  <meta property="og:title" content="${escapeHtml(clip.title)} — NPC.tv" />
  <meta property="og:description" content="Clipped from ${escapeHtml(clip.agentName)}'s stream on NPC.tv" />
  <meta property="og:type" content="video.other" />
  <meta property="og:video" content="${escapeHtml(videoUrl)}" />
  <meta property="og:video:type" content="video/webm" />
  <meta property="og:site_name" content="NPC.tv by Backbay Industries" />
  <meta name="twitter:card" content="player" />
  <meta name="twitter:title" content="${escapeHtml(clip.title)} — NPC.tv" />
  <meta name="twitter:description" content="Clipped from ${escapeHtml(clip.agentName)}'s stream" />
  <meta name="twitter:player" content="${escapeHtml(embedUrl)}" />
  <meta name="twitter:player:width" content="640" />
  <meta name="twitter:player:height" content="360" />
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      background: #0a0a0f;
      color: #e0e0e0;
      font-family: 'SF Mono', 'Cascadia Code', 'Fira Code', monospace;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      padding: 24px;
    }
    .player-wrap {
      max-width: 720px;
      width: 100%;
      background: #12121a;
      border: 1px solid #2a2a3a;
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 8px 32px rgba(0,0,0,0.4), 0 0 60px rgba(212,175,55,0.05);
    }
    video {
      width: 100%;
      display: block;
      background: #000;
    }
    .meta {
      padding: 16px 20px;
      border-top: 1px solid #2a2a3a;
    }
    .meta h2 {
      font-size: 16px;
      font-weight: 700;
      color: #f0f0f0;
      margin-bottom: 4px;
    }
    .meta .agent {
      font-size: 13px;
      color: #d4af37;
      margin-bottom: 8px;
    }
    .meta .time {
      font-size: 11px;
      color: #666;
      margin-bottom: 10px;
    }
    .badges {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 8px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 600;
    }
    .badge.verified {
      background: rgba(34,197,94,0.15);
      color: #22c55e;
      border: 1px solid rgba(34,197,94,0.3);
    }
    .badge.ipfs {
      background: rgba(59,130,246,0.15);
      color: #3b82f6;
      border: 1px solid rgba(59,130,246,0.3);
    }
    .badge.duration {
      background: rgba(212,175,55,0.15);
      color: #d4af37;
      border: 1px solid rgba(212,175,55,0.3);
    }
    .brand {
      display: block;
      padding: 12px 20px;
      text-align: center;
      font-size: 11px;
      color: #555;
      text-decoration: none;
      border-top: 1px solid #1a1a2a;
      transition: color 0.2s;
    }
    .brand:hover {
      color: #d4af37;
    }
    .brand span {
      color: #d4af37;
    }
  </style>
</head>
<body>
  <div class="player-wrap">
    <video src="${escapeHtml(videoUrl)}" controls autoplay muted playsinline></video>
    <div class="meta">
      <h2>${escapeHtml(clip.title)}</h2>
      <div class="agent">Clipped from ${escapeHtml(clip.agentName)}'s stream</div>
      <div class="time">${timestamp}</div>
      <div class="badges">
        <div class="badge duration">${durationFormatted}</div>
        ${attestationBadge}
        ${ipfsBadge}
      </div>
    </div>
    <a href="https://backbay.industries" class="brand" target="_blank" rel="noopener">
      Powered by <span>NPC.tv</span> — Backbay Industries
    </a>
  </div>
</body>
</html>`;
  },

  // ── Agent Profile & History ─────────────────────────────────────────────

  /**
   * Aggregate stats, achievements, top clips, and recent streams for an agent.
   */
  async getAgentProfile(agentId: string) {
    if (!db) throw new Error("Database not available");

    // Fetch all channels for this agent
    const channels = await db.npctvChannel.findMany({
      where: { agentId },
      orderBy: { updatedAt: "desc" },
      include: {
        _count: { select: { events: true, clips: true } },
      },
    });

    if (channels.length === 0) {
      throw new NotFoundError("Agent", agentId);
    }

    const channelIds = channels.map((c) => c.id);
    const mostRecent = channels[0];

    // Count events by type across all channels in a single query
    const eventTypeCounts = await db.npctvEvent.groupBy({
      by: ["type"],
      where: { channelId: { in: channelIds } },
      _count: { type: true },
    });

    const countByType: Record<string, number> = {};
    let totalEvents = 0;
    for (const row of eventTypeCounts) {
      countByType[row.type] = row._count.type;
      totalEvents += row._count.type;
    }

    const successCount = countByType["success"] ?? 0;
    const errorCount = countByType["error"] ?? 0;
    const commandCount = countByType["command"] ?? 0;
    const successRate =
      successCount + errorCount > 0
        ? Math.round((successCount / (successCount + errorCount)) * 10000) / 100
        : 0;

    // Compute total hours live: sum(updatedAt - createdAt) for channels that were live
    let totalHoursLive = 0;
    for (const ch of channels) {
      const start = ch.createdAt.getTime();
      const end = ch.updatedAt.getTime();
      totalHoursLive += (end - start) / (1000 * 60 * 60);
    }
    totalHoursLive = Math.round(totalHoursLive * 10) / 10;

    // Compute total viewers served
    const totalViewersServed = channels.reduce(
      (sum, ch) => sum + (ch.viewerCount ?? 0),
      0,
    );

    // Total clips
    const totalClips = channels.reduce((sum, ch) => sum + ch._count.clips, 0);

    // Total streams
    const totalStreams = channels.length;

    // H4: Cap event query to prevent unbounded load
    const allEvents = await db.npctvEvent.findMany({
      where: { channelId: { in: channelIds } },
      orderBy: { createdAt: "asc" },
      select: { type: true, createdAt: true, channelId: true },
      take: 10000,
    });

    let longestCombo = 0;
    let currentCombo = 0;
    for (const event of allEvents) {
      if (event.type === "success") {
        currentCombo++;
        if (currentCombo > longestCombo) longestCombo = currentCombo;
      } else if (event.type === "error") {
        currentCombo = 0;
      }
    }

    // ── Achievements ──

    // H5: Single groupBy instead of N+1 per-channel queries
    const zeroErrorCounts = await db.npctvEvent.groupBy({
      by: ["channelId", "type"],
      where: { channelId: { in: channelIds }, type: { in: ["success", "error"] } },
      _count: { type: true },
    });
    const countsByChannel = new Map<string, { success: number; error: number }>();
    for (const row of zeroErrorCounts) {
      let entry = countsByChannel.get(row.channelId);
      if (!entry) {
        entry = { success: 0, error: 0 };
        countsByChannel.set(row.channelId, entry);
      }
      if (row.type === "success") entry.success = row._count.type;
      if (row.type === "error") entry.error = row._count.type;
    }
    const hasZeroErrors = [...countsByChannel.values()].some(
      (e) => e.success >= 10 && e.error === 0
    );

    // Check speed-demon: a success event within 30s of a command event
    let hasSpeedDemon = false;
    for (let i = 0; i < allEvents.length; i++) {
      if (allEvents[i].type === "command") {
        // Look forward for next success within 30s
        for (let j = i + 1; j < allEvents.length; j++) {
          const diffMs =
            allEvents[j].createdAt.getTime() - allEvents[i].createdAt.getTime();
          if (diffMs > 30000) break; // beyond 30s window
          if (allEvents[j].type === "success") {
            hasSpeedDemon = true;
            break;
          }
        }
        if (hasSpeedDemon) break;
      }
    }

    // Max viewer count across channels
    const maxViewerCount = Math.max(...channels.map((ch) => ch.viewerCount ?? 0));

    // Read existing unlocked achievements from most recent channel metadata
    const existingMeta = (mostRecent.metadata as Record<string, unknown>) ?? {};
    const unlockedAchievements = (existingMeta.achievements as string[]) ?? [];

    const ACHIEVEMENT_DEFS = [
      { id: "first-blood", name: "First Blood", emoji: "🩸", description: "Complete first task", check: () => totalEvents > 0 },
      { id: "combo-5", name: "Combo Master", emoji: "🔥", description: "Achieve 5x combo", check: () => longestCombo >= 5 },
      { id: "combo-10", name: "Unstoppable", emoji: "💥", description: "Achieve 10x combo", check: () => longestCombo >= 10 },
      { id: "zero-errors", name: "Flawless", emoji: "💎", description: "Complete 10 tasks with 0 errors", check: () => hasZeroErrors },
      { id: "speed-demon", name: "Speed Demon", emoji: "⚡", description: "Complete task in under 30s", check: () => hasSpeedDemon },
      { id: "marathon", name: "Marathon", emoji: "🏃", description: "Stream for 4+ hours", check: () => totalHoursLive >= 4 },
      { id: "popular", name: "Popular", emoji: "⭐", description: "Reach 1000 viewers", check: () => maxViewerCount >= 1000 },
      { id: "clip-star", name: "Clip Star", emoji: "🎬", description: "Create 10+ clips", check: () => totalClips >= 10 },
    ];

    const achievements = ACHIEVEMENT_DEFS.map((def) => ({
      id: def.id,
      name: def.name,
      emoji: def.emoji,
      description: def.description,
      unlocked: def.check() || unlockedAchievements.includes(def.id),
    }));

    // Top 5 clips (most recent)
    const topClips = await db.npctvClip.findMany({
      where: { channelId: { in: channelIds } },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        title: true,
        duration: true,
        createdAt: true,
        ipfsUrl: true,
        attestationUid: true,
      },
    });

    // Recent streams (last 10 channel sessions with event counts)
    const recentStreams = channels.slice(0, 10).map((ch) => ({
      id: ch.id,
      name: ch.name,
      category: ch.category,
      eventCount: ch._count.events,
      startedAt: ch.createdAt.toISOString(),
      endedAt: ch.updatedAt.toISOString(),
      peakViewers: ch.viewerCount ?? 0,
    }));

    return {
      agentId,
      name: mostRecent.name,
      category: mostRecent.category,
      stats: {
        totalStreams,
        totalHoursLive,
        totalEvents,
        successCount,
        errorCount,
        commandCount,
        successRate,
        longestCombo,
        totalViewersServed,
        totalClips,
      },
      achievements,
      topClips: topClips.map((c) => ({
        id: c.id,
        title: c.title,
        duration: c.duration,
        createdAt: c.createdAt.toISOString(),
        ipfsUrl: c.ipfsUrl ?? undefined,
        attestationUid: c.attestationUid ?? undefined,
      })),
      recentStreams,
    };
  },

  /**
   * Paginated stream (channel session) history for an agent.
   */
  async getAgentHistory(agentId: string, limit = 20, offset = 0) {
    if (!db) throw new Error("Database not available");

    const channels = await db.npctvChannel.findMany({
      where: { agentId },
      orderBy: { createdAt: "desc" },
      skip: offset,
      take: limit,
      include: {
        _count: { select: { events: true } },
      },
    });

    return channels.map((ch) => ({
      id: ch.id,
      name: ch.name,
      category: ch.category,
      status: ch.status,
      eventCount: ch._count.events,
      createdAt: ch.createdAt.toISOString(),
      updatedAt: ch.updatedAt.toISOString(),
      viewerCount: ch.viewerCount ?? 0,
    }));
  },

  // ── LiveKit Video Streaming ─────────────────────────────────────────────

  /**
   * Mint a subscribe-only LiveKit token for a viewer.
   * The viewer can watch video/audio but cannot publish tracks.
   */
  async mintViewerToken(
    channelId: string,
    viewerIdentity: string,
  ): Promise<{ url: string; token: string }> {
    if (!env.LIVEKIT_URL || !env.LIVEKIT_API_KEY || !env.LIVEKIT_API_SECRET) {
      throw new Error("LiveKit credentials not configured");
    }

    // Verify channel exists
    if (!db) throw new NotFoundError("Channel", channelId);
    const channel = await db.npctvChannel.findUnique({
      where: { id: channelId },
      select: { id: true },
    });
    if (!channel) throw new NotFoundError("Channel", channelId);

    const roomName = `npctv-${channelId}`;
    const token = new AccessToken(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET, {
      identity: viewerIdentity,
      name: viewerIdentity,
      ttl: 3600, // 1 hour
    });

    token.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: false,
      canSubscribe: true,
    });

    const jwt = await token.toJwt();

    return { url: env.LIVEKIT_URL, token: jwt };
  },

  /**
   * Mint a publisher LiveKit token for the channel owner.
   * Requires API key auth. The publisher can send video+audio tracks.
   */
  async mintPublisherToken(
    channelId: string,
    apiKey: string | null | undefined,
  ): Promise<{ url: string; token: string }> {
    await requireApiKey(channelId, apiKey);

    if (!env.LIVEKIT_URL || !env.LIVEKIT_API_KEY || !env.LIVEKIT_API_SECRET) {
      throw new Error("LiveKit credentials not configured");
    }

    const roomName = `npctv-${channelId}`;
    const token = new AccessToken(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET, {
      identity: `publisher-${channelId}`,
      name: `npctv-publisher`,
      ttl: 7200, // 2 hours
    });

    token.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canPublishData: true,
      canSubscribe: true,
      roomCreate: true,
    });

    const jwt = await token.toJwt();

    // Update channel metadata to indicate video is available
    await this.setChannelVideoConfig(channelId, {
      url: env.LIVEKIT_URL,
      room: roomName,
    });

    return { url: env.LIVEKIT_URL, token: jwt };
  },

  /**
   * Update channel metadata with video config so viewers know video is available.
   * Emits a channel event so SSE subscribers are notified.
   */
  async setChannelVideoConfig(
    channelId: string,
    videoConfig: { url: string; room: string },
  ): Promise<void> {
    if (!db) throw new NotFoundError("Channel", channelId);

    const channel = await db.npctvChannel.findUnique({
      where: { id: channelId },
      select: { id: true, metadata: true },
    });
    if (!channel) throw new NotFoundError("Channel", channelId);

    const existingMetadata = (channel.metadata as Record<string, unknown>) ?? {};
    await db.npctvChannel.update({
      where: { id: channelId },
      data: {
        metadata: {
          ...existingMetadata,
          videoConfig,
        },
      },
    });

    // Notify SSE subscribers that video is now available
    this.emitChannelEvent(channelId, {
      type: "video_config",
      data: videoConfig,
    });
  },
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
