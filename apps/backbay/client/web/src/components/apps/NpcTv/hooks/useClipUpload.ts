/**
 * useClipUpload - Handles uploading local video clips to the server,
 * pinning to IPFS, and requesting EAS attestation.
 *
 * Orchestrates: local clip → BFF record → video upload → IPFS → attestation → share URL
 */

import { useCallback, useRef, useState } from 'react';
import type { VideoClip, ClipRecord, ClipUploadState } from '../types';
import {
  createClipRecord,
  uploadClipVideo,
  getClipShareUrl,
  getClipRecord,
} from '../api/client';

// =============================================================================
// Types
// =============================================================================

export interface UseClipUploadReturn {
  /** Upload a local clip to the server and get a share URL */
  uploadClip: (clip: VideoClip, channelId: string) => Promise<ClipUploadState>;
  /** Current upload states keyed by local clip ID */
  uploadStates: Map<string, ClipUploadState>;
  /** Whether any upload is in progress */
  isUploading: boolean;
  /** Get upload state for a specific local clip */
  getUploadState: (localClipId: string) => ClipUploadState | undefined;
}

const MAX_CLIP_SIZE_BYTES = 100 * 1024 * 1024; // M16: 100MB, matches BFF

// =============================================================================
// Hook
// =============================================================================

export function useClipUpload(): UseClipUploadReturn {
  const [uploadStates, setUploadStates] = useState<Map<string, ClipUploadState>>(new Map());
  const [activeUploadCount, setActiveUploadCount] = useState(0); // M15: state for re-render

  const updateState = useCallback((localClipId: string, patch: Partial<ClipUploadState>) => {
    setUploadStates((prev) => {
      const next = new Map(prev);
      const existing = next.get(localClipId);
      if (existing) {
        next.set(localClipId, { ...existing, ...patch });
      }
      return next;
    });
  }, []);

  const uploadClip = useCallback(
    async (clip: VideoClip, channelId: string): Promise<ClipUploadState> => {
      // Check if already uploaded
      const existing = uploadStates.get(clip.id);
      if (existing && (existing.status === 'done' || existing.status === 'uploading' || existing.status === 'creating')) {
        return existing;
      }

      // M16: Client-side size validation before upload
      if (clip.videoData.byteLength > MAX_CLIP_SIZE_BYTES) {
        const errorState: ClipUploadState = {
          localClipId: clip.id,
          serverClipId: null,
          shareUrl: null,
          ipfsCid: null,
          attestationUid: null,
          status: 'error',
          progress: 0,
          error: `Clip exceeds 100MB limit (${(clip.videoData.byteLength / 1024 / 1024).toFixed(1)}MB)`,
        };
        setUploadStates((prev) => {
          const next = new Map(prev);
          next.set(clip.id, errorState);
          return next;
        });
        return errorState;
      }

      // Initialize upload state
      const initialState: ClipUploadState = {
        localClipId: clip.id,
        serverClipId: null,
        shareUrl: null,
        ipfsCid: null,
        attestationUid: null,
        status: 'creating',
        progress: 0,
        error: null,
      };

      setUploadStates((prev) => {
        const next = new Map(prev);
        next.set(clip.id, initialState);
        return next;
      });

      setActiveUploadCount((n) => n + 1);

      try {
        // Step 1: Create clip record on server
        updateState(clip.id, { status: 'creating', progress: 10 });

        const record = await createClipRecord({
          channelId,
          title: clip.title,
          agentName: clip.agentName,
          duration: clip.duration,
          size: clip.size,
          mimeType: clip.mimeType,
        });

        updateState(clip.id, {
          serverClipId: record.id,
          progress: 20,
        });

        // Step 2: Upload video data
        updateState(clip.id, { status: 'uploading', progress: 25 });

        const videoBlob = new Blob([clip.videoData], { type: clip.mimeType });

        await uploadClipVideo(record.id, videoBlob, (uploadProgress) => {
          // Scale upload progress to 25-70 range
          const scaled = 25 + Math.round(uploadProgress * 0.45);
          updateState(clip.id, { progress: scaled });
        });

        updateState(clip.id, { progress: 70 });

        // Step 3: IPFS pinning (server-initiated, non-blocking for now)
        // The BFF will handle IPFS upload asynchronously. For now we move on.
        // In a future iteration, the BFF's upload endpoint can trigger IPFS
        // pinning and return the CID. For now, we check if it happened.
        updateState(clip.id, { progress: 80 });

        // Step 4: Check for attestation (best-effort, non-blocking)
        // EAS attestation is triggered server-side after IPFS upload completes.
        // Poll once to see if it's already done.
        updateState(clip.id, { status: 'attesting', progress: 85 });

        let finalRecord: ClipRecord;
        try {
          const refreshed = await getClipRecord(record.id);
          finalRecord = {
            id: refreshed.id,
            channelId: refreshed.channelId,
            title: refreshed.title,
            agentName: refreshed.agentName,
            duration: refreshed.duration,
            size: refreshed.size,
            mimeType: refreshed.mimeType,
            ipfsCid: refreshed.ipfsCid,
            ipfsUrl: refreshed.ipfsUrl,
            attestationUid: refreshed.attestationUid,
            attestationChain: refreshed.attestationChain,
            creatorId: refreshed.creatorId,
            metadata: refreshed.metadata,
            createdAt: refreshed.createdAt,
            updatedAt: refreshed.updatedAt,
          };
        } catch {
          finalRecord = {
            id: record.id,
            channelId: record.channelId,
            title: record.title,
            agentName: record.agentName,
            duration: record.duration,
            size: record.size,
            mimeType: record.mimeType,
            ipfsCid: record.ipfsCid,
            ipfsUrl: record.ipfsUrl,
            attestationUid: record.attestationUid,
            attestationChain: record.attestationChain,
            creatorId: record.creatorId,
            metadata: record.metadata,
            createdAt: record.createdAt,
            updatedAt: record.updatedAt,
          };
        }

        // Step 5: Generate share URL
        const shareUrl = getClipShareUrl(finalRecord.id);

        const doneState: ClipUploadState = {
          localClipId: clip.id,
          serverClipId: finalRecord.id,
          shareUrl,
          ipfsCid: finalRecord.ipfsCid,
          attestationUid: finalRecord.attestationUid,
          status: 'done',
          progress: 100,
          error: null,
        };

        setUploadStates((prev) => {
          const next = new Map(prev);
          next.set(clip.id, doneState);
          return next;
        });

        return doneState;
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Upload failed';

        const errorState: ClipUploadState = {
          ...initialState,
          status: 'error',
          error: errorMessage,
        };

        setUploadStates((prev) => {
          const next = new Map(prev);
          next.set(clip.id, errorState);
          return next;
        });

        return errorState;
      } finally {
        setActiveUploadCount((n) => Math.max(0, n - 1));
      }
    },
    [uploadStates, updateState]
  );

  const isUploading = activeUploadCount > 0;

  const getUploadState = useCallback(
    (localClipId: string) => uploadStates.get(localClipId),
    [uploadStates]
  );

  return {
    uploadClip,
    uploadStates,
    isUploading,
    getUploadState,
  };
}
