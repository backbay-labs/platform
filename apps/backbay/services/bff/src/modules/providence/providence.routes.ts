/**
 * Providence API routes.
 *
 * Endpoints for the decentralized security marketplace.
 */
import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { success } from "../../core/types";
import {
  ListingIdParamSchema,
  NodeIdParamSchema,
  SellerNodeIdParamSchema,
  ListProvidenceListingsQuerySchema,
  ListNodesQuerySchema,
  CreateListingQuerySchema,
  CreateProvidenceListingSchema,
  UpdateProvidenceListingSchema,
  RegisterNodeSchema,
  UpdateNodeSchema,
  ReceiptHashParamSchema,
  ListReceiptsQuerySchema,
  ArtifactIdParamSchema,
  UploadUrlRequestSchema,
} from "./providence.dto";
import { providenceService } from "./providence.service";
import { receiptRepository, ReceiptRepository } from "./providence.receipts";
import { providenceArtifactsService } from "./providence.artifacts";
import { runCleanup } from "./providence.cleanup";
import { NotFoundError, UnauthorizedError, TooManyRequestsError } from "../../core/errors";

// -----------------------------------------------------------------------------
// Rate Limiting (Token Bucket)
// -----------------------------------------------------------------------------

interface RateLimitBucket {
  tokens: number;
  lastRefill: number;
}

const rateLimitBuckets = new Map<string, RateLimitBucket>();

const RATE_LIMIT_CONFIG = {
  read: { maxTokens: 100, refillRate: 10, refillInterval: 1000 }, // 100 req/s burst, 10/s sustained
  write: { maxTokens: 20, refillRate: 2, refillInterval: 1000 },  // 20 req/s burst, 2/s sustained
};

function getRateLimitKey(ip: string, type: "read" | "write"): string {
  return `${ip}:${type}`;
}

function checkRateLimit(ip: string, type: "read" | "write"): boolean {
  const config = RATE_LIMIT_CONFIG[type];
  const key = getRateLimitKey(ip, type);
  const now = Date.now();

  let bucket = rateLimitBuckets.get(key);
  if (!bucket) {
    bucket = { tokens: config.maxTokens, lastRefill: now };
    rateLimitBuckets.set(key, bucket);
  }

  // Refill tokens based on elapsed time
  const elapsed = now - bucket.lastRefill;
  const refills = Math.floor(elapsed / config.refillInterval);
  if (refills > 0) {
    bucket.tokens = Math.min(config.maxTokens, bucket.tokens + refills * config.refillRate);
    bucket.lastRefill = now;
  }

  // Check and consume token
  if (bucket.tokens > 0) {
    bucket.tokens--;
    return true;
  }
  return false;
}

/**
 * Rate limit middleware for read operations (GET requests).
 * Allows 100 req/s burst, 10/s sustained per IP.
 */
function rateLimitRead({ request }: { request: Request }) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
             request.headers.get("x-real-ip") ||
             "unknown";
  if (!checkRateLimit(ip, "read")) {
    throw new TooManyRequestsError("Rate limit exceeded. Try again later.", 1);
  }
}

/**
 * Rate limit middleware for write operations (POST, PATCH, PUT, DELETE).
 * Allows 20 req/s burst, 2/s sustained per IP.
 */
function rateLimitWrite({ request }: { request: Request }) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
             request.headers.get("x-real-ip") ||
             "unknown";
  if (!checkRateLimit(ip, "write")) {
    throw new TooManyRequestsError("Rate limit exceeded. Try again later.", 1);
  }
}

// Periodically clean up stale rate limit buckets (every 60 seconds)
setInterval(() => {
  const now = Date.now();
  const maxAge = 60_000; // 1 minute
  for (const [key, bucket] of rateLimitBuckets) {
    if (now - bucket.lastRefill > maxAge) {
      rateLimitBuckets.delete(key);
    }
  }
}, 60_000);

/**
 * Require authenticated identity, throwing UnauthorizedError if missing.
 */
function requireIdentity(identity: { userId?: string } | undefined): string {
  if (!identity?.userId) {
    throw new UnauthorizedError("Authentication required");
  }
  return identity.userId;
}

export const providenceRoutes = new Elysia({ name: "providence-routes", prefix: "/providence" })
  .use(identityMiddleware)

  // --- Listings ---

  .get(
    "/listings",
    async ({ query }) =>
      success(
        await providenceService.listListings({
          service_type: query.service_type,
          status: query.status,
          node_id: query.node_id,
          min_price: query.min_price,
          max_price: query.max_price,
          limit: query.limit,
          offset: query.offset,
          // Enhanced search/filter params
          search: query.search,
          sort: query.sort,
          verified_only: query.verified_only === true,
          tags: query.tags,
        })
      ),
    {
      beforeHandle: rateLimitRead,
      query: ListProvidenceListingsQuerySchema,
      detail: {
        tags: ["providence"],
        summary: "List Providence security service listings",
        description: "Returns available security services from Aegis nodes. Supports text search, sorting, and filtering by verified status and tags.",
      },
    }
  )

  .get(
    "/listings/:id",
    async ({ params }) => success(await providenceService.getListing(params.id)),
    {
      beforeHandle: rateLimitRead,
      params: ListingIdParamSchema,
      detail: {
        tags: ["providence"],
        summary: "Get Providence listing details",
      },
    }
  )

  .post(
    "/listings",
    async ({ body, identity, query }) =>
      success(
        await providenceService.createListing(requireIdentity(identity), query.node_id, {
          title: body.title,
          description: body.description,
          service_type: body.service_type,
          pricing_model: body.pricing_model,
          price_amount: body.price_amount,
          price_currency: body.price_currency,
          delivery_time_hours: body.delivery_time_hours,
          scope: body.scope,
          deliverables: body.deliverables,
          min_asset_value: body.min_asset_value,
          supported_chains: body.supported_chains,
          supported_asset_types: body.supported_asset_types,
          tags: body.tags,
          // Artifact reference (uploaded via presigned URL)
          artifact_id: body.artifact_id,
          // Aegis receipt fields (optional)
          receipt: body.receipt,
          receipt_hash: body.receipt_hash,
          artifact_hash: body.artifact_hash,
        })
      ),
    {
      beforeHandle: rateLimitWrite,
      body: CreateProvidenceListingSchema,
      query: CreateListingQuerySchema,
      detail: {
        tags: ["providence"],
        summary: "Create a new Providence listing",
        description: "Create a security service listing for an Aegis node you own. Include a signed receipt for automatic verification.",
      },
    }
  )

  .patch(
    "/listings/:id",
    async ({ params, body, identity }) =>
      success(
        await providenceService.updateListing(params.id, requireIdentity(identity), {
          title: body.title,
          description: body.description,
          price_amount: body.price_amount,
          price_currency: body.price_currency,
          status: body.status,
          delivery_time_hours: body.delivery_time_hours,
          scope: body.scope,
          deliverables: body.deliverables,
          tags: body.tags,
        })
      ),
    {
      beforeHandle: rateLimitWrite,
      params: ListingIdParamSchema,
      body: UpdateProvidenceListingSchema,
      detail: {
        tags: ["providence"],
        summary: "Update a Providence listing",
      },
    }
  )

  // --- Nodes ---

  .get(
    "/nodes",
    async ({ query }) =>
      success(
        await providenceService.listNodes({
          status: query.status,
          tier: query.tier,
          service_types: query.service_types,
          limit: query.limit,
          offset: query.offset,
        })
      ),
    {
      beforeHandle: rateLimitRead,
      query: ListNodesQuerySchema,
      detail: {
        tags: ["providence"],
        summary: "List Aegis security nodes",
        description: "Returns registered security service providers",
      },
    }
  )

  .get(
    "/nodes/:id",
    async ({ params }) => success(await providenceService.getNode(params.id)),
    {
      beforeHandle: rateLimitRead,
      params: NodeIdParamSchema,
      detail: {
        tags: ["providence"],
        summary: "Get Aegis node details",
      },
    }
  )

  .get(
    "/sellers/:node_id",
    async ({ params }) => success(await providenceService.getSellerProfile(params.node_id)),
    {
      beforeHandle: rateLimitRead,
      params: SellerNodeIdParamSchema,
      detail: {
        tags: ["providence"],
        summary: "Get seller profile with stats",
        description: "Returns node info along with aggregate stats: listing count, jobs completed, and average rating across all listings.",
      },
    }
  )

  .post(
    "/nodes/register",
    async ({ body, identity }) =>
      success(
        await providenceService.registerNode(requireIdentity(identity), {
          node_id: body.node_id,
          public_key: body.public_key,
          name: body.name,
          description: body.description,
          tier: body.tier,
          service_types: body.service_types,
          supported_chains: body.supported_chains,
          max_concurrent_jobs: body.max_concurrent_jobs,
          operator_address: body.operator_address,
          attestation_uid: body.attestation_uid,
          contact_email: body.contact_email,
          webhook_url: body.webhook_url,
        })
      ),
    {
      beforeHandle: rateLimitWrite,
      body: RegisterNodeSchema,
      detail: {
        tags: ["providence"],
        summary: "Register a new Aegis node",
        description: "Register as a security service provider on the Providence network. Include node_id and public_key from your Aegis keypair.",
      },
    }
  )

  .patch(
    "/nodes/:id",
    async ({ params, body, identity }) =>
      success(
        await providenceService.updateNode(params.id, requireIdentity(identity), {
          name: body.name,
          description: body.description,
          status: body.status,
          service_types: body.service_types,
          supported_chains: body.supported_chains,
          max_concurrent_jobs: body.max_concurrent_jobs,
          contact_email: body.contact_email,
          webhook_url: body.webhook_url,
        })
      ),
    {
      beforeHandle: rateLimitWrite,
      params: NodeIdParamSchema,
      body: UpdateNodeSchema,
      detail: {
        tags: ["providence"],
        summary: "Update an Aegis node",
      },
    }
  )

  // --- Artifacts (Presigned Upload/Download) ---

  .post(
    "/artifacts/upload-url",
    async ({ body, identity }) =>
      success(
        await providenceArtifactsService.requestUploadUrl(requireIdentity(identity), {
          filename: body.filename,
          content_type: body.content_type,
          size_bytes: body.size_bytes,
        })
      ),
    {
      beforeHandle: rateLimitWrite,
      body: UploadUrlRequestSchema,
      detail: {
        tags: ["providence", "artifacts"],
        summary: "Request presigned upload URL",
        description: "Request a presigned URL to upload an artifact. The URL expires in 15 minutes.",
      },
    }
  )

  .put(
    "/artifacts/:id/upload",
    async ({ params, body, identity, set }) => {
      // For local dev, accept the raw file body
      // In production, this would be handled by object storage
      const buffer = Buffer.isBuffer(body) ? body : Buffer.from(body as ArrayBuffer);
      const artifact = await providenceArtifactsService.uploadArtifact(
        params.id,
        requireIdentity(identity),
        buffer
      );
      set.status = 201;
      return success(artifact);
    },
    {
      beforeHandle: rateLimitWrite,
      params: ArtifactIdParamSchema,
      type: "arrayBuffer",
      detail: {
        tags: ["providence", "artifacts"],
        summary: "Upload artifact file (local dev)",
        description: "Direct upload endpoint for local development. In production, use the presigned URL from /upload-url.",
      },
    }
  )

  .post(
    "/artifacts/:id/confirm",
    async ({ params, identity }) =>
      success(
        await providenceArtifactsService.confirmUpload(params.id, requireIdentity(identity))
      ),
    {
      beforeHandle: rateLimitWrite,
      params: ArtifactIdParamSchema,
      detail: {
        tags: ["providence", "artifacts"],
        summary: "Confirm artifact upload",
        description: "Confirm that an artifact upload is complete. Must be called after successful upload.",
      },
    }
  )

  .get(
    "/artifacts/:id",
    async ({ params }) => success(await providenceArtifactsService.getArtifact(params.id)),
    {
      beforeHandle: rateLimitRead,
      params: ArtifactIdParamSchema,
      detail: {
        tags: ["providence", "artifacts"],
        summary: "Get artifact metadata",
        description: "Get metadata for an artifact including status, hash, and timestamps.",
      },
    }
  )

  .get(
    "/artifacts/:id/download-url",
    async ({ params }) => success(await providenceArtifactsService.requestDownloadUrl(params.id)),
    {
      beforeHandle: rateLimitRead,
      params: ArtifactIdParamSchema,
      detail: {
        tags: ["providence", "artifacts"],
        summary: "Request presigned download URL",
        description: "Request a presigned URL to download an artifact. Only available for confirmed artifacts. URL expires in 1 hour.",
      },
    }
  )

  .get(
    "/artifacts/:id/download",
    async ({ params, set }) => {
      const { buffer, filename, content_type } = await providenceArtifactsService.downloadArtifact(params.id);
      set.headers["Content-Type"] = content_type;
      set.headers["Content-Disposition"] = `attachment; filename="${filename}"`;
      set.headers["Content-Length"] = buffer.length.toString();
      return buffer;
    },
    {
      beforeHandle: rateLimitRead,
      params: ArtifactIdParamSchema,
      detail: {
        tags: ["providence", "artifacts"],
        summary: "Download artifact file (local dev)",
        description: "Direct download endpoint for local development. In production, use the presigned URL from /download-url.",
      },
    }
  )

  .delete(
    "/artifacts/:id",
    async ({ params, identity }) => {
      await providenceArtifactsService.deleteArtifact(params.id, requireIdentity(identity));
      return success({ deleted: true });
    },
    {
      beforeHandle: rateLimitWrite,
      params: ArtifactIdParamSchema,
      detail: {
        tags: ["providence", "artifacts"],
        summary: "Delete artifact",
        description: "Delete a pending or uploaded artifact. Cannot delete confirmed artifacts.",
      },
    }
  )

  // --- Receipts (Transparency Log) ---

  .get(
    "/receipts/:hash",
    async ({ params }) => {
      const receiptWithProof = await receiptRepository.getReceiptWithProof(params.hash);
      if (!receiptWithProof) {
        throw new NotFoundError("Receipt", params.hash);
      }
      return success(receiptWithProof);
    },
    {
      beforeHandle: rateLimitRead,
      params: ReceiptHashParamSchema,
      detail: {
        tags: ["providence", "receipts"],
        summary: "Get receipt with Merkle proof",
        description: "Retrieve a stored receipt by its hash, including a Merkle proof of inclusion in the transparency log.",
      },
    }
  )

  .get(
    "/receipts/:hash/proof",
    async ({ params }) => {
      const proof = await receiptRepository.getMerkleProof(params.hash);
      if (!proof) {
        throw new NotFoundError("Receipt", params.hash);
      }
      return success(proof);
    },
    {
      beforeHandle: rateLimitRead,
      params: ReceiptHashParamSchema,
      detail: {
        tags: ["providence", "receipts"],
        summary: "Get Merkle proof for receipt",
        description: "Retrieve just the Merkle proof for a receipt without the full receipt data.",
      },
    }
  )

  .post(
    "/receipts/:hash/verify",
    async ({ params }) => {
      const receiptWithProof = await receiptRepository.getReceiptWithProof(params.hash);
      if (!receiptWithProof) {
        throw new NotFoundError("Receipt", params.hash);
      }
      const isValid = ReceiptRepository.verifyMerkleProof(receiptWithProof.merkle_proof);
      return success({
        receipt_hash: params.hash,
        merkle_root: receiptWithProof.merkle_proof.root,
        is_valid: isValid,
        verified_at: new Date().toISOString(),
      });
    },
    {
      beforeHandle: rateLimitRead,
      params: ReceiptHashParamSchema,
      detail: {
        tags: ["providence", "receipts"],
        summary: "Verify receipt Merkle proof",
        description: "Verify that a receipt is included in the transparency log by checking its Merkle proof.",
      },
    }
  )

  .get(
    "/receipts",
    async ({ query }) => {
      const receipts = await receiptRepository.listReceipts({
        limit: query.limit,
        offset: query.offset,
      });
      return success({
        receipts: receipts.map((r) => ({
          receipt_hash: r.receipt_hash,
          receipt_id: r.receipt.receipt_id,
          type: r.receipt.type,
          signer_node_id: r.receipt.signer_node_id,
          artifact_hash: r.receipt.artifact_hash,
          merkle_sequence: r.merkle_sequence,
          merkle_root: r.merkle_root,
          stored_at: r.stored_at,
        })),
        total: await receiptRepository.getCount(),
      });
    },
    {
      beforeHandle: rateLimitRead,
      query: ListReceiptsQuerySchema,
      detail: {
        tags: ["providence", "receipts"],
        summary: "List stored receipts",
        description: "List receipts in the transparency log with pagination. Returns summary info, not full receipts.",
      },
    }
  )

  .get(
    "/merkle/root",
    async () => {
      return success({
        root: receiptRepository.getMerkleRoot(),
        size: await receiptRepository.getCount(),
        timestamp: new Date().toISOString(),
      });
    },
    {
      beforeHandle: rateLimitRead,
      detail: {
        tags: ["providence", "receipts"],
        summary: "Get current Merkle root",
        description: "Returns the current Merkle root of the transparency log and the number of receipts.",
      },
    }
  )

  // --- Admin ---

  .post(
    "/admin/cleanup",
    async () => {
      const result = await runCleanup();
      return success(result);
    },
    {
      beforeHandle: rateLimitWrite,
      detail: {
        tags: ["providence", "admin"],
        summary: "Run artifact cleanup",
        description: "Cleans up expired and orphaned artifacts. Admin only.",
      },
    }
  );
