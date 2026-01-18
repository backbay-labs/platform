/**
 * Aegis Node Registration
 *
 * Registers the local Aegis node with the Providence marketplace.
 */

import { getStorage } from "./storage"

/**
 * Node tier options.
 */
export type NodeTier = "community" | "professional" | "enterprise"

/**
 * Service type options.
 */
export type ServiceType =
  | "audit"
  | "monitoring"
  | "threat_detection"
  | "incident_response"
  | "compliance"
  | "penetration_testing"
  | "bug_bounty"

/**
 * Registration options.
 */
export interface RegisterOptions {
  /** Node name */
  name: string
  /** Node description */
  description?: string
  /** Node tier */
  tier: NodeTier
  /** Service types offered */
  serviceTypes: ServiceType[]
  /** Supported blockchain networks */
  supportedChains?: string[]
  /** Maximum concurrent jobs */
  maxConcurrentJobs?: number
  /** Contact email */
  contactEmail?: string
  /** Webhook URL for notifications */
  webhookUrl?: string
  /** Providence API URL */
  apiUrl?: string
}

/**
 * Registration result.
 */
export interface RegisterResult {
  success: boolean
  nodeId?: string
  error?: string
  apiResponse?: unknown
}

/**
 * Default Providence API URL.
 */
const DEFAULT_API_URL = process.env.PROVIDENCE_API_URL || "http://localhost:8081/api/v1"

/**
 * Register the local Aegis node with Providence.
 */
export async function registerNode(options: RegisterOptions): Promise<RegisterResult> {
  const storage = await getStorage()

  // Check for identity
  if (!(await storage.hasIdentity())) {
    return {
      success: false,
      error: "No identity found. Run 'aegis init' first.",
    }
  }

  // Get identity
  const nodeId = await storage.getNodeId()
  const publicKey = await storage.getPublicKey()

  if (!nodeId || !publicKey) {
    return {
      success: false,
      error: "Identity corrupted. Run 'aegis init --force' to regenerate.",
    }
  }

  // Build registration request
  const apiUrl = options.apiUrl || DEFAULT_API_URL
  const registerUrl = `${apiUrl}/providence/nodes/register`

  const requestBody = {
    node_id: nodeId,
    public_key: publicKey,
    name: options.name,
    description: options.description,
    tier: options.tier,
    service_types: options.serviceTypes,
    supported_chains: options.supportedChains || [],
    max_concurrent_jobs: options.maxConcurrentJobs,
    contact_email: options.contactEmail,
    webhook_url: options.webhookUrl,
  }

  try {
    const response = await fetch(registerUrl, {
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
        error: `Registration failed (${response.status}): ${errorMessage}`,
      }
    }

    const data = await response.json()
    const node = data.data || data

    return {
      success: true,
      nodeId: node.id,
      apiResponse: data,
    }
  } catch (err) {
    return {
      success: false,
      error: `Network error: ${err instanceof Error ? err.message : String(err)}`,
    }
  }
}

/**
 * Validate node tier.
 */
export function isValidTier(tier: string): tier is NodeTier {
  return ["community", "professional", "enterprise"].includes(tier)
}

/**
 * Validate service type.
 */
export function isValidServiceType(type: string): type is ServiceType {
  return [
    "audit",
    "monitoring",
    "threat_detection",
    "incident_response",
    "compliance",
    "penetration_testing",
    "bug_bounty",
  ].includes(type)
}
