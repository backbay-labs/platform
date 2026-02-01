#!/usr/bin/env bun
/**
 * Aegis CLI
 *
 * Command-line interface for Aegis node identity management and artifact signing.
 *
 * Commands:
 *   aegis init               - Generate keypair and show node_id
 *   aegis whoami             - Show node_id and public key
 *   aegis sign <file>        - Sign a file and produce a receipt
 *   aegis publish <file>     - Sign and publish to Providence marketplace
 */

import { generateKeypair, computeNodeId, derivePublicKey, isValidPrivateKey } from "./keys"
import { getStorage, getStorageDir } from "./storage"
import { createReceipt, type SignedReceipt } from "./receipt"
import { publishArtifact, isValidListingType, isValidCurrency, type ListingType, type Currency } from "./publish"
import { registerNode, isValidTier, isValidServiceType, type NodeTier, type ServiceType } from "./register"
import { readFile, writeFile } from "node:fs/promises"
import { basename, resolve, dirname, join } from "node:path"

const VERSION = "0.1.0"

interface CLIResult {
  success: boolean
  message?: string
  data?: Record<string, unknown>
  error?: string
}

/**
 * Parse CLI arguments.
 */
function parseArgs(args: string[]): {
  command: string | null
  positional: string[]
  flags: Record<string, boolean | string>
} {
  const flags: Record<string, boolean | string> = {}
  const positional: string[] = []
  let command: string | null = null

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]

    if (arg === "--help" || arg === "-h") {
      flags.help = true
    } else if (arg === "--version" || arg === "-V") {
      flags.version = true
    } else if (arg === "--json") {
      flags.json = true
    } else if (arg === "--force") {
      flags.force = true
    } else if (arg === "--output" || arg === "-o") {
      if (i + 1 < args.length) {
        flags.output = args[++i]
      }
    } else if (arg.startsWith("--output=")) {
      flags.output = arg.slice("--output=".length)
    } else if (arg === "--type" || arg === "-t") {
      if (i + 1 < args.length) {
        flags.type = args[++i]
      }
    } else if (arg.startsWith("--type=")) {
      flags.type = arg.slice("--type=".length)
    } else if (arg === "--name" || arg === "-n") {
      if (i + 1 < args.length) {
        flags.name = args[++i]
      }
    } else if (arg.startsWith("--name=")) {
      flags.name = arg.slice("--name=".length)
    } else if (arg === "--description" || arg === "-d") {
      if (i + 1 < args.length) {
        flags.description = args[++i]
      }
    } else if (arg.startsWith("--description=")) {
      flags.description = arg.slice("--description=".length)
    } else if (arg === "--price" || arg === "-p") {
      if (i + 1 < args.length) {
        flags.price = args[++i]
      }
    } else if (arg.startsWith("--price=")) {
      flags.price = arg.slice("--price=".length)
    } else if (arg === "--currency" || arg === "-c") {
      if (i + 1 < args.length) {
        flags.currency = args[++i]
      }
    } else if (arg.startsWith("--currency=")) {
      flags.currency = arg.slice("--currency=".length)
    } else if (arg === "--tags") {
      if (i + 1 < args.length) {
        flags.tags = args[++i]
      }
    } else if (arg.startsWith("--tags=")) {
      flags.tags = arg.slice("--tags=".length)
    } else if (arg === "--api-url") {
      if (i + 1 < args.length) {
        flags["api-url"] = args[++i]
      }
    } else if (arg.startsWith("--api-url=")) {
      flags["api-url"] = arg.slice("--api-url=".length)
    } else if (arg === "--tier") {
      if (i + 1 < args.length) {
        flags.tier = args[++i]
      }
    } else if (arg.startsWith("--tier=")) {
      flags.tier = arg.slice("--tier=".length)
    } else if (arg === "--services") {
      if (i + 1 < args.length) {
        flags.services = args[++i]
      }
    } else if (arg.startsWith("--services=")) {
      flags.services = arg.slice("--services=".length)
    } else if (arg === "--email") {
      if (i + 1 < args.length) {
        flags.email = args[++i]
      }
    } else if (arg.startsWith("--email=")) {
      flags.email = arg.slice("--email=".length)
    } else if (!arg.startsWith("-")) {
      if (!command) {
        command = arg
      } else {
        positional.push(arg)
      }
    }
  }

  return { command, positional, flags }
}

/**
 * Show help message.
 */
function showHelp(): void {
  console.log(`
Aegis CLI v${VERSION}
Manage Aegis node identity and sign/publish artifacts

Usage:
  aegis <command> [options]

Commands:
  init             Generate a new keypair and display node_id
  whoami           Display current node_id and public key
  register         Register this node with Providence marketplace
  sign <file>      Sign a file and produce a receipt
  publish <file>   Sign and publish to Providence marketplace

Options:
  -h, --help              Show this help message
  -V, --version           Show version
  --json                  Output as JSON
  --force                 Force overwrite existing identity (init only)
  -o, --output <path>     Output receipt to file (sign only)
  -t, --type <type>       Listing type: sentinel, ward, responder, verifier, bounty
  -n, --name <name>       Node or listing name
  -d, --description <d>   Listing description
  -p, --price <amount>    Price in cents (publish only)
  -c, --currency <cur>    Currency: USD, USDC, ETH, SOL (default: USD)
  --tags <tags>           Comma-separated tags
  --tier <tier>           Node tier: community, professional, enterprise
  --services <types>      Comma-separated service types
  --email <email>         Contact email (register only)
  --api-url <url>         Providence API URL

Examples:
  aegis init                              # Generate keypair, show node_id
  aegis whoami                            # Show identity
  aegis register \\
    --name "My Security Node" \\
    --tier community \\
    --services "threat_detection,audit"   # Register with Providence
  aegis sign file.txt                     # Sign file, print receipt
  aegis publish rule.sigma \\
    --type sentinel \\
    --name "Cobalt Strike Beacon" \\
    --price 5000                          # Publish to Providence

Storage:
  Private key: OS keychain (preferred) or ${getStorageDir()}/private.key.enc
  Public key:  ${getStorageDir()}/public.key
  Node ID:     ${getStorageDir()}/node_id
`.trim())
}

/**
 * Show version.
 */
function showVersion(): void {
  console.log(`aegis v${VERSION}`)
}

/**
 * Initialize a new identity.
 */
async function cmdInit(force: boolean): Promise<CLIResult> {
  const storage = await getStorage()

  // Check for existing identity
  if (!force && (await storage.hasIdentity())) {
    const nodeId = await storage.getNodeId()
    return {
      success: false,
      error: `Identity already exists (node_id: ${nodeId}). Use --force to regenerate.`,
    }
  }

  // Generate new keypair
  const keypair = await generateKeypair()
  const nodeId = computeNodeId(keypair.publicKey)

  // Store keys
  await storage.storePrivateKey(keypair.privateKey)
  await storage.storePublicKey(keypair.publicKey)
  await storage.storeNodeId(nodeId)

  return {
    success: true,
    message: "Identity created successfully",
    data: {
      node_id: nodeId,
      public_key: keypair.publicKey,
      storage_dir: getStorageDir(),
    },
  }
}

/**
 * Show current identity.
 */
async function cmdWhoami(): Promise<CLIResult> {
  const storage = await getStorage()

  // Check for identity
  if (!(await storage.hasIdentity())) {
    return {
      success: false,
      error: "No identity found. Run 'aegis init' first.",
    }
  }

  // Retrieve identity
  const nodeId = await storage.getNodeId()
  const publicKey = await storage.getPublicKey()
  const privateKey = await storage.getPrivateKey()

  // Verify integrity
  if (!nodeId || !publicKey) {
    return {
      success: false,
      error: "Identity corrupted. Run 'aegis init --force' to regenerate.",
    }
  }

  // Verify private key matches public key
  if (privateKey && isValidPrivateKey(privateKey)) {
    const derivedPublic = await derivePublicKey(privateKey)
    if (derivedPublic !== publicKey) {
      return {
        success: false,
        error: "Key mismatch detected. Run 'aegis init --force' to regenerate.",
      }
    }
  }

  return {
    success: true,
    data: {
      node_id: nodeId,
      public_key: publicKey,
    },
  }
}

/**
 * Sign a file and produce a receipt.
 */
async function cmdSign(
  filePath: string,
  outputPath: string | undefined,
  receiptType: string | undefined
): Promise<CLIResult> {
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
  const privateKey = await storage.getPrivateKey()

  if (!nodeId || !publicKey || !privateKey) {
    return {
      success: false,
      error: "Identity corrupted. Run 'aegis init --force' to regenerate.",
    }
  }

  // Read the file
  const absolutePath = resolve(filePath)
  let fileContent: Uint8Array

  try {
    fileContent = await readFile(absolutePath)
  } catch (err) {
    return {
      success: false,
      error: `Cannot read file: ${filePath}`,
    }
  }

  // Determine receipt type
  const type = (receiptType || "artifact_sign") as "artifact_sign" | "providence_listing" | "attestation"
  if (!["artifact_sign", "providence_listing", "attestation"].includes(type)) {
    return {
      success: false,
      error: `Invalid receipt type: ${type}. Must be one of: artifact_sign, providence_listing, attestation`,
    }
  }

  // Create receipt
  const signedReceipt = await createReceipt({
    type,
    signer_node_id: nodeId,
    signer_public_key: publicKey,
    artifact: fileContent,
    artifact_name: basename(filePath),
    private_key: privateKey,
  })

  // Write receipt to file if output path specified
  if (outputPath) {
    try {
      await writeFile(outputPath, JSON.stringify(signedReceipt.receipt, null, 2), "utf8")
    } catch (err) {
      return {
        success: false,
        error: `Cannot write receipt to: ${outputPath}`,
      }
    }
  }

  return {
    success: true,
    message: outputPath ? `Receipt written to ${outputPath}` : "File signed successfully",
    data: {
      receipt_id: signedReceipt.receipt.receipt_id,
      receipt_hash: signedReceipt.receipt_hash,
      artifact_hash: signedReceipt.receipt.artifact_hash,
      artifact_name: signedReceipt.receipt.artifact_name,
      artifact_size: signedReceipt.receipt.artifact_size,
      signer_node_id: signedReceipt.receipt.signer_node_id,
      signed_at: signedReceipt.receipt.signed_at,
      type: signedReceipt.receipt.type,
      ...(outputPath ? { output: outputPath } : {}),
    },
  }
}

/**
 * Register this node with Providence.
 */
async function cmdRegister(flags: Record<string, boolean | string>): Promise<CLIResult> {
  // Validate required flags
  if (!flags.name) {
    return {
      success: false,
      error: "Missing --name flag. Provide a name for your node.",
    }
  }
  if (!flags.tier) {
    return {
      success: false,
      error: "Missing --tier flag. Must be one of: community, professional, enterprise",
    }
  }
  if (!isValidTier(flags.tier as string)) {
    return {
      success: false,
      error: `Invalid tier: ${flags.tier}. Must be one of: community, professional, enterprise`,
    }
  }
  if (!flags.services) {
    return {
      success: false,
      error: "Missing --services flag. Comma-separated list of: audit, monitoring, threat_detection, incident_response, compliance, penetration_testing, bug_bounty",
    }
  }

  const services = (flags.services as string).split(",").map((s) => s.trim())
  for (const service of services) {
    if (!isValidServiceType(service)) {
      return {
        success: false,
        error: `Invalid service type: ${service}. Must be one of: audit, monitoring, threat_detection, incident_response, compliance, penetration_testing, bug_bounty`,
      }
    }
  }

  // Register
  const result = await registerNode({
    name: flags.name as string,
    description: flags.description as string | undefined,
    tier: flags.tier as NodeTier,
    serviceTypes: services as ServiceType[],
    contactEmail: flags.email as string | undefined,
    apiUrl: flags["api-url"] as string | undefined,
  })

  if (!result.success) {
    return {
      success: false,
      error: result.error,
    }
  }

  return {
    success: true,
    message: "Node registered with Providence",
    data: {
      node_id: result.nodeId,
    },
  }
}

/**
 * Publish a signed artifact to Providence.
 */
async function cmdPublish(
  filePath: string,
  flags: Record<string, boolean | string>
): Promise<CLIResult> {
  // Validate required flags
  if (!flags.type) {
    return {
      success: false,
      error: "Missing --type flag. Must be one of: sentinel, ward, responder, verifier, bounty",
    }
  }
  if (!isValidListingType(flags.type as string)) {
    return {
      success: false,
      error: `Invalid listing type: ${flags.type}. Must be one of: sentinel, ward, responder, verifier, bounty`,
    }
  }
  if (!flags.name) {
    return {
      success: false,
      error: "Missing --name flag. Provide a name for your listing.",
    }
  }
  if (!flags.price) {
    return {
      success: false,
      error: "Missing --price flag. Provide a price in cents (e.g., 5000 for $50).",
    }
  }

  const priceAmount = parseInt(flags.price as string, 10)
  if (isNaN(priceAmount) || priceAmount < 0) {
    return {
      success: false,
      error: "Invalid price. Must be a positive integer (in cents).",
    }
  }

  const currency = (flags.currency as string) || "USD"
  if (!isValidCurrency(currency)) {
    return {
      success: false,
      error: `Invalid currency: ${currency}. Must be one of: USD, USDC, ETH, SOL`,
    }
  }

  const tags = flags.tags ? (flags.tags as string).split(",").map((t) => t.trim()) : []

  // Publish
  const result = await publishArtifact({
    artifactPath: filePath,
    type: flags.type as ListingType,
    name: flags.name as string,
    description: (flags.description as string) || "",
    priceAmount,
    priceCurrency: currency as Currency,
    tags,
    apiUrl: flags["api-url"] as string | undefined,
  })

  if (!result.success) {
    // Include receipt info if we got one despite API failure
    if (result.receipt) {
      return {
        success: false,
        error: result.error,
        data: {
          receipt_hash: result.receiptHash || result.receipt.receipt_hash,
          artifact_hash: result.receipt.receipt.artifact_hash,
          note: "Receipt was generated but API call failed. Retry with same file.",
        },
      }
    }
    return {
      success: false,
      error: result.error,
    }
  }

  return {
    success: true,
    message: "Artifact published to Providence",
    data: {
      listing_id: result.listingId,
      receipt_hash: result.receiptHash,
      artifact_hash: result.receipt?.receipt.artifact_hash,
    },
  }
}

/**
 * Format output.
 */
function formatOutput(result: CLIResult, json: boolean): void {
  if (json) {
    console.log(JSON.stringify(result, null, 2))
    return
  }

  if (!result.success) {
    console.error(`Error: ${result.error}`)
    return
  }

  if (result.message) {
    console.log(result.message)
  }

  if (result.data) {
    console.log("")
    for (const [key, value] of Object.entries(result.data)) {
      const label = key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
      console.log(`  ${label}: ${value}`)
    }
  }
}

/**
 * Main entry point.
 */
async function main(): Promise<void> {
  const { command, positional, flags } = parseArgs(Bun.argv.slice(2))

  // Handle help and version
  if (flags.help) {
    showHelp()
    process.exit(0)
  }

  if (flags.version) {
    showVersion()
    process.exit(0)
  }

  // Require a command
  if (!command) {
    showHelp()
    process.exit(1)
  }

  // Execute command
  let result: CLIResult

  try {
    switch (command) {
      case "init":
        result = await cmdInit(!!flags.force)
        break

      case "whoami":
        result = await cmdWhoami()
        break

      case "register":
        result = await cmdRegister(flags)
        break

      case "sign":
        if (positional.length === 0) {
          result = {
            success: false,
            error: "Missing file argument. Usage: aegis sign <file>",
          }
        } else {
          result = await cmdSign(
            positional[0],
            flags.output as string | undefined,
            flags.type as string | undefined
          )
        }
        break

      case "publish":
        if (positional.length === 0) {
          result = {
            success: false,
            error: "Missing file argument. Usage: aegis publish <file> --type <type> --name <name> --price <price>",
          }
        } else {
          result = await cmdPublish(positional[0], flags)
        }
        break

      default:
        result = {
          success: false,
          error: `Unknown command: ${command}`,
        }
    }
  } catch (error) {
    result = {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    }
  }

  // Output result
  formatOutput(result, !!flags.json)
  process.exit(result.success ? 0 : 1)
}

// Run
main()
