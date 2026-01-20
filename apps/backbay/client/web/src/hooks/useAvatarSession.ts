'use client';

/**
 * useAvatarSession - Hook for managing an avatar session with real-time motion streaming.
 *
 * Creates an avatar session, connects to SSE for motion data, and provides
 * methods to upload video frames for processing.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  avatarApi,
  type Blendshapes,
  type HeadPose,
  type RenderFrame,
  type AvatarEvent,
} from '@/lib/api/avatar';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface MotionData {
  blendshapes: Blendshapes;
  headPose: HeadPose;
  timestamp: string;
}

export interface UseAvatarSessionOptions {
  /** User ID for creating the session */
  userId: string;
  /** Whether to auto-connect on mount (default: true) */
  autoConnect?: boolean;
}

export interface UseAvatarSessionReturn {
  /** Current session ID (null if not connected) */
  sessionId: string | null;
  /** Latest motion data from the stream */
  motionData: MotionData | null;
  /** Latest rendered frame from the neural stream */
  renderFrame: RenderFrame | null;
  /** Whether SSE is connected */
  isConnected: boolean;
  /** Upload a video frame for processing */
  uploadFrame: (frameData: string) => Promise<void>;
  /** Error from operations */
  error: Error | null;
  /** Manually connect to a session */
  connect: () => Promise<void>;
  /** Manually disconnect from the session */
  disconnect: () => Promise<void>;
}

// -----------------------------------------------------------------------------
// Hook
// -----------------------------------------------------------------------------

export function useAvatarSession(options: UseAvatarSessionOptions): UseAvatarSessionReturn {
  const { userId, autoConnect = true } = options;

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [motionData, setMotionData] = useState<MotionData | null>(null);
  const [renderFrame, setRenderFrame] = useState<RenderFrame | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const unsubscribeRef = useRef<(() => void) | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const isConnectingRef = useRef(false);

  // Handle SSE events
  const handleEvent = useCallback((event: AvatarEvent) => {
    switch (event.type) {
      case 'connected':
        setIsConnected(true);
        setError(null);
        break;

      case 'motion':
        setMotionData({
          blendshapes: event.blendshapes,
          headPose: event.headPose,
          timestamp: event.timestamp,
        });
        break;

      case 'render':
        setRenderFrame({
          image: event.image,
          timestamp: event.timestamp,
          contentType: event.contentType,
          width: event.width,
          height: event.height,
          latencyMs: event.latencyMs,
        });
        break;

      case 'ping':
        // Keep-alive, no action needed
        break;

      case 'error':
        setError(new Error(event.message));
        break;

      case 'session:ended':
        setIsConnected(false);
        setSessionId(null);
        sessionIdRef.current = null;
        setMotionData(null);
        setRenderFrame(null);
        break;
    }
  }, []);

  // Handle SSE errors
  const handleError = useCallback(() => {
    setIsConnected(false);
    setError(new Error('SSE connection error'));
  }, []);

  // Connect to avatar session
  const connect = useCallback(async () => {
    // Prevent duplicate connections
    if (isConnectingRef.current || sessionIdRef.current) {
      return;
    }

    isConnectingRef.current = true;
    setError(null);

    try {
      // Create a new session
      const response = await avatarApi.createSession(userId);
      const { sessionId: newSessionId } = response;

      setSessionId(newSessionId);
      sessionIdRef.current = newSessionId;

      // Subscribe to the motion stream
      unsubscribeRef.current = avatarApi.subscribeToStream(
        newSessionId,
        handleEvent,
        handleError
      );
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to create avatar session'));
      setSessionId(null);
      sessionIdRef.current = null;
    } finally {
      isConnectingRef.current = false;
    }
  }, [userId, handleEvent, handleError]);

  // Disconnect from avatar session
  const disconnect = useCallback(async () => {
    // Close SSE connection
    if (unsubscribeRef.current) {
      unsubscribeRef.current();
      unsubscribeRef.current = null;
    }

    // End the session on the server
    if (sessionIdRef.current) {
      try {
        await avatarApi.endSession(sessionIdRef.current);
      } catch (err) {
        console.error('Failed to end avatar session:', err);
      }
    }

    setSessionId(null);
    sessionIdRef.current = null;
    setMotionData(null);
    setRenderFrame(null);
    setIsConnected(false);
    setError(null);
  }, []);

  // Upload frame
  const uploadFrame = useCallback(async (frameData: string): Promise<void> => {
    if (!sessionIdRef.current) {
      throw new Error('No active avatar session');
    }

    try {
      const timestamp = new Date().toISOString();
      await avatarApi.uploadFrame(sessionIdRef.current, frameData, timestamp);
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to upload frame');
      setError(error);
      throw error;
    }
  }, []);

  // Auto-connect on mount if enabled
  useEffect(() => {
    if (autoConnect) {
      connect();
    }

    return () => {
      // Cleanup on unmount
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
        unsubscribeRef.current = null;
      }

      // End session on unmount
      if (sessionIdRef.current) {
        avatarApi.endSession(sessionIdRef.current).catch((err) => {
          console.error('Failed to end avatar session on unmount:', err);
        });
      }
    };
  }, [autoConnect, connect]);

  return {
    sessionId,
    motionData,
    renderFrame,
    isConnected,
    uploadFrame,
    error,
    connect,
    disconnect,
  };
}
