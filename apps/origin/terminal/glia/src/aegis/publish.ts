/**
 * Aegis Publish Module
 *
 * Handles publishing signed artifacts to the Providence marketplace.
 */

import { readFile } from "node:fs/promises"
import { basename } from "node:path"
import { getStorage } from "./storage"
import { createReceipt, type SignedReceipt } from "./receipt"

/**
 * Listing types for Providence marketplace.
 */
export type ListingType = "sentinel" | "ward" | "responder" | "verifier" | "bounty"

/**
 * Currency options.
 */
export type Currency = "USD" | "USDC" | "ETH" | "SOL"

/**
 * Publish options.
 */
export interface PublishOptions {
  /** Path to the artifact file */
  artifactPath: string
  /** Listing type */
  type: ListingType
  /** Listing name/title */
  name: string
  /** Description */
  description: string
  /** Price amount (in smallest units, e.g., cents for USD) */
  priceAmount: number
  /** Price currency */
  priceCurrency: Currency
  /** Tags for discoverability */
  tags?: string[]
  /** Providence API base URL */
  apiUrl?: string
  /** Node ID (optional, auto-detected from identity) */
  nodeId?: string
}

/**
 * Publish result.
 */
export interface PublishResult {
  /** Success status */
  success: boolean
  /** Listing ID if successful */
  listingId?: string
  /** Receipt hash */
  receiptHash?: string
  /** Error message if failed */
  error?: string
  /** Full receipt */
  receipt?: SignedReceipt
  /** API response */
  apiResponse?: unknown
}

/**
 * Default Providence API URL.
 */
const DEFAULT_API_URL = process.env.PROVIDENCE_API_URL || "http://localhost:8081/api/v1"

/**
 * Publish a signed artifact to Providence.
 */
export async function publishArtifact(options: PublishOptions): Promise<PublishResult> {
  const storage = await getStorage()

  // Check for identity
  if (!(await storage.hasIdentity())) {
    return {
      success: false,
      error: "No identity found. Run 'aegis init' first.",
    }
  }

  // Get identity
  const nodeId = options.nodeId || (await storage.getNodeId())
  const publicKey = await storage.getPublicKey()
  const privateKey = await storage.getPrivateKey()

  if (!nodeId || !publicKey || !privateKey) {
    return {
      success: false,
      error: "Identity corrupted. Run 'aegis init --force' to regenerate.",
    }
  }

  // Read the artifact
  let artifactContent: Uint8Array
  try {
    artifactContent = await readFile(options.artifactPath)
  } catch (err) {
    return {
      success: false,
      error: `Cannot read artifact: ${options.artifactPath}`,
    }
  }

  // Create signed receipt
  const signedReceipt = await createReceipt({
    type: "providence_listing",
    signer_node_id: nodeId,
    signer_public_key: publicKey,
    artifact: artifactContent,
    artifact_name: basename(options.artifactPath),
    metadata: {
      listing_type: options.type,
      name: options.name,
      description: options.description,
      price: {
        amount: options.priceAmount,
        currency: options.priceCurrency,
      },
      tags: options.tags || [],
    },
    private_key: privateKey,
  })

  // Build API request
  const apiUrl = options.apiUrl || DEFAULT_API_URL
  const listingsUrl = `${apiUrl}/providence/listings`

  // Map listing type to service type
  const serviceTypeMap: Record<ListingType, string> = {
    sentinel: "threat_detection",
    ward: "compliance",
    responder: "incident_response",
    verifier: "audit",
    bounty: "bug_bounty",
  }

  const requestBody = {
    title: options.name,
    description: options.description,
    service_type: serviceTypeMap[options.type],
    pricing_model: "fixed",
    price_amount: options.priceAmount,
    price_currency: options.priceCurrency,
    tags: options.tags || [],
    receipt: signedReceipt.receipt,
    receipt_hash: signedReceipt.receipt_hash,
    artifact_hash: signedReceipt.receipt.artifact_hash,
  }

  // POST to Providence API
  try {
    const response = await fetch(`${listingsUrl}?node_id=${nodeId}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    })

    if (!response.ok) {
      const errorText = await response.text()
      let errorMessage: string
      try {
        const errorJson = JSON.parse(errorText)
        errorMessage = errorJson.error || errorJson.message || errorText
      } catch {
        errorMessage = errorText
      }
      return {
        success: false,
        error: `API error (${response.status}): ${errorMessage}`,
        receipt: signedReceipt,
      }
    }

    const data = await response.json()
    const listing = data.data || data

    return {
      success: true,
      listingId: listing.id,
      receiptHash: signedReceipt.receipt_hash,
      receipt: signedReceipt,
      apiResponse: data,
    }
  } catch (err) {
    // Network error - but receipt is still valid
    return {
      success: false,
      error: `Network error: ${err instanceof Error ? err.message : String(err)}. Receipt generated but not published.`,
      receipt: signedReceipt,
      receiptHash: signedReceipt.receipt_hash,
    }
  }
}

/**
 * Validate listing type.
 */
export function isValidListingType(type: string): type is ListingType {
  return ["sentinel", "ward", "responder", "verifier", "bounty"].includes(type)
}

/**
 * Validate currency.
 */
export function isValidCurrency(currency: string): currency is Currency {
  return ["USD", "USDC", "ETH", "SOL"].includes(currency)
}
