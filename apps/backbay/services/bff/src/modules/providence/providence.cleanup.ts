/**
 * Providence Cleanup Service
 *
 * Handles cleanup of expired artifacts and orphaned files.
 */
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { findRepoRoot } from "../../lib/paths";
import { db } from "../../core/db";

// --- Storage Paths ---

function getArtifactsBaseDir(): string {
  const root = findRepoRoot();
  return path.join(root, ".cyntra", "providence", "artifacts");
}

// --- Types ---

export interface CleanupResult {
  expiredArtifacts: number;
  orphanedFiles: number;
  bytesReclaimed: number;
  errors: string[];
}

// --- Cleanup Functions ---

/**
 * Clean up expired pending/uploaded artifacts.
 *
 * Artifacts that were never confirmed after their upload URL expired
 * should be deleted from both database and filesystem.
 */
export async function cleanupExpiredArtifacts(): Promise<CleanupResult> {
  const result: CleanupResult = {
    expiredArtifacts: 0,
    orphanedFiles: 0,
    bytesReclaimed: 0,
    errors: [],
  };

  if (!db) {
    result.errors.push("Database not available");
    return result;
  }

  const now = new Date();

  try {
    // Find expired pending/uploaded artifacts
    const expired = await db.providenceArtifact.findMany({
      where: {
        status: { in: ["pending", "uploaded"] },
        expiresAt: { lt: now },
      },
    });

    for (const artifact of expired) {
      try {
        // Delete files from filesystem
        const artifactDir = path.join(getArtifactsBaseDir(), artifact.id);
        try {
          if (existsSync(artifactDir)) {
            const stats = statSync(artifactDir);
            if (stats.isDirectory()) {
              result.bytesReclaimed += artifact.sizeBytes || 0;
              rmSync(artifactDir, { recursive: true, force: true });
            }
          }
        } catch (e) {
          // Directory might not exist or have permission issues
          result.errors.push(`Failed to delete directory ${artifactDir}: ${e}`);
        }

        // Delete from database
        await db.providenceArtifact.delete({
          where: { id: artifact.id },
        });

        result.expiredArtifacts++;
        console.log(`[Providence Cleanup] Deleted expired artifact: ${artifact.id}`);
      } catch (e) {
        result.errors.push(`Failed to clean artifact ${artifact.id}: ${e}`);
      }
    }
  } catch (e) {
    result.errors.push(`Query failed: ${e}`);
  }

  return result;
}

/**
 * Find and clean orphaned artifact directories.
 *
 * These are directories in the artifacts folder that don't have
 * a corresponding database record.
 */
export async function cleanupOrphanedFiles(): Promise<CleanupResult> {
  const result: CleanupResult = {
    expiredArtifacts: 0,
    orphanedFiles: 0,
    bytesReclaimed: 0,
    errors: [],
  };

  if (!db) {
    result.errors.push("Database not available");
    return result;
  }

  const baseDir = getArtifactsBaseDir();

  try {
    if (!existsSync(baseDir)) {
      // Base directory doesn't exist yet, nothing to clean
      return result;
    }

    const dirs = readdirSync(baseDir);

    for (const dir of dirs) {
      // Skip if doesn't match artifact ID format
      if (!dir.startsWith("prov-art-")) continue;

      // Check if exists in database
      const exists = await db.providenceArtifact.findUnique({
        where: { id: dir },
        select: { id: true },
      });

      if (!exists) {
        try {
          const artifactDir = path.join(baseDir, dir);

          // Get size before deletion
          if (existsSync(artifactDir)) {
            const files = readdirSync(artifactDir);
            for (const file of files) {
              try {
                const stat = statSync(path.join(artifactDir, file));
                result.bytesReclaimed += stat.size;
              } catch {
                // Ignore stat errors
              }
            }

            rmSync(artifactDir, { recursive: true, force: true });
            result.orphanedFiles++;
            console.log(`[Providence Cleanup] Deleted orphaned directory: ${dir}`);
          }
        } catch (e) {
          result.errors.push(`Failed to clean orphan ${dir}: ${e}`);
        }
      }
    }
  } catch (e) {
    const nodeErr = e as NodeJS.ErrnoException;
    if (nodeErr.code !== "ENOENT") {
      result.errors.push(`Failed to read artifacts dir: ${e}`);
    }
  }

  return result;
}

/**
 * Run all cleanup tasks.
 */
export async function runCleanup(): Promise<CleanupResult> {
  console.log("[Providence Cleanup] Starting cleanup...");

  const expiredResult = await cleanupExpiredArtifacts();
  const orphanedResult = await cleanupOrphanedFiles();

  const combined: CleanupResult = {
    expiredArtifacts: expiredResult.expiredArtifacts,
    orphanedFiles: orphanedResult.orphanedFiles,
    bytesReclaimed: expiredResult.bytesReclaimed + orphanedResult.bytesReclaimed,
    errors: [...expiredResult.errors, ...orphanedResult.errors],
  };

  console.log(
    `[Providence Cleanup] Complete: ${combined.expiredArtifacts} expired, ${combined.orphanedFiles} orphaned, ${combined.bytesReclaimed} bytes reclaimed`
  );

  if (combined.errors.length > 0) {
    console.warn(`[Providence Cleanup] Errors: ${combined.errors.join(", ")}`);
  }

  return combined;
}
