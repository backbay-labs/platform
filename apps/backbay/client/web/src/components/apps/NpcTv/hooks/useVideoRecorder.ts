/**
 * useVideoRecorder - Rolling buffer MediaRecorder for clip capture
 *
 * Records WebRTC video streams using MediaRecorder API with a rolling
 * 30-second buffer. When captureClip() is called, concatenates buffered
 * chunks into a Blob.
 */

import { useCallback, useRef, useState, useEffect } from 'react';

// =============================================================================
// Types
// =============================================================================

export interface RecorderState {
  /** Whether recording is active */
  isRecording: boolean;
  /** Current buffer duration in seconds (approximate) */
  bufferDuration: number;
  /** Last error if any */
  error: Error | null;
}

export interface CapturedClip {
  blob: Blob;
  duration: number;
  mimeType: string;
}

// =============================================================================
// Constants
// =============================================================================

/** Maximum buffer duration in seconds */
const BUFFER_DURATION_SEC = 30;

/** Timeslice for MediaRecorder chunks (ms) */
const TIMESLICE_MS = 1000;

/** Supported MIME types in order of preference */
const MIME_TYPES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
  'video/mp4',
];

// =============================================================================
// Hook
// =============================================================================

export function useVideoRecorder() {
  const [state, setState] = useState<RecorderState>({
    isRecording: false,
    bufferDuration: 0,
    error: null,
  });

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<{ data: Blob; timestamp: number }[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const mimeTypeRef = useRef<string>('video/webm');

  /**
   * Find the best supported MIME type for recording
   */
  const getSupportedMimeType = useCallback((): string => {
    for (const mimeType of MIME_TYPES) {
      if (MediaRecorder.isTypeSupported(mimeType)) {
        return mimeType;
      }
    }
    return 'video/webm';
  }, []);

  /**
   * Start recording from a MediaStream
   */
  const startRecording = useCallback(
    (stream: MediaStream) => {
      // Stop any existing recording
      if (mediaRecorderRef.current) {
        mediaRecorderRef.current.stop();
        mediaRecorderRef.current = null;
      }

      // Clear buffer
      chunksRef.current = [];
      streamRef.current = stream;

      try {
        const mimeType = getSupportedMimeType();
        mimeTypeRef.current = mimeType;

        const recorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: 2500000, // 2.5 Mbps
        });

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            const now = Date.now();
            const cutoff = now - BUFFER_DURATION_SEC * 1000;

            // Add new chunk
            chunksRef.current.push({
              data: event.data,
              timestamp: now,
            });

            // Remove old chunks outside buffer window
            chunksRef.current = chunksRef.current.filter(
              (chunk) => chunk.timestamp > cutoff
            );

            // Update buffer duration
            if (chunksRef.current.length > 0) {
              const oldest = chunksRef.current[0].timestamp;
              const duration = (now - oldest) / 1000;
              setState((s) => ({ ...s, bufferDuration: Math.min(duration, BUFFER_DURATION_SEC) }));
            }
          }
        };

        recorder.onerror = (event) => {
          console.error('[useVideoRecorder] Recorder error:', event);
          setState((s) => ({
            ...s,
            isRecording: false,
            error: new Error('Recording failed'),
          }));
        };

        recorder.onstop = () => {
          setState((s) => ({ ...s, isRecording: false }));
        };

        // Start recording with timeslice for chunked data
        recorder.start(TIMESLICE_MS);
        mediaRecorderRef.current = recorder;

        setState({
          isRecording: true,
          bufferDuration: 0,
          error: null,
        });
      } catch (err) {
        console.error('[useVideoRecorder] Failed to start recording:', err);
        setState((s) => ({
          ...s,
          error: err instanceof Error ? err : new Error('Failed to start recording'),
        }));
      }
    },
    [getSupportedMimeType]
  );

  /**
   * Stop recording
   */
  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
    }
    streamRef.current = null;
    setState((s) => ({ ...s, isRecording: false }));
  }, []);

  /**
   * Capture clip from buffer - returns concatenated Blob of buffered chunks
   */
  const captureClip = useCallback(async (): Promise<CapturedClip | null> => {
    const chunks = chunksRef.current;

    if (chunks.length === 0) {
      console.warn('[useVideoRecorder] No chunks in buffer to capture');
      return null;
    }

    // Concatenate all buffered chunks
    const blobs = chunks.map((c) => c.data);
    const blob = new Blob(blobs, { type: mimeTypeRef.current });

    // Calculate approximate duration from timestamps
    const oldest = chunks[0].timestamp;
    const newest = chunks[chunks.length - 1].timestamp;
    const duration = Math.max((newest - oldest) / 1000, 1);

    return {
      blob,
      duration,
      mimeType: mimeTypeRef.current,
    };
  }, []);

  /**
   * Generate a thumbnail from a video blob
   */
  const generateThumbnail = useCallback(async (blob: Blob): Promise<string | null> => {
    return new Promise((resolve) => {
      try {
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;

        const url = URL.createObjectURL(blob);
        video.src = url;

        video.onloadeddata = () => {
          // Seek to 1 second or 10% of video, whichever is less
          video.currentTime = Math.min(1, video.duration * 0.1);
        };

        video.onseeked = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = 320;
            canvas.height = 180;
            const ctx = canvas.getContext('2d');

            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const thumbnail = canvas.toDataURL('image/jpeg', 0.7);
              URL.revokeObjectURL(url);
              resolve(thumbnail);
            } else {
              URL.revokeObjectURL(url);
              resolve(null);
            }
          } catch (err) {
            console.error('[useVideoRecorder] Failed to generate thumbnail:', err);
            URL.revokeObjectURL(url);
            resolve(null);
          }
        };

        video.onerror = () => {
          URL.revokeObjectURL(url);
          resolve(null);
        };

        // Timeout fallback
        setTimeout(() => {
          URL.revokeObjectURL(url);
          resolve(null);
        }, 5000);
      } catch (err) {
        console.error('[useVideoRecorder] Thumbnail generation error:', err);
        resolve(null);
      }
    });
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  return {
    ...state,
    startRecording,
    stopRecording,
    captureClip,
    generateThumbnail,
  };
}
