/**
 * In-memory avatar session store with event emitter for SSE streaming.
 *
 * Sessions are stored in memory and reset on server restart.
 * Each session has its own event stream for motion data.
 */

import { randomUUID } from "crypto";
import type {
  AvatarSession,
  AvatarEvent,
  CreateSessionInput,
  SubmitFrameInput,
} from "./avatar.dto";
import { generateMotionData, processFrame } from "./avatar.service";
import { isNeuralAvatarEnabled } from "./avatar.neural";

// -----------------------------------------------------------------------------
// Event Emitter
// -----------------------------------------------------------------------------

type AvatarEventListener = (event: AvatarEvent) => void;

const sessionListeners = new Map<string, Set<AvatarEventListener>>();
const sessionIntervals = new Map<string, NodeJS.Timer>();

function emitToSession(sessionId: string, event: AvatarEvent): void {
  const listeners = sessionListeners.get(sessionId);
  listeners?.forEach((listener) => {
    try {
      listener(event);
    } catch {
      // Ignore listener errors
    }
  });
}

export function subscribeToSession(
  sessionId: string,
  listener: AvatarEventListener
): () => void {
  let listeners = sessionListeners.get(sessionId);
  if (!listeners) {
    listeners = new Set();
    sessionListeners.set(sessionId, listeners);
  }
  listeners.add(listener);

  return () => {
    listeners!.delete(listener);
    if (listeners!.size === 0) {
      sessionListeners.delete(sessionId);
    }
  };
}

// -----------------------------------------------------------------------------
// In-Memory Store
// -----------------------------------------------------------------------------

const sessions = new Map<string, AvatarSession>();
const frameQueues = new Map<string, SubmitFrameInput[]>();

// -----------------------------------------------------------------------------
// Session Operations
// -----------------------------------------------------------------------------

export function getSession(id: string): AvatarSession | undefined {
  return sessions.get(id);
}

export function createSession(input: CreateSessionInput): AvatarSession {
  const now = new Date().toISOString();
  const id = randomUUID();

  const session: AvatarSession = {
    id,
    userId: input.userId,
    streamUrl: `/api/v1/avatar/sessions/${id}/stream`,
    status: "active",
    createdAt: now,
    updatedAt: now,
    frameCount: 0,
  };

  sessions.set(id, session);
  frameQueues.set(id, []);

  // Start avatar processing loop for this session
  startAvatarProcessing(id);

  return session;
}

export function endSession(id: string): boolean {
  const session = sessions.get(id);
  if (!session) return false;

  // Stop avatar processing
  stopAvatarProcessing(id);

  // Notify listeners
  emitToSession(id, { type: "session:ended", sessionId: id });

  // Update session status
  session.status = "ended";
  session.updatedAt = new Date().toISOString();

  // Clean up
  sessionListeners.delete(id);
  frameQueues.delete(id);
  sessions.delete(id);

  return true;
}

// -----------------------------------------------------------------------------
// Frame Operations
// -----------------------------------------------------------------------------

export function queueFrame(sessionId: string, frame: SubmitFrameInput): boolean {
  const session = sessions.get(sessionId);
  if (!session || session.status !== "active") return false;

  const queue = frameQueues.get(sessionId);
  if (!queue) return false;

  // Add to queue (smaller buffer when neural rendering is enabled)
  const maxQueue = isNeuralAvatarEnabled() ? 4 : 30;
  queue.push(frame);
  if (queue.length > maxQueue) {
    queue.shift(); // Drop oldest frame
  }

  // Update session
  session.frameCount++;
  session.updatedAt = new Date().toISOString();

  return true;
}

export function getNextFrame(sessionId: string): SubmitFrameInput | undefined {
  const queue = frameQueues.get(sessionId);
  if (!queue || queue.length === 0) return undefined;
  return isNeuralAvatarEnabled() ? queue.pop() : queue.shift();
}

// -----------------------------------------------------------------------------
// Avatar Processing Loop
// -----------------------------------------------------------------------------

const MOTION_INTERVAL_MS = 33; // ~30 FPS (fallback)
const NEURAL_INTERVAL_MS = 120; // ~8 FPS (neural inference)
const PING_INTERVAL_MS = 15000; // 15 seconds

function startAvatarProcessing(sessionId: string): void {
  let frameIndex = 0;
  let lastPing = Date.now();
  let isProcessing = false;
  const intervalMs = isNeuralAvatarEnabled() ? NEURAL_INTERVAL_MS : MOTION_INTERVAL_MS;

  const interval = setInterval(async () => {
    const session = sessions.get(sessionId);
    if (!session || session.status !== "active") {
      stopAvatarProcessing(sessionId);
      return;
    }

    // Check for ping
    const now = Date.now();
    if (now - lastPing >= PING_INTERVAL_MS) {
      emitToSession(sessionId, { type: "ping" });
      lastPing = now;
    }

    if (isProcessing) {
      return;
    }

    const frame = getNextFrame(sessionId);

    if (!frame) {
      if (!isNeuralAvatarEnabled()) {
        const motion = generateMotionData(frameIndex++, sessionId);
        session.lastMotion = motion;
        session.updatedAt = new Date().toISOString();

        emitToSession(sessionId, {
          type: "motion",
          blendshapes: motion.blendshapes,
          headPose: motion.headPose,
          timestamp: motion.timestamp,
        });
      }
      return;
    }

    isProcessing = true;
    try {
      const event = await processFrame({
        sessionId,
        frameData: frame.frameData,
        timestamp: frame.timestamp,
        frameIndex: frameIndex++,
      });

      if (event.type === "motion") {
        session.lastMotion = {
          blendshapes: event.blendshapes,
          headPose: event.headPose,
          timestamp: event.timestamp,
        };
      }

      session.updatedAt = new Date().toISOString();
      emitToSession(sessionId, event);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Avatar processing failed";
      emitToSession(sessionId, { type: "error", message });
    } finally {
      isProcessing = false;
    }
  }, intervalMs);

  sessionIntervals.set(sessionId, interval);
}

function stopAvatarProcessing(sessionId: string): void {
  const interval = sessionIntervals.get(sessionId);
  if (interval) {
    clearInterval(interval);
    sessionIntervals.delete(sessionId);
  }
}
