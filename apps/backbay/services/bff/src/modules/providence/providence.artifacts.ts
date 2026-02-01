/**
 * Providence Artifacts Service.
 *
 * Handles artifact upload/download with presigned-style URLs for the decentralized
 * security marketplace. For MVP, uses local file storage in .cyntra/providence/artifacts/.
 * Metadata is persisted to database via Prisma.
 */
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { findRepoRoot } from "../../lib/paths";
import { NotFoundError, ConflictError, ValidationError } from "../../core/errors";
import { db } from "../../core/db";

// --- Security Helpers ---

/**
 * Validate artifact ID format to prevent path traversal.
 * Artifact IDs should be like "prov-art-xxxx" where xxxx is alphanumeric.
 */
function validateArtifactId(id: string): void {
  if (!/^prov-art-[a-zA-Z0-9]+$/.test(id)) {
    throw new ValidationError("Invalid artifact ID format");
  }
}

/**
 * Validate and sanitize a filename to prevent directory traversal.
 * Returns the safe full path within the base directory.
 */
function securePath(filename: string, baseDir: string): string {
  // Extract just the filename, removing any path components
  const basename = path.basename(filename);

  // Sanitize: only allow alphanumeric, dots, underscores, hyphens
  const sanitized = basename.replace(/[^a-zA-Z0-9._-]/g, "_");

  // Ensure we have a valid filename
  if (!sanitized || sanitized === "." || sanitized === "..") {
    throw new ValidationError("Invalid filename");
  }

  // Resolve the full path
  const fullPath = path.resolve(baseDir, sanitized);

  // Verify the resolved path is within the base directory
  const resolvedBase = path.resolve(baseDir);
  if (!fullPath.startsWith(resolvedBase + path.sep) && fullPath !== resolvedBase) {
    throw new ValidationError("Invalid filename: path traversal detected");
  }

  return fullPath;
}

// --- Types ---

export type ArtifactStatus = "pending" | "uploaded" | "confirmed" | "expired";

export interface ProvidenceArtifact {
  id: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  sha256: string | null;
  status: ArtifactStatus;
  uploader_id: string;
  upload_url_expires_at: string;
  download_url_expires_at: string | null;
  created_at: string;
  uploaded_at: string | null;
  confirmed_at: string | null;
}

export interface UploadUrlRequest {
  filename: string;
  content_type: string;
  size_bytes: number;
}

export interface UploadUrlResponse {
  upload_url: string;
  artifact_id: string;
  expires_at: string;
}

export interface DownloadUrlResponse {
  download_url: string;
  artifact_id: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  sha256: string | null;
  expires_at: string;
}

// --- Configuration ---

const UPLOAD_URL_EXPIRY_MINUTES = 15;
const DOWNLOAD_URL_EXPIRY_MINUTES = 60;
const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100MB

// --- Storage ---

function getArtifactsBaseDir(): string {
  const root = findRepoRoot();
  return path.join(root, ".cyntra", "providence", "artifacts");
}

function getArtifactDir(artifactId: string): string {
  validateArtifactId(artifactId);
  return path.join(getArtifactsBaseDir(), artifactId);
}

function getArtifactFilePath(artifactId: string, filename: string): string {
  validateArtifactId(artifactId);
  const baseDir = getArtifactDir(artifactId);
  return securePath(filename, baseDir);
}

function ensureArtifactDir(artifactId: string): void {
  validateArtifactId(artifactId);
  const dir = getArtifactDir(artifactId);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}

// --- Database Helpers ---

/**
 * Convert database row to API response format.
 */
function dbRowToArtifact(row: {
  id: string;
  uploaderId: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  status: string;
  sha256: string | null;
  expiresAt: Date | null;
  uploadedAt: Date | null;
  confirmedAt: Date | null;
  createdAt: Date;
}): ProvidenceArtifact {
  return {
    id: row.id,
    filename: row.filename,
    content_type: row.contentType,
    size_bytes: row.sizeBytes,
    sha256: row.sha256,
    status: row.status as ArtifactStatus,
    uploader_id: row.uploaderId,
    upload_url_expires_at: row.expiresAt?.toISOString() ?? new Date().toISOString(),
    download_url_expires_at: null, // Computed on request
    created_at: row.createdAt.toISOString(),
    uploaded_at: row.uploadedAt?.toISOString() ?? null,
    confirmed_at: row.confirmedAt?.toISOString() ?? null,
  };
}

/**
 * Load artifact metadata from database.
 */
async function loadArtifactMeta(artifactId: string): Promise<ProvidenceArtifact | null> {
  validateArtifactId(artifactId);

  if (!db) return null;

  const row = await db.providenceArtifact.findUnique({
    where: { id: artifactId },
  });

  if (!row) return null;

  return dbRowToArtifact(row);
}

/**
 * Save artifact metadata to database.
 */
async function saveArtifactMeta(artifact: ProvidenceArtifact): Promise<void> {
  if (!db) return;

  await db.providenceArtifact.upsert({
    where: { id: artifact.id },
    create: {
      id: artifact.id,
      uploaderId: artifact.uploader_id,
      filename: artifact.filename,
      contentType: artifact.content_type,
      sizeBytes: artifact.size_bytes,
      status: artifact.status,
      sha256: artifact.sha256,
      expiresAt: artifact.upload_url_expires_at ? new Date(artifact.upload_url_expires_at) : null,
      uploadedAt: artifact.uploaded_at ? new Date(artifact.uploaded_at) : null,
      confirmedAt: artifact.confirmed_at ? new Date(artifact.confirmed_at) : null,
    },
    update: {
      uploaderId: artifact.uploader_id,
      filename: artifact.filename,
      contentType: artifact.content_type,
      sizeBytes: artifact.size_bytes,
      status: artifact.status,
      sha256: artifact.sha256,
      expiresAt: artifact.upload_url_expires_at ? new Date(artifact.upload_url_expires_at) : null,
      uploadedAt: artifact.uploaded_at ? new Date(artifact.uploaded_at) : null,
      confirmedAt: artifact.confirmed_at ? new Date(artifact.confirmed_at) : null,
    },
  });
}

/**
 * Delete artifact metadata from database.
 */
async function deleteArtifactMeta(artifactId: string): Promise<void> {
  if (!db) return;

  await db.providenceArtifact.delete({
    where: { id: artifactId },
  });
}

// --- CUID-like ID generation ---

function generateArtifactId(): string {
  const timestamp = Date.now().toString(36);
  const randomPart = Math.random().toString(36).substring(2, 10);
  return `prov-art-${timestamp}${randomPart}`;
}

// --- URL Helpers ---

function getBaseUrl(): string {
  // In production, this would be the actual API URL
  // For local dev, assume localhost:8081
  return process.env.BFF_BASE_URL || "http://localhost:8081";
}

function generateUploadUrl(artifactId: string): string {
  return `${getBaseUrl()}/api/v1/providence/artifacts/${artifactId}/upload`;
}

function generateDownloadUrl(artifactId: string): string {
  return `${getBaseUrl()}/api/v1/providence/artifacts/${artifactId}/download`;
}

// --- Service Implementation ---

export const providenceArtifactsService = {
  /**
   * Request a presigned upload URL for an artifact.
   * Creates an artifact record in "pending" status.
   */
  async requestUploadUrl(
    uploaderId: string,
    request: UploadUrlRequest
  ): Promise<UploadUrlResponse> {
    // Validate file size
    if (request.size_bytes > MAX_FILE_SIZE_BYTES) {
      throw new ValidationError(
        `File size exceeds maximum allowed (${MAX_FILE_SIZE_BYTES} bytes)`,
        { max_size_bytes: MAX_FILE_SIZE_BYTES, requested_size_bytes: request.size_bytes }
      );
    }

    // Validate content type
    const allowedContentTypes = [
      "application/json",
      "application/zip",
      "application/gzip",
      "application/x-tar",
      "text/plain",
      "text/yaml",
      "application/x-yaml",
      "application/octet-stream",
    ];
    if (!allowedContentTypes.some(ct => request.content_type.startsWith(ct.split("/")[0]))) {
      throw new ValidationError(
        "Invalid content type for security artifact",
        { content_type: request.content_type, allowed_prefixes: ["application", "text"] }
      );
    }

    // Sanitize filename - extract basename first to prevent path traversal, then sanitize
    const basename = path.basename(request.filename);
    const sanitizedFilename = basename.replace(/[^a-zA-Z0-9._-]/g, "_");

    // Validate we have a proper filename
    if (!sanitizedFilename || sanitizedFilename === "." || sanitizedFilename === "..") {
      throw new ValidationError("Invalid filename");
    }

    if (sanitizedFilename !== request.filename) {
      console.warn(`[Providence] Sanitized filename: ${request.filename} -> ${sanitizedFilename}`);
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + UPLOAD_URL_EXPIRY_MINUTES * 60 * 1000);
    const artifactId = generateArtifactId();

    const artifact: ProvidenceArtifact = {
      id: artifactId,
      filename: sanitizedFilename,
      content_type: request.content_type,
      size_bytes: request.size_bytes,
      sha256: null,
      status: "pending",
      uploader_id: uploaderId,
      upload_url_expires_at: expiresAt.toISOString(),
      download_url_expires_at: null,
      created_at: now.toISOString(),
      uploaded_at: null,
      confirmed_at: null,
    };

    await saveArtifactMeta(artifact);

    return {
      upload_url: generateUploadUrl(artifactId),
      artifact_id: artifactId,
      expires_at: expiresAt.toISOString(),
    };
  },

  /**
   * Handle direct file upload (for local dev).
   * In production, this would be handled by object storage with presigned URLs.
   */
  async uploadArtifact(
    artifactId: string,
    uploaderId: string,
    fileBuffer: Buffer
  ): Promise<ProvidenceArtifact> {
    const artifact = await loadArtifactMeta(artifactId);
    if (!artifact) {
      throw new NotFoundError("Providence artifact", artifactId);
    }

    // Check ownership
    if (artifact.uploader_id !== uploaderId) {
      throw new ConflictError("You are not the owner of this upload");
    }

    // Check status
    if (artifact.status !== "pending") {
      throw new ConflictError(`Artifact is already in status: ${artifact.status}`);
    }

    // Check expiry
    const now = new Date();
    if (now > new Date(artifact.upload_url_expires_at)) {
      artifact.status = "expired";
      await saveArtifactMeta(artifact);
      throw new ConflictError("Upload URL has expired");
    }

    // Validate size
    if (fileBuffer.length !== artifact.size_bytes) {
      throw new ValidationError(
        `File size mismatch: expected ${artifact.size_bytes} bytes, got ${fileBuffer.length} bytes`
      );
    }

    // Calculate hash
    const sha256 = createHash("sha256").update(fileBuffer).digest("hex");

    // Write file
    const filePath = getArtifactFilePath(artifactId, artifact.filename);
    ensureArtifactDir(artifactId);
    writeFileSync(filePath, fileBuffer);

    // Update metadata
    artifact.sha256 = sha256;
    artifact.status = "uploaded";
    artifact.uploaded_at = now.toISOString();
    await saveArtifactMeta(artifact);

    console.log(`[Providence] Artifact uploaded: ${artifactId} (${artifact.filename}, ${sha256})`);

    return artifact;
  },

  /**
   * Confirm an upload is complete and mark artifact as ready.
   */
  async confirmUpload(artifactId: string, uploaderId: string): Promise<ProvidenceArtifact> {
    const artifact = await loadArtifactMeta(artifactId);
    if (!artifact) {
      throw new NotFoundError("Providence artifact", artifactId);
    }

    // Check ownership
    if (artifact.uploader_id !== uploaderId) {
      throw new ConflictError("You are not the owner of this upload");
    }

    // Check status
    if (artifact.status === "pending") {
      throw new ConflictError("Artifact has not been uploaded yet");
    }
    if (artifact.status === "confirmed") {
      return artifact; // Already confirmed, idempotent
    }
    if (artifact.status === "expired") {
      throw new ConflictError("Upload URL has expired");
    }

    // Verify file exists
    const filePath = getArtifactFilePath(artifactId, artifact.filename);
    if (!existsSync(filePath)) {
      throw new ConflictError("Artifact file not found on storage");
    }

    // Update status
    artifact.status = "confirmed";
    artifact.confirmed_at = new Date().toISOString();
    await saveArtifactMeta(artifact);

    console.log(`[Providence] Artifact confirmed: ${artifactId}`);

    return artifact;
  },

  /**
   * Get a download URL for a confirmed artifact.
   */
  async requestDownloadUrl(artifactId: string): Promise<DownloadUrlResponse> {
    const artifact = await loadArtifactMeta(artifactId);
    if (!artifact) {
      throw new NotFoundError("Providence artifact", artifactId);
    }

    // Only confirmed artifacts can be downloaded
    if (artifact.status !== "confirmed") {
      throw new ConflictError(`Artifact is not available for download (status: ${artifact.status})`);
    }

    // Verify file exists
    const filePath = getArtifactFilePath(artifactId, artifact.filename);
    if (!existsSync(filePath)) {
      throw new ConflictError("Artifact file not found on storage");
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + DOWNLOAD_URL_EXPIRY_MINUTES * 60 * 1000);

    return {
      download_url: generateDownloadUrl(artifactId),
      artifact_id: artifactId,
      filename: artifact.filename,
      content_type: artifact.content_type,
      size_bytes: artifact.size_bytes,
      sha256: artifact.sha256,
      expires_at: expiresAt.toISOString(),
    };
  },

  /**
   * Get artifact file for download.
   * Returns the file buffer and metadata.
   */
  async downloadArtifact(artifactId: string): Promise<{
    buffer: Buffer;
    filename: string;
    content_type: string;
  }> {
    const artifact = await loadArtifactMeta(artifactId);
    if (!artifact) {
      throw new NotFoundError("Providence artifact", artifactId);
    }

    // Only confirmed artifacts can be downloaded
    if (artifact.status !== "confirmed") {
      throw new ConflictError(`Artifact is not available for download (status: ${artifact.status})`);
    }

    const filePath = getArtifactFilePath(artifactId, artifact.filename);
    if (!existsSync(filePath)) {
      throw new ConflictError("Artifact file not found on storage");
    }

    const buffer = readFileSync(filePath);

    return {
      buffer,
      filename: artifact.filename,
      content_type: artifact.content_type,
    };
  },

  /**
   * Get artifact metadata.
   */
  async getArtifact(artifactId: string): Promise<ProvidenceArtifact> {
    const artifact = await loadArtifactMeta(artifactId);
    if (!artifact) {
      throw new NotFoundError("Providence artifact", artifactId);
    }
    return artifact;
  },

  /**
   * Delete an artifact (owner only, before confirmed).
   */
  async deleteArtifact(artifactId: string, uploaderId: string): Promise<void> {
    const artifact = await loadArtifactMeta(artifactId);
    if (!artifact) {
      throw new NotFoundError("Providence artifact", artifactId);
    }

    // Check ownership
    if (artifact.uploader_id !== uploaderId) {
      throw new ConflictError("You are not the owner of this artifact");
    }

    // Cannot delete confirmed artifacts that may be referenced
    if (artifact.status === "confirmed") {
      throw new ConflictError("Cannot delete a confirmed artifact");
    }

    // Delete file if exists
    const filePath = getArtifactFilePath(artifactId, artifact.filename);
    if (existsSync(filePath)) {
      unlinkSync(filePath);
    }

    // Delete from database
    await deleteArtifactMeta(artifactId);

    console.log(`[Providence] Artifact deleted: ${artifactId}`);
  },

  /**
   * Validate that an artifact exists and is confirmed (for listing creation).
   */
  async validateArtifactForListing(artifactId: string): Promise<{ sha256: string; size_bytes: number }> {
    const artifact = await loadArtifactMeta(artifactId);
    if (!artifact) {
      throw new NotFoundError("Providence artifact", artifactId);
    }

    if (artifact.status !== "confirmed") {
      throw new ConflictError(
        `Artifact must be confirmed before attaching to listing (current status: ${artifact.status})`
      );
    }

    if (!artifact.sha256) {
      throw new ConflictError("Artifact hash not available");
    }

    return {
      sha256: artifact.sha256,
      size_bytes: artifact.size_bytes,
    };
  },

  /**
   * List artifacts by uploader ID.
   */
  async listByUploader(uploaderId: string): Promise<ProvidenceArtifact[]> {
    if (!db) return [];

    const rows = await db.providenceArtifact.findMany({
      where: { uploaderId },
      orderBy: { createdAt: "desc" },
    });

    return rows.map(dbRowToArtifact);
  },
};
