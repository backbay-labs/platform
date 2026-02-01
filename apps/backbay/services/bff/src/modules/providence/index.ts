/**
 * Providence module - Decentralized security marketplace.
 *
 * Connects security service providers (Aegis nodes) with consumers
 * seeking audits, monitoring, threat detection, and other services.
 */
export { providenceRoutes } from "./providence.routes";
export { providenceService } from "./providence.service";
export { providenceArtifactsService } from "./providence.artifacts";
export {
  receiptRepository,
  ReceiptRepository,
  IncrementalMerkleTree,
} from "./providence.receipts";
export {
  verifyReceiptSignature,
  verifyReceiptSignatureWithKey,
  computeReceiptHash,
  toCanonicalJson,
  computeHash,
  isValidPublicKey,
  isValidSignature,
  isValidArtifactHash,
} from "./providence.crypto";
export type { VerificationResult } from "./providence.crypto";
export type {
  ProvidenceListing,
  AegisNode,
  ServiceType,
  ListingStatus,
  NodeStatus,
  NodeTier,
  PricingModel,
  MinimumViableReceipt,
  MerkleProof,
  MerkleProofSibling,
  ReceiptWithProof,
  MerkleTreeStatus,
  // Artifact types
  ProvidenceArtifact,
  ArtifactStatus,
  UploadUrlRequest,
  UploadUrlResponse,
  DownloadUrlResponse,
} from "./providence.dto";
export type {
  StoredReceipt,
} from "./providence.receipts";
export {
  runCleanup,
  cleanupExpiredArtifacts,
  cleanupOrphanedFiles,
} from "./providence.cleanup";
export type { CleanupResult } from "./providence.cleanup";
