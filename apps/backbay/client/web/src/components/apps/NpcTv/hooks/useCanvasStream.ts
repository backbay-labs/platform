/**
 * useCanvasStream - Captures a MediaStream from an HTML canvas element
 *
 * Uses canvas.captureStream() to create a 30fps video stream from canvas
 * rendering, enabling the clip system to record synthetic terminal video.
 */

import { useEffect, useRef, useState, useCallback, type RefObject } from 'react';

// =============================================================================
// Constants
// =============================================================================

/** Target frame rate for the captured stream */
const CAPTURE_FPS = 30;

// =============================================================================
// Hook
// =============================================================================

export function useCanvasStream(canvasRef: RefObject<HTMLCanvasElement | null>) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  /**
   * Initialize the capture stream from the canvas.
   * Called once the canvas element is mounted and ready.
   */
  const initStream = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Don't re-create if we already have a stream
    if (streamRef.current) return;

    try {
      const capturedStream = canvas.captureStream(CAPTURE_FPS);
      streamRef.current = capturedStream;
      setStream(capturedStream);
    } catch (err) {
      console.error('[useCanvasStream] Failed to capture stream from canvas:', err);
    }
  }, [canvasRef]);

  /**
   * Clean up stream tracks on unmount
   */
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  return { stream, initStream };
}
