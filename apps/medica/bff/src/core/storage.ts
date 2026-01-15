/**
 * Supabase Storage client.
 * Provides signed URL generation for file uploads.
 */
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { env } from "../lib/env";

// Allowed storage buckets
export const STORAGE_BUCKETS = [
  "fab-assets",
  "fab-library",
  "run-outputs",
  "moodboards",
  "models",
] as const;

export type StorageBucket = (typeof STORAGE_BUCKETS)[number];

// Storage client singleton
let storageClient: SupabaseClient | null = null;

/**
 * Get or create Supabase storage client.
 * Uses service key for full storage access.
 */
export function getStorageClient(): SupabaseClient | null {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) {
    return null;
  }

  if (!storageClient) {
    storageClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY, {
      auth: { persistSession: false },
    });
  }

  return storageClient;
}

/**
 * Check if storage is configured.
 */
export function isStorageConfigured(): boolean {
  return Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_KEY);
}

/**
 * Signed URL response.
 */
export interface SignedUploadUrl {
  url: string;
  path: string;
  bucket: string;
  expiresAt: string;
}

/**
 * Generate a signed URL for uploading a file.
 *
 * @param bucket - Target bucket name
 * @param path - Path within bucket
 * @param expiresIn - Expiration in seconds (default 1 hour)
 */
export async function generateUploadUrl(
  bucket: StorageBucket,
  path: string,
  expiresIn: number = 3600
): Promise<SignedUploadUrl> {
  const client = getStorageClient();
  if (!client) {
    throw new Error("Storage not configured");
  }

  const { data, error } = await client.storage
    .from(bucket)
    .createSignedUploadUrl(path);

  if (error) {
    throw new Error(`Failed to create upload URL: ${error.message}`);
  }

  return {
    url: data.signedUrl,
    path: data.path,
    bucket,
    expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
  };
}

/**
 * Get public URL for a file.
 *
 * @param bucket - Bucket name
 * @param path - Path within bucket
 */
export function getPublicUrl(bucket: StorageBucket, path: string): string {
  const client = getStorageClient();
  if (!client) {
    // Return constructed URL even without client
    return `${env.SUPABASE_URL}/storage/v1/object/public/${bucket}/${path}`;
  }

  const { data } = client.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

/**
 * Generate a signed URL for downloading a private file.
 *
 * @param bucket - Bucket name
 * @param path - Path within bucket
 * @param expiresIn - Expiration in seconds (default 1 hour)
 */
export async function generateDownloadUrl(
  bucket: StorageBucket,
  path: string,
  expiresIn: number = 3600
): Promise<string> {
  const client = getStorageClient();
  if (!client) {
    throw new Error("Storage not configured");
  }

  const { data, error } = await client.storage
    .from(bucket)
    .createSignedUrl(path, expiresIn);

  if (error) {
    throw new Error(`Failed to create download URL: ${error.message}`);
  }

  return data.signedUrl;
}

/**
 * Delete a file from storage.
 *
 * @param bucket - Bucket name
 * @param paths - Array of paths to delete
 */
export async function deleteFiles(
  bucket: StorageBucket,
  paths: string[]
): Promise<void> {
  const client = getStorageClient();
  if (!client) {
    throw new Error("Storage not configured");
  }

  const { error } = await client.storage.from(bucket).remove(paths);

  if (error) {
    throw new Error(`Failed to delete files: ${error.message}`);
  }
}

/**
 * List files in a bucket with optional prefix.
 *
 * @param bucket - Bucket name
 * @param prefix - Path prefix filter
 * @param limit - Max results
 * @param offset - Pagination offset
 */
export async function listFiles(
  bucket: StorageBucket,
  prefix: string = "",
  limit: number = 100,
  offset: number = 0
): Promise<
  Array<{
    name: string;
    id: string | null;
    updated_at: string | null;
    created_at: string | null;
    metadata: Record<string, unknown> | null;
  }>
> {
  const client = getStorageClient();
  if (!client) {
    throw new Error("Storage not configured");
  }

  const { data, error } = await client.storage.from(bucket).list(prefix, {
    limit,
    offset,
  });

  if (error) {
    throw new Error(`Failed to list files: ${error.message}`);
  }

  return data;
}
