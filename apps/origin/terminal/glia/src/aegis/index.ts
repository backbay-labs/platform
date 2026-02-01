/**
 * Aegis Module
 *
 * Ed25519 identity management and artifact signing for Aegis nodes.
 */

export {
  generateKeypair,
  derivePublicKey,
  computeNodeId,
  sign,
  verify,
  isValidPrivateKey,
  isValidPublicKey,
  type AegisKeypair,
} from "./keys"

export { getStorage, getStorageDir, type AegisStorage } from "./storage"

export {
  createReceipt,
  verifyReceipt,
  computeReceiptHash,
  computeHash,
  toCanonicalJson,
  type MinimumViableReceipt,
  type CreateReceiptOptions,
  type SignedReceipt,
} from "./receipt"

export {
  publishArtifact,
  isValidListingType,
  isValidCurrency,
  type ListingType,
  type Currency,
  type PublishOptions,
  type PublishResult,
} from "./publish"

export {
  registerNode,
  isValidTier,
  isValidServiceType,
  type NodeTier,
  type ServiceType,
  type RegisterOptions,
  type RegisterResult,
} from "./register"
