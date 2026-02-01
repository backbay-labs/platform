/**
 * Avatar API client with REST and SSE support for motion streaming.
 */

import { post, del, getAuthToken } from './client';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export type Blendshapes = Record<string, number>;
export type HeadPose = [number, number, number]; // [rx, ry, rz] in radians

export interface MotionData {
  blendshapes: Blendshapes;
  headPose: HeadPose;
  timestamp: string;
}

export interface RenderFrame {
  image: string;
  timestamp: string;
  contentType?: string;
  width?: number;
  height?: number;
  latencyMs?: number;
}

export interface AvatarSession {
  id: string;
  userId: string;
  streamUrl: string;
  status: 'active' | 'paused' | 'ended';
  createdAt: string;
  updatedAt: string;
  frameCount: number;
  lastMotion?: MotionData;
}

export interface CreateSessionResponse {
  sessionId: string;
  streamUrl: string;
}

// -----------------------------------------------------------------------------
// SSE Event Types
// -----------------------------------------------------------------------------

export type AvatarEventType =
  | 'connected'
  | 'motion'
  | 'render'
  | 'ping'
  | 'error'
  | 'session:ended';

export type AvatarEvent =
  | { type: 'connected'; sessionId: string }
  | { type: 'motion'; blendshapes: Blendshapes; headPose: HeadPose; timestamp: string }
  | ({ type: 'render' } & RenderFrame)
  | { type: 'ping' }
  | { type: 'error'; message: string }
  | { type: 'session:ended'; sessionId: string };

// -----------------------------------------------------------------------------
// REST API
// -----------------------------------------------------------------------------

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8081';

/**
 * Create a new avatar session.
 * @param userId The user ID for the session
 * @returns Session ID and stream URL
 */
export async function createAvatarSession(userId: string): Promise<CreateSessionResponse> {
  return post<CreateSessionResponse>('/avatar/sessions', { userId });
}

/**
 * Upload a video frame for processing.
 * @param sessionId The session ID
 * @param frameData Base64-encoded frame data
 * @param timestamp Frame timestamp
 */
export async function uploadFrame(
  sessionId: string,
  frameData: string,
  timestamp: string
): Promise<void> {
  await post<{ queued: boolean }>(`/avatar/sessions/${sessionId}/frames`, {
    frameData,
    timestamp,
  });
}

/**
 * End an avatar session.
 * @param sessionId The session ID to end
 */
export async function endAvatarSession(sessionId: string): Promise<void> {
  await del<{ ended: boolean }>(`/avatar/sessions/${sessionId}`);
}

// -----------------------------------------------------------------------------
// SSE Subscription
// -----------------------------------------------------------------------------

/**
 * Subscribe to avatar motion stream (SSE).
 * @param sessionId The session ID to subscribe to
 * @param onEvent Callback for incoming events
 * @param onError Optional error callback
 * @returns Cleanup function to close the connection
 */
export function subscribeToAvatarStream(
  sessionId: string,
  onEvent: (event: AvatarEvent) => void,
  onError?: (error: Event) => void
): () => void {
  const url = new URL(`/api/v1/avatar/sessions/${sessionId}/stream`, API_BASE);
  const authToken = getAuthToken();
  if (authToken) {
    url.searchParams.set('access_token', authToken);
  }

  const source = new EventSource(url.toString(), { withCredentials: true });

  // Handle all avatar event types
  const eventTypes: AvatarEventType[] = [
    'connected',
    'motion',
    'render',
    'ping',
    'error',
    'session:ended',
  ];

  eventTypes.forEach((eventType) => {
    source.addEventListener(eventType, (event) => {
      if (!(event instanceof MessageEvent) || typeof event.data !== 'string') {
        if (eventType === 'error') {
          onError?.(event as Event);
        }
        return;
      }

      try {
        const raw = event.data;
        if (!raw || raw === 'undefined') {
          onEvent({ type: eventType } as AvatarEvent);
          return;
        }

        const data = JSON.parse(raw);
        if (typeof data !== 'object' || data === null) {
          onEvent({ type: eventType } as AvatarEvent);
          return;
        }
        if (!('type' in data)) {
          (data as AvatarEvent).type = eventType;
        }
        onEvent(data as AvatarEvent);
      } catch (err) {
        console.error(`Failed to parse ${eventType} event:`, err);
      }
    });
  });

  source.onerror = (err) => {
    onError?.(err);
  };

  return () => source.close();
}

// -----------------------------------------------------------------------------
// Aggregated API Object
// -----------------------------------------------------------------------------

export const avatarApi = {
  createSession: createAvatarSession,
  uploadFrame,
  endSession: endAvatarSession,
  subscribeToStream: subscribeToAvatarStream,
};
