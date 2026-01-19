/**
 * Cyntra upload routes.
 * Handles file upload URL generation and completion for storage integration.
 */
import { Elysia, t } from "elysia";
import { requireAuth } from "../../core/auth";
import { success } from "../../core/types";
import {
  generateUploadUrl,
  getPublicUrl,
  isStorageConfigured,
  STORAGE_BUCKETS,
  type StorageBucket,
} from "../../core/storage";
import { cyntraRepository } from "./cyntra.repository";

// ─────────────────────────────────────────────────────────────
// Schema definitions
// ─────────────────────────────────────────────────────────────

const UploadUrlRequestSchema = t.Object({
  bucket: t.String({ description: "Target storage bucket" }),
  filename: t.String({ description: "Original filename" }),
  contentType: t.Optional(t.String({ description: "MIME type of file" })),
  projectId: t.Optional(t.String({ description: "Project to associate upload with" })),
});

const UploadCompleteRequestSchema = t.Object({
  bucket: t.String({ description: "Bucket file was uploaded to" }),
  path: t.String({ description: "Path within bucket" }),
  assetMetadata: t.Optional(
    t.Object({
      name: t.String({ description: "Asset display name" }),
      slug: t.String({ description: "URL-friendly identifier" }),
      worldId: t.Optional(t.String()),
      category: t.Optional(t.String()),
      tags: t.Optional(t.Array(t.String())),
    })
  ),
});

// ─────────────────────────────────────────────────────────────
// Upload routes
// ─────────────────────────────────────────────────────────────

export const cyntraUploadRoutes = new Elysia({
  name: "cyntra-upload-routes",
  prefix: "/cyntra/upload",
})
  .use(requireAuth)

  // Check storage status
  .get(
    "/status",
    async () => {
      return success({
        configured: isStorageConfigured(),
        buckets: STORAGE_BUCKETS,
      });
    },
    {
      detail: {
        tags: ["cyntra-upload"],
        summary: "Storage status",
        description: "Check if storage is configured and list available buckets",
      },
    }
  )

  // Generate signed upload URL
  .post(
    "/url",
    async ({ body, user }) => {
      const { bucket, filename, contentType, projectId } = body;

      // Validate bucket
      if (!STORAGE_BUCKETS.includes(bucket as StorageBucket)) {
        throw new Error(
          `Invalid bucket: ${bucket}. Allowed: ${STORAGE_BUCKETS.join(", ")}`
        );
      }

      // Verify project access if provided
      if (projectId) {
        const hasAccess = await cyntraRepository.checkProjectAccess(
          projectId,
          user.id,
          "editor"
        );
        if (!hasAccess) {
          throw new Error("No access to project");
        }
      }

      // Generate path with user/project namespace
      const timestamp = Date.now();
      const path = projectId
        ? `${projectId}/${user.id}/${timestamp}_${filename}`
        : `${user.id}/${timestamp}_${filename}`;

      const signedUrl = await generateUploadUrl(bucket as StorageBucket, path);

      return success({
        url: signedUrl.url,
        path: signedUrl.path,
        bucket: signedUrl.bucket,
        expiresAt: signedUrl.expiresAt,
      });
    },
    {
      body: UploadUrlRequestSchema,
      detail: {
        tags: ["cyntra-upload"],
        summary: "Get upload URL",
        description: "Generate a signed URL for uploading a file to storage",
      },
    }
  )

  // Complete upload and register metadata
  .post(
    "/complete",
    async ({ body, user }) => {
      const { bucket, path, assetMetadata } = body;

      // Validate bucket
      if (!STORAGE_BUCKETS.includes(bucket as StorageBucket)) {
        throw new Error(`Invalid bucket: ${bucket}`);
      }

      // Get public URL
      const publicUrl = getPublicUrl(bucket as StorageBucket, path);

      // If asset metadata provided, create/update FabAsset
      if (assetMetadata) {
        try {
          await cyntraRepository.upsertAsset({
            name: assetMetadata.name,
            slug: assetMetadata.slug,
            glbUrl: publicUrl,
            uploaderId: user.id,
            worldId: assetMetadata.worldId,
            category: assetMetadata.category,
            tags: assetMetadata.tags,
          });
        } catch (err) {
          // Log but don't fail - file is uploaded, metadata is secondary
          console.error("Failed to register asset metadata:", err);
        }
      }

      return success({
        publicUrl,
        bucket,
        path,
      });
    },
    {
      body: UploadCompleteRequestSchema,
      detail: {
        tags: ["cyntra-upload"],
        summary: "Complete upload",
        description:
          "Notify that upload is complete and optionally register asset metadata",
      },
    }
  );
