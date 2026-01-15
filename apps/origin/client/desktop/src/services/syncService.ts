/**
 * Cyntra Cloud Sync Service
 *
 * HTTP client for the Cyntra BFF sync endpoints.
 * Handles project management and sync push/pull operations.
 */

import type {
  CloudProjectDto,
  CreateProjectInput,
  UpdateProjectInput,
  PushRequest,
  PushResponse,
  PullRequest,
  PullResponse,
  SyncStatusResponse,
  ResolveConflictInput,
} from "@/types";

// BFF base URL - configurable via environment
const BFF_URL = import.meta.env.VITE_BFF_URL ?? "http://localhost:3000/api/v1";

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  error?: string;
}

export interface SyncServiceConfig {
  baseUrl?: string;
  getAuthToken: () => Promise<string | null>;
}

// ─────────────────────────────────────────────────────────────
// Service state
// ─────────────────────────────────────────────────────────────

let config: SyncServiceConfig = {
  baseUrl: BFF_URL,
  getAuthToken: async () => null,
};

/**
 * Configure the sync service
 */
export function configureSyncService(newConfig: Partial<SyncServiceConfig>): void {
  config = { ...config, ...newConfig };
}

// ─────────────────────────────────────────────────────────────
// HTTP helpers
// ─────────────────────────────────────────────────────────────

async function getHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  const token = await config.getAuthToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  return headers;
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown
): Promise<T> {
  const url = `${config.baseUrl}${path}`;
  const headers = await getHeaders();

  const response = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    let errorMessage: string;
    try {
      const errorData = await response.json();
      errorMessage = errorData.error || errorData.message || `HTTP ${response.status}`;
    } catch {
      errorMessage = `HTTP ${response.status}: ${response.statusText}`;
    }
    throw new Error(errorMessage);
  }

  const result: ApiResponse<T> = await response.json();
  if (!result.success) {
    throw new Error(result.error || "Unknown error");
  }

  return result.data;
}

// ─────────────────────────────────────────────────────────────
// Project operations
// ─────────────────────────────────────────────────────────────

/**
 * List all projects the user has access to
 */
export async function listProjects(): Promise<CloudProjectDto[]> {
  return request<CloudProjectDto[]>("GET", "/cyntra/projects");
}

/**
 * Get a project by ID
 */
export async function getProject(projectId: string): Promise<CloudProjectDto> {
  return request<CloudProjectDto>("GET", `/cyntra/projects/${projectId}`);
}

/**
 * Create a new project
 */
export async function createProject(
  input: CreateProjectInput
): Promise<CloudProjectDto> {
  return request<CloudProjectDto>("POST", "/cyntra/projects", input);
}

/**
 * Update a project
 */
export async function updateProject(
  projectId: string,
  input: UpdateProjectInput
): Promise<CloudProjectDto> {
  return request<CloudProjectDto>("PUT", `/cyntra/projects/${projectId}`, input);
}

// ─────────────────────────────────────────────────────────────
// Sync operations
// ─────────────────────────────────────────────────────────────

/**
 * Get sync status for a project
 */
export async function getSyncStatus(projectId: string): Promise<SyncStatusResponse> {
  return request<SyncStatusResponse>("GET", `/cyntra/sync/status/${projectId}`);
}

/**
 * Push local changes to cloud
 */
export async function push(pushRequest: PushRequest): Promise<PushResponse> {
  return request<PushResponse>("POST", "/cyntra/sync/push", pushRequest);
}

/**
 * Pull changes from cloud
 */
export async function pull(pullRequest: PullRequest): Promise<PullResponse> {
  return request<PullResponse>("POST", "/cyntra/sync/pull", pullRequest);
}

/**
 * Resolve sync conflicts
 */
export async function resolveConflicts(
  input: ResolveConflictInput
): Promise<{ resolved: number; message: string }> {
  return request<{ resolved: number; message: string }>(
    "POST",
    "/cyntra/sync/resolve",
    input
  );
}

// ─────────────────────────────────────────────────────────────
// Upload operations
// ─────────────────────────────────────────────────────────────

export interface UploadProgress {
  loaded: number;
  total: number;
  percentage: number;
}

export interface SignedUploadUrl {
  url: string;
  path: string;
  bucket: string;
  expiresAt: string;
}

export interface UploadCompleteResponse {
  publicUrl: string;
  bucket: string;
  path: string;
}

export type StorageBucket = "fab-assets" | "fab-library" | "run-outputs" | "moodboards" | "models";

/**
 * Check if storage is configured
 */
export async function getStorageStatus(): Promise<{
  configured: boolean;
  buckets: StorageBucket[];
}> {
  return request<{ configured: boolean; buckets: StorageBucket[] }>(
    "GET",
    "/cyntra/upload/status"
  );
}

/**
 * Get a signed URL for uploading a file
 */
export async function getUploadUrl(
  bucket: StorageBucket,
  filename: string,
  contentType?: string,
  projectId?: string
): Promise<SignedUploadUrl> {
  return request<SignedUploadUrl>("POST", "/cyntra/upload/url", {
    bucket,
    filename,
    contentType,
    projectId,
  });
}

/**
 * Upload a file to the signed URL with progress tracking
 */
export async function uploadToSignedUrl(
  signedUrl: string,
  file: File | Blob,
  onProgress?: (progress: UploadProgress) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress({
          loaded: event.loaded,
          total: event.total,
          percentage: Math.round((event.loaded / event.total) * 100),
        });
      }
    });

    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`Upload failed: ${xhr.status} ${xhr.statusText}`));
      }
    });

    xhr.addEventListener("error", () => {
      reject(new Error("Upload failed: network error"));
    });

    xhr.addEventListener("abort", () => {
      reject(new Error("Upload cancelled"));
    });

    xhr.open("PUT", signedUrl);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.send(file);
  });
}

/**
 * Notify completion of upload and register asset metadata
 */
export async function completeUpload(
  bucket: StorageBucket,
  path: string,
  assetMetadata?: {
    name: string;
    slug: string;
    worldId?: string;
    category?: string;
    tags?: string[];
  }
): Promise<UploadCompleteResponse> {
  return request<UploadCompleteResponse>("POST", "/cyntra/upload/complete", {
    bucket,
    path,
    assetMetadata,
  });
}

/**
 * Upload a file end-to-end (get URL -> upload -> complete)
 */
export async function uploadFile(
  bucket: StorageBucket,
  file: File,
  options?: {
    projectId?: string;
    assetMetadata?: {
      name: string;
      slug: string;
      worldId?: string;
      category?: string;
      tags?: string[];
    };
    onProgress?: (progress: UploadProgress) => void;
  }
): Promise<{ publicUrl: string; path: string }> {
  // Get signed URL
  const signedUrl = await getUploadUrl(
    bucket,
    file.name,
    file.type,
    options?.projectId
  );

  // Upload to signed URL
  await uploadToSignedUrl(signedUrl.url, file, options?.onProgress);

  // Complete upload
  const result = await completeUpload(bucket, signedUrl.path, options?.assetMetadata);

  return {
    publicUrl: result.publicUrl,
    path: result.path,
  };
}

// ─────────────────────────────────────────────────────────────
// Convenience exports
// ─────────────────────────────────────────────────────────────

export const syncService = {
  configure: configureSyncService,
  // Projects
  listProjects,
  getProject,
  createProject,
  updateProject,
  // Sync
  getSyncStatus,
  push,
  pull,
  resolveConflicts,
  // Storage/Upload
  getStorageStatus,
  getUploadUrl,
  uploadToSignedUrl,
  completeUpload,
  uploadFile,
};
