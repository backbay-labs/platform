import { db } from "../../core/db";
import { randomUUID } from "crypto";
import { Prisma } from "../../generated/prisma/client";

export type ArtifactType =
  | "image"
  | "texture"
  | "sprite_sheet"
  | "audio"
  | "stem"
  | "loop"
  | "track"
  | "document"
  | "script"
  | "outline"
  | "component"
  | "module"
  | "design_token";

export type CreatorType = "human" | "agent";

function toNullableJson(
  value: Record<string, unknown> | null | undefined
): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | undefined {
  if (value === undefined) return undefined;
  if (value === null) return Prisma.JsonNull;
  return value as Prisma.InputJsonValue;
}

export interface Artifact {
  id: string;
  project_id: string;
  name: string;
  type: ArtifactType;
  mime_type: string;
  storage_uri: string;
  size_bytes: number;
  sha256: string;
  version: number;
  parent_id: string | null;
  creator_type: CreatorType;
  creator_id: string;
  creator_name: string;
  run_id: string | null;
  mintable: boolean;
  minted_listing_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface ArtifactProvenance {
  artifact_id: string;
  created_by: {
    type: CreatorType;
    id: string;
    name: string;
  };
  run_id: string | null;
  lineage: ProvenanceEntry[];
  attestations: AttestationRef[];
}

export interface ProvenanceEntry {
  run_id: string;
  receipt_hash: string;
  toolchain: string;
  timestamp: string;
  action: "create" | "refine" | "transform" | "combine";
  input_artifact_ids: string[];
  agent: {
    id: string;
    name: string;
    provider: string;
  };
}

export interface AttestationRef {
  type: string;
  uid: string;
  timestamp: string;
}

export interface CreateArtifactInput {
  project_id: string;
  name: string;
  type: ArtifactType;
  mime_type: string;
  storage_uri: string;
  size_bytes: number;
  sha256: string;
  creator_type?: CreatorType;
  creator_id?: string;
  creator_name?: string;
  run_id?: string | null;
  parent_id?: string | null;
  mintable?: boolean;
  metadata?: Record<string, unknown>;
}

export interface UpdateArtifactInput {
  name?: string;
  mintable?: boolean;
  metadata?: Record<string, unknown>;
}

function toIso(date: Date): string {
  return date.toISOString();
}

const memoryArtifacts = new Map<string, Artifact>();

export const artifactsRepository = {
  async listArtifacts(params: {
    project_id: string;
    type?: ArtifactType;
    mintable?: boolean;
    limit: number;
    offset: number;
  }): Promise<Artifact[]> {
    if (!db) {
      return Array.from(memoryArtifacts.values())
        .filter((a) => a.project_id === params.project_id)
        .filter((a) => (params.type ? a.type === params.type : true))
        .filter((a) => (params.mintable !== undefined ? a.mintable === params.mintable : true))
        .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
        .slice(params.offset, params.offset + params.limit);
    }

    const rows = await db.artifact.findMany({
      where: {
        projectId: params.project_id,
        ...(params.type ? { type: params.type } : {}),
        ...(params.mintable !== undefined ? { mintable: params.mintable } : {}),
      },
      orderBy: { updatedAt: "desc" },
      skip: params.offset,
      take: params.limit,
    });

    return rows.map((row) => ({
      id: row.id,
      project_id: row.projectId,
      name: row.name,
      type: row.type,
      mime_type: row.mimeType,
      storage_uri: row.storageUri,
      size_bytes: Number(row.sizeBytes),
      sha256: row.sha256,
      version: row.version,
      parent_id: row.parentId,
      creator_type: row.creatorType,
      creator_id: row.creatorId,
      creator_name: row.creatorName,
      run_id: row.runId,
      mintable: row.mintable,
      minted_listing_id: row.mintedListingId,
      metadata: row.metadata as Record<string, unknown> | null,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    }));
  },

  async listArtifactsByRun(run_id: string): Promise<Artifact[]> {
    if (!db) {
      return Array.from(memoryArtifacts.values())
        .filter((a) => a.run_id === run_id)
        .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
    }

    const rows = await db.artifact.findMany({
      where: { runId: run_id },
      orderBy: { updatedAt: "desc" },
    });

    return rows.map((row) => ({
      id: row.id,
      project_id: row.projectId,
      name: row.name,
      type: row.type,
      mime_type: row.mimeType,
      storage_uri: row.storageUri,
      size_bytes: Number(row.sizeBytes),
      sha256: row.sha256,
      version: row.version,
      parent_id: row.parentId,
      creator_type: row.creatorType,
      creator_id: row.creatorId,
      creator_name: row.creatorName,
      run_id: row.runId,
      mintable: row.mintable,
      minted_listing_id: row.mintedListingId,
      metadata: row.metadata as Record<string, unknown> | null,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    }));
  },

  async getArtifact(id: string): Promise<Artifact | null> {
    if (!db) {
      return memoryArtifacts.get(id) ?? null;
    }

    const row = await db.artifact.findUnique({
      where: { id },
    });

    if (!row) return null;

    return {
      id: row.id,
      project_id: row.projectId,
      name: row.name,
      type: row.type,
      mime_type: row.mimeType,
      storage_uri: row.storageUri,
      size_bytes: Number(row.sizeBytes),
      sha256: row.sha256,
      version: row.version,
      parent_id: row.parentId,
      creator_type: row.creatorType,
      creator_id: row.creatorId,
      creator_name: row.creatorName,
      run_id: row.runId,
      mintable: row.mintable,
      minted_listing_id: row.mintedListingId,
      metadata: row.metadata as Record<string, unknown> | null,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    };
  },

  async createArtifact(input: CreateArtifactInput): Promise<Artifact> {
    const id = randomUUID();
    const now = new Date();

    // Determine version based on parent
    let version = 1;
    if (input.parent_id) {
      const parent = await this.getArtifact(input.parent_id);
      if (parent) {
        version = parent.version + 1;
      }
    }

    if (!db) {
      const artifact: Artifact = {
        id,
        project_id: input.project_id,
        name: input.name,
        type: input.type,
        mime_type: input.mime_type,
        storage_uri: input.storage_uri,
        size_bytes: input.size_bytes,
        sha256: input.sha256,
        version,
        parent_id: input.parent_id ?? null,
        creator_type: input.creator_type ?? "human",
        creator_id: input.creator_id ?? "unknown",
        creator_name: input.creator_name ?? "Unknown",
        run_id: input.run_id ?? null,
        mintable: input.mintable ?? true,
        minted_listing_id: null,
        metadata: input.metadata ?? null,
        created_at: toIso(now),
        updated_at: toIso(now),
      };
      memoryArtifacts.set(id, artifact);
      return artifact;
    }

    const row = await db.artifact.create({
      data: {
        id,
        projectId: input.project_id,
        name: input.name,
        type: input.type,
        mimeType: input.mime_type,
        storageUri: input.storage_uri,
        sizeBytes: BigInt(input.size_bytes),
        sha256: input.sha256,
        version,
        parentId: input.parent_id ?? null,
        creatorType: input.creator_type ?? "human",
        creatorId: input.creator_id ?? "unknown",
        creatorName: input.creator_name ?? "Unknown",
        runId: input.run_id ?? null,
        mintable: input.mintable ?? true,
        metadata: toNullableJson(input.metadata ?? null),
      },
    });

    return {
      id: row.id,
      project_id: row.projectId,
      name: row.name,
      type: row.type,
      mime_type: row.mimeType,
      storage_uri: row.storageUri,
      size_bytes: Number(row.sizeBytes),
      sha256: row.sha256,
      version: row.version,
      parent_id: row.parentId,
      creator_type: row.creatorType,
      creator_id: row.creatorId,
      creator_name: row.creatorName,
      run_id: row.runId,
      mintable: row.mintable,
      minted_listing_id: row.mintedListingId,
      metadata: row.metadata as Record<string, unknown> | null,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    };
  },

  async updateArtifact(id: string, input: UpdateArtifactInput): Promise<Artifact | null> {
    if (!db) {
      const current = memoryArtifacts.get(id);
      if (!current) return null;

      const updated: Artifact = {
        ...current,
        name: input.name ?? current.name,
        mintable: input.mintable ?? current.mintable,
        metadata: input.metadata !== undefined ? input.metadata : current.metadata,
        updated_at: toIso(new Date()),
      };
      memoryArtifacts.set(id, updated);
      return updated;
    }

    const row = await db.artifact.update({
      where: { id },
      data: {
        name: input.name,
        mintable: input.mintable,
        metadata: toNullableJson(input.metadata),
      },
    });

    return {
      id: row.id,
      project_id: row.projectId,
      name: row.name,
      type: row.type,
      mime_type: row.mimeType,
      storage_uri: row.storageUri,
      size_bytes: Number(row.sizeBytes),
      sha256: row.sha256,
      version: row.version,
      parent_id: row.parentId,
      creator_type: row.creatorType,
      creator_id: row.creatorId,
      creator_name: row.creatorName,
      run_id: row.runId,
      mintable: row.mintable,
      minted_listing_id: row.mintedListingId,
      metadata: row.metadata as Record<string, unknown> | null,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    };
  },

  async deleteArtifact(id: string): Promise<boolean> {
    if (!db) {
      const existed = memoryArtifacts.has(id);
      memoryArtifacts.delete(id);
      return existed;
    }

    try {
      await db.artifact.delete({ where: { id } });
      return true;
    } catch {
      return false;
    }
  },

  async getProjectId(artifactId: string): Promise<string | null> {
    if (!db) {
      const artifact = memoryArtifacts.get(artifactId);
      return artifact?.project_id ?? null;
    }

    const row = await db.artifact.findUnique({
      where: { id: artifactId },
      select: { projectId: true },
    });

    return row?.projectId ?? null;
  },

  async setMintedListing(artifactId: string, listingId: string): Promise<void> {
    if (!db) {
      const artifact = memoryArtifacts.get(artifactId);
      if (artifact) {
        artifact.minted_listing_id = listingId;
        artifact.mintable = false;
      }
      return;
    }

    await db.artifact.update({
      where: { id: artifactId },
      data: { mintedListingId: listingId, mintable: false },
    });
  },

  async getVersionHistory(artifactId: string): Promise<Artifact[]> {
    const artifact = await this.getArtifact(artifactId);
    if (!artifact) return [];

    const history: Artifact[] = [artifact];

    // Walk back through parent chain
    let currentId = artifact.parent_id;
    while (currentId) {
      const parent = await this.getArtifact(currentId);
      if (!parent) break;
      history.push(parent);
      currentId = parent.parent_id;
    }

    return history.reverse(); // Oldest first
  },

  async getProvenance(artifactId: string): Promise<ArtifactProvenance | null> {
    const artifact = await this.getArtifact(artifactId);
    if (!artifact) return null;

    // Build provenance from run history
    const lineage: ProvenanceEntry[] = [];

    // Get version history to build lineage
    const history = await this.getVersionHistory(artifactId);
    for (const version of history) {
      if (version.run_id) {
        // In a real implementation, this would fetch run details
        lineage.push({
          run_id: version.run_id,
          receipt_hash: `0x${version.sha256.slice(0, 40)}`, // Placeholder
          toolchain: "unknown", // Would come from run data
          timestamp: version.created_at,
          action: version.parent_id ? "refine" : "create",
          input_artifact_ids: version.parent_id ? [version.parent_id] : [],
          agent: {
            id: version.creator_id,
            name: version.creator_name,
            provider: "unknown",
          },
        });
      }
    }

    return {
      artifact_id: artifactId,
      created_by: {
        type: artifact.creator_type,
        id: artifact.creator_id,
        name: artifact.creator_name,
      },
      run_id: artifact.run_id,
      lineage,
      attestations: [], // Would be populated from listing data
    };
  },
};
