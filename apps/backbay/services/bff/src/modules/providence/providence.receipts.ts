/**
 * Providence Receipt Storage with Merkle Tree
 *
 * Implements append-only storage for MVA receipts with Merkle tree overlay
 * for transparency log proofs. Receipts are persisted to PostgreSQL via Prisma,
 * while the Merkle tree is computed in-memory and rebuilt on startup.
 *
 * The Merkle tree is an incremental binary tree where:
 * - Leaves are SHA-256 hashes of receipt canonical JSON
 * - Internal nodes are SHA-256(left || right)
 * - Proofs are paths from leaf to root
 */
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils";
import type { MinimumViableReceipt } from "./providence.dto";
import { db } from "../../core/db";

// --- Types ---

/**
 * Stored receipt entry with Merkle metadata.
 */
export interface StoredReceipt {
  /** The complete receipt */
  receipt: MinimumViableReceipt;
  /** SHA-256 hash of canonical receipt JSON */
  receipt_hash: string;
  /** Canonical JSON representation */
  canonical_json: string;
  /** Position in the Merkle tree (0-indexed) */
  merkle_sequence: number;
  /** Merkle root at time of inclusion */
  merkle_root: string;
  /** Timestamp when stored */
  stored_at: string;
}

/**
 * Merkle proof for receipt inclusion.
 */
export interface MerkleProof {
  /** Hash of the receipt (leaf) */
  leaf_hash: string;
  /** Position of the leaf (0-indexed) */
  leaf_index: number;
  /** Sibling hashes from leaf to root */
  siblings: MerkleProofSibling[];
  /** Merkle root */
  root: string;
  /** Total number of leaves when proof was generated */
  tree_size: number;
}

/**
 * Sibling in a Merkle proof path.
 */
export interface MerkleProofSibling {
  /** Hash of the sibling node */
  hash: string;
  /** Position: 'left' means sibling is to the left, 'right' means to the right */
  position: "left" | "right";
}

/**
 * Receipt with its Merkle proof.
 */
export interface ReceiptWithProof {
  receipt: MinimumViableReceipt;
  receipt_hash: string;
  merkle_proof: MerkleProof;
}

// --- Utility Functions ---

/**
 * Compute SHA-256 hash of data and return as hex string.
 */
function computeHash(data: Uint8Array): string {
  return bytesToHex(sha256(data));
}

/**
 * Compute SHA-256 hash of two concatenated hashes.
 */
function hashPair(left: string, right: string): string {
  const leftBytes = hexToBytes(left);
  const rightBytes = hexToBytes(right);
  const combined = new Uint8Array(leftBytes.length + rightBytes.length);
  combined.set(leftBytes, 0);
  combined.set(rightBytes, leftBytes.length);
  return computeHash(combined);
}

/**
 * Convert object to canonical JSON (sorted keys, no whitespace).
 */
function toCanonicalJson(obj: Record<string, unknown>): string {
  return JSON.stringify(obj, Object.keys(obj).sort());
}

// --- Incremental Merkle Tree ---

/**
 * Incremental Merkle Tree implementation.
 *
 * This implementation maintains the tree incrementally as leaves are added,
 * storing only the necessary intermediate hashes to compute the root and proofs.
 */
class IncrementalMerkleTree {
  /**
   * All leaf hashes in order.
   */
  private leaves: string[] = [];

  /**
   * Cached internal nodes by level and index.
   * Level 0 = leaves, level 1 = first internal level, etc.
   * cache[level][index] = hash
   */
  private cache: Map<number, Map<number, string>> = new Map();

  /**
   * Current Merkle root (null if tree is empty).
   */
  private root: string | null = null;

  /**
   * Add a leaf to the tree and update the root.
   */
  addLeaf(leafHash: string): { sequence: number; root: string } {
    const sequence = this.leaves.length;
    this.leaves.push(leafHash);

    // Update cache level 0
    if (!this.cache.has(0)) {
      this.cache.set(0, new Map());
    }
    this.cache.get(0)!.set(sequence, leafHash);

    // Recompute affected nodes up the tree
    this.updatePath(sequence);

    // Compute new root
    this.root = this.computeRoot();

    return { sequence, root: this.root };
  }

  /**
   * Get the current root hash.
   */
  getRoot(): string | null {
    return this.root;
  }

  /**
   * Get the total number of leaves.
   */
  getSize(): number {
    return this.leaves.length;
  }

  /**
   * Generate a Merkle proof for a leaf at the given index.
   */
  getProof(leafIndex: number): MerkleProof | null {
    if (leafIndex < 0 || leafIndex >= this.leaves.length) {
      return null;
    }

    if (this.leaves.length === 0) {
      return null;
    }

    const leafHash = this.leaves[leafIndex];
    const siblings: MerkleProofSibling[] = [];

    // Walk up the tree collecting siblings
    let currentIndex = leafIndex;
    let level = 0;
    let levelSize = this.leaves.length;

    while (levelSize > 1) {
      const isRight = currentIndex % 2 === 1;
      const siblingIndex = isRight ? currentIndex - 1 : currentIndex + 1;

      if (siblingIndex < levelSize) {
        const siblingHash = this.getNodeHash(level, siblingIndex);
        if (siblingHash) {
          siblings.push({
            hash: siblingHash,
            position: isRight ? "left" : "right",
          });
        }
      } else {
        // Odd number of nodes - no sibling, this node is promoted
        // Add a placeholder for the missing sibling (duplicate self)
        const selfHash = this.getNodeHash(level, currentIndex);
        if (selfHash) {
          siblings.push({
            hash: selfHash,
            position: "right",
          });
        }
      }

      currentIndex = Math.floor(currentIndex / 2);
      levelSize = Math.ceil(levelSize / 2);
      level++;
    }

    return {
      leaf_hash: leafHash,
      leaf_index: leafIndex,
      siblings,
      root: this.root!,
      tree_size: this.leaves.length,
    };
  }

  /**
   * Verify a Merkle proof.
   */
  static verifyProof(proof: MerkleProof): boolean {
    let currentHash = proof.leaf_hash;

    for (const sibling of proof.siblings) {
      if (sibling.position === "left") {
        currentHash = hashPair(sibling.hash, currentHash);
      } else {
        currentHash = hashPair(currentHash, sibling.hash);
      }
    }

    return currentHash === proof.root;
  }

  /**
   * Update the path from a leaf to the root after inserting a new leaf.
   */
  private updatePath(leafIndex: number): void {
    let currentIndex = leafIndex;
    let level = 0;
    let levelSize = this.leaves.length;

    while (levelSize > 1) {
      const parentIndex = Math.floor(currentIndex / 2);
      const leftChildIndex = parentIndex * 2;
      const rightChildIndex = leftChildIndex + 1;

      const leftHash = this.getNodeHash(level, leftChildIndex);
      const rightHash =
        rightChildIndex < levelSize
          ? this.getNodeHash(level, rightChildIndex)
          : leftHash; // Duplicate for odd trees

      if (leftHash && rightHash) {
        const parentHash = hashPair(leftHash, rightHash);

        if (!this.cache.has(level + 1)) {
          this.cache.set(level + 1, new Map());
        }
        this.cache.get(level + 1)!.set(parentIndex, parentHash);
      }

      currentIndex = parentIndex;
      levelSize = Math.ceil(levelSize / 2);
      level++;
    }
  }

  /**
   * Compute the root hash of the tree.
   */
  private computeRoot(): string {
    if (this.leaves.length === 0) {
      // Empty tree - return hash of empty string
      return computeHash(new Uint8Array(0));
    }

    if (this.leaves.length === 1) {
      return this.leaves[0];
    }

    // Find the top-level hash
    let levelSize = this.leaves.length;
    let level = 0;

    while (levelSize > 1) {
      levelSize = Math.ceil(levelSize / 2);
      level++;
    }

    // The root is at the highest level, index 0
    return this.getNodeHash(level, 0) || this.leaves[0];
  }

  /**
   * Get the hash of a node at a given level and index.
   */
  private getNodeHash(level: number, index: number): string | null {
    if (level === 0) {
      return this.leaves[index] || null;
    }

    const levelCache = this.cache.get(level);
    if (levelCache && levelCache.has(index)) {
      return levelCache.get(index)!;
    }

    // Compute on the fly if not cached
    const leftChildIndex = index * 2;
    const rightChildIndex = leftChildIndex + 1;

    const leftHash = this.getNodeHash(level - 1, leftChildIndex);
    if (!leftHash) return null;

    const rightHash = this.getNodeHash(level - 1, rightChildIndex) || leftHash;

    return hashPair(leftHash, rightHash);
  }

  /**
   * Reset the tree state (used during rebuild).
   */
  reset(): void {
    this.leaves = [];
    this.cache = new Map();
    this.root = null;
  }
}

// --- Receipt Repository ---

/**
 * Receipt repository with Prisma persistence and in-memory Merkle tree.
 *
 * Receipts are persisted to PostgreSQL for durability. The Merkle tree
 * is computed in-memory and rebuilt from persisted receipts on startup.
 */
class ReceiptRepository {
  /**
   * In-memory cache of receipts indexed by hash (for fast lookups).
   */
  private receiptsByHash: Map<string, StoredReceipt> = new Map();

  /**
   * The Merkle tree overlay (computed in-memory).
   */
  private merkleTree: IncrementalMerkleTree = new IncrementalMerkleTree();

  /**
   * Whether the repository has been initialized from database.
   */
  private initialized = false;

  /**
   * Rebuild the Merkle tree from persisted receipts.
   * Should be called on server startup.
   */
  async rebuildMerkleTree(): Promise<void> {
    if (!db) {
      console.warn("[Providence] No database configured, using in-memory storage only");
      this.initialized = true;
      return;
    }

    // Reset in-memory state
    this.merkleTree.reset();
    this.receiptsByHash.clear();

    // Load all receipts ordered by merkle_sequence
    const receipts = await db.providenceReceipt.findMany({
      orderBy: { merkleSequence: "asc" },
      include: {
        listing: true,
        signerNode: true,
      },
    });

    // Rebuild the in-memory tree
    for (const dbReceipt of receipts) {
      // Reconstruct the MinimumViableReceipt from DB fields
      const receipt: MinimumViableReceipt = {
        version: "1.0",
        type: "providence_listing",
        receipt_id: dbReceipt.id,
        signer_node_id: dbReceipt.signerNodeId,
        signer_public_key: dbReceipt.signerNode?.publicKey?.replace(/^0x/, "") ?? "",
        artifact_hash: dbReceipt.artifactHash.replace(/^0x/, ""),
        artifact_name: dbReceipt.listing?.name ?? "",
        artifact_size: 0, // Not stored in DB schema
        signed_at: dbReceipt.signedAt.toISOString(),
        signature: dbReceipt.signature.replace(/^0x/, ""),
        metadata_hash: dbReceipt.metadataHash?.replace(/^0x/, ""),
      };

      // Add leaf to tree
      const receiptHash = dbReceipt.receiptHash.replace(/^0x/, "");
      this.merkleTree.addLeaf(receiptHash);

      // Cache in memory
      const storedReceipt: StoredReceipt = {
        receipt,
        receipt_hash: receiptHash,
        canonical_json: toCanonicalJson(receipt as unknown as Record<string, unknown>),
        merkle_sequence: dbReceipt.merkleSequence,
        merkle_root: dbReceipt.merkleRoot?.replace(/^0x/, "") ?? this.merkleTree.getRoot() ?? "",
        stored_at: dbReceipt.createdAt.toISOString(),
      };

      this.receiptsByHash.set(receiptHash, storedReceipt);
    }

    console.log(`[Providence] Rebuilt Merkle tree with ${receipts.length} receipts`);
    this.initialized = true;
  }

  /**
   * Add a receipt to storage and update the Merkle tree.
   *
   * @returns The stored receipt with Merkle metadata
   * @throws If receipt_hash already exists (append-only, no updates)
   */
  async addReceipt(
    receipt: MinimumViableReceipt,
    providedReceiptHash?: string
  ): Promise<StoredReceipt> {
    // Compute canonical JSON and hash
    const canonicalJson = toCanonicalJson(
      receipt as unknown as Record<string, unknown>
    );
    const receiptHash =
      providedReceiptHash ||
      computeHash(new TextEncoder().encode(canonicalJson));

    // Check for duplicates (append-only constraint)
    if (this.receiptsByHash.has(receiptHash)) {
      throw new Error(`Receipt with hash ${receiptHash} already exists`);
    }

    // Add to Merkle tree
    const { sequence, root } = this.merkleTree.addLeaf(receiptHash);

    // Create stored receipt entry
    const storedReceipt: StoredReceipt = {
      receipt,
      receipt_hash: receiptHash,
      canonical_json: canonicalJson,
      merkle_sequence: sequence,
      merkle_root: root,
      stored_at: new Date().toISOString(),
    };

    // Persist to database if available
    if (db) {
      try {
        await db.providenceReceipt.create({
          data: {
            id: receipt.receipt_id,
            receiptHash: `0x${receiptHash}`,
            listingId: receipt.receipt_id, // Assuming receipt_id links to listing
            signerNodeId: receipt.signer_node_id,
            artifactHash: `0x${receipt.artifact_hash}`,
            metadataHash: receipt.metadata_hash ? `0x${receipt.metadata_hash}` : "",
            signature: `0x${receipt.signature}`,
            signedAt: new Date(receipt.signed_at),
            merkleSequence: sequence,
            merkleRoot: `0x${root}`,
          },
        });
      } catch (error) {
        // Rollback in-memory state on DB error
        // Note: The tree doesn't support removal, so we'd need to rebuild
        // For now, just throw the error
        throw new Error(`Failed to persist receipt: ${error}`);
      }
    }

    // Store in memory cache
    this.receiptsByHash.set(receiptHash, storedReceipt);

    return storedReceipt;
  }

  /**
   * Get a receipt by its hash.
   */
  async getReceipt(receiptHash: string): Promise<StoredReceipt | null> {
    // Check in-memory cache first
    const cached = this.receiptsByHash.get(receiptHash);
    if (cached) {
      return cached;
    }

    // Query database if not in cache
    if (!db) {
      return null;
    }

    const dbReceipt = await db.providenceReceipt.findUnique({
      where: { receiptHash: `0x${receiptHash}` },
      include: {
        listing: true,
        signerNode: true,
      },
    });

    if (!dbReceipt) {
      return null;
    }

    // Reconstruct stored receipt
    const receipt: MinimumViableReceipt = {
      version: "1.0",
      type: "providence_listing",
      receipt_id: dbReceipt.id,
      signer_node_id: dbReceipt.signerNodeId,
      signer_public_key: dbReceipt.signerNode?.publicKey?.replace(/^0x/, "") ?? "",
      artifact_hash: dbReceipt.artifactHash.replace(/^0x/, ""),
      artifact_name: dbReceipt.listing?.name ?? "",
      artifact_size: 0,
      signed_at: dbReceipt.signedAt.toISOString(),
      signature: dbReceipt.signature.replace(/^0x/, ""),
      metadata_hash: dbReceipt.metadataHash?.replace(/^0x/, ""),
    };

    const storedReceipt: StoredReceipt = {
      receipt,
      receipt_hash: receiptHash,
      canonical_json: toCanonicalJson(receipt as unknown as Record<string, unknown>),
      merkle_sequence: dbReceipt.merkleSequence,
      merkle_root: dbReceipt.merkleRoot?.replace(/^0x/, "") ?? "",
      stored_at: dbReceipt.createdAt.toISOString(),
    };

    // Cache for future lookups
    this.receiptsByHash.set(receiptHash, storedReceipt);

    return storedReceipt;
  }

  /**
   * Get a receipt with its Merkle proof.
   */
  async getReceiptWithProof(receiptHash: string): Promise<ReceiptWithProof | null> {
    const storedReceipt = await this.getReceipt(receiptHash);
    if (!storedReceipt) {
      return null;
    }

    const proof = this.merkleTree.getProof(storedReceipt.merkle_sequence);
    if (!proof) {
      return null;
    }

    return {
      receipt: storedReceipt.receipt,
      receipt_hash: storedReceipt.receipt_hash,
      merkle_proof: proof,
    };
  }

  /**
   * Get Merkle proof for a receipt by its hash.
   */
  async getMerkleProof(receiptHash: string): Promise<MerkleProof | null> {
    const storedReceipt = await this.getReceipt(receiptHash);
    if (!storedReceipt) {
      return null;
    }

    return this.merkleTree.getProof(storedReceipt.merkle_sequence);
  }

  /**
   * Get the current Merkle root.
   */
  getMerkleRoot(): string | null {
    return this.merkleTree.getRoot();
  }

  /**
   * Get the total number of receipts.
   */
  async getCount(): Promise<number> {
    if (!db) {
      return this.receiptsByHash.size;
    }

    return db.providenceReceipt.count();
  }

  /**
   * List receipts with pagination.
   */
  async listReceipts(params: {
    limit?: number;
    offset?: number;
  }): Promise<StoredReceipt[]> {
    const limit = params.limit ?? 50;
    const offset = params.offset ?? 0;

    if (!db) {
      // Fallback to in-memory for no-database mode
      const all = Array.from(this.receiptsByHash.values())
        .sort((a, b) => a.merkle_sequence - b.merkle_sequence);
      return all.slice(offset, offset + limit);
    }

    const dbReceipts = await db.providenceReceipt.findMany({
      orderBy: { merkleSequence: "asc" },
      skip: offset,
      take: limit,
      include: {
        listing: true,
        signerNode: true,
      },
    });

    return dbReceipts.map((dbReceipt) => {
      const receiptHash = dbReceipt.receiptHash.replace(/^0x/, "");

      // Check cache first
      const cached = this.receiptsByHash.get(receiptHash);
      if (cached) {
        return cached;
      }

      // Reconstruct from DB
      const receipt: MinimumViableReceipt = {
        version: "1.0",
        type: "providence_listing",
        receipt_id: dbReceipt.id,
        signer_node_id: dbReceipt.signerNodeId,
        signer_public_key: dbReceipt.signerNode?.publicKey?.replace(/^0x/, "") ?? "",
        artifact_hash: dbReceipt.artifactHash.replace(/^0x/, ""),
        artifact_name: dbReceipt.listing?.name ?? "",
        artifact_size: 0,
        signed_at: dbReceipt.signedAt.toISOString(),
        signature: dbReceipt.signature.replace(/^0x/, ""),
        metadata_hash: dbReceipt.metadataHash?.replace(/^0x/, ""),
      };

      const storedReceipt: StoredReceipt = {
        receipt,
        receipt_hash: receiptHash,
        canonical_json: toCanonicalJson(receipt as unknown as Record<string, unknown>),
        merkle_sequence: dbReceipt.merkleSequence,
        merkle_root: dbReceipt.merkleRoot?.replace(/^0x/, "") ?? "",
        stored_at: dbReceipt.createdAt.toISOString(),
      };

      // Cache for future lookups
      this.receiptsByHash.set(receiptHash, storedReceipt);

      return storedReceipt;
    });
  }

  /**
   * Verify a Merkle proof (static method, doesn't require repository instance).
   */
  static verifyMerkleProof(proof: MerkleProof): boolean {
    return IncrementalMerkleTree.verifyProof(proof);
  }

  /**
   * Check if repository is initialized.
   */
  isInitialized(): boolean {
    return this.initialized;
  }
}

// --- Singleton Instance ---

/**
 * Global receipt repository instance.
 * In production, this would be dependency-injected.
 */
export const receiptRepository = new ReceiptRepository();

// --- Initialization Function ---

/**
 * Initialize the receipt repository by rebuilding the Merkle tree from database.
 * Should be called during server startup.
 */
export async function initReceiptRepository(): Promise<void> {
  await receiptRepository.rebuildMerkleTree();
}

// --- Exports ---

export {
  ReceiptRepository,
  IncrementalMerkleTree,
  computeHash,
  toCanonicalJson,
  hashPair,
};
