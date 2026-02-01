/**
 * Aegisnet Client
 *
 * Client for communicating with the local aegisnet service.
 * Aegisnet provides additional context and validation services.
 *
 * Communication is via Unix socket only - no TCP/HTTP.
 */

import { assertCapability } from "../firewall"
import type { AegisnetRequest, AegisnetResponse } from "../types"

/**
 * Default socket path for aegisnet.
 */
export const DEFAULT_SOCKET_PATH = "/tmp/aegisnet.sock"

/**
 * Aegisnet client.
 */
export class AegisnetClient {
  private socketPath: string
  private connected: boolean = false

  constructor(socketPath: string = DEFAULT_SOCKET_PATH) {
    this.socketPath = socketPath
  }

  /**
   * Connect to aegisnet.
   */
  async connect(): Promise<boolean> {
    assertCapability("aegisnet", "connecting to aegisnet service")

    // TODO: Implement Unix socket connection
    // For now, stub the connection
    this.connected = true
    return true
  }

  /**
   * Disconnect from aegisnet.
   */
  async disconnect(): Promise<void> {
    this.connected = false
  }

  /**
   * Check if connected.
   */
  isConnected(): boolean {
    return this.connected
  }

  /**
   * Send a request to aegisnet.
   */
  async send(request: AegisnetRequest): Promise<AegisnetResponse> {
    assertCapability("aegisnet", `sending ${request.type} request`)

    if (!this.connected) {
      return {
        success: false,
        error: "Not connected to aegisnet",
      }
    }

    // TODO: Implement actual Unix socket communication
    // For now, return a stub response
    return {
      success: true,
      data: {
        type: request.type,
        message: "Stub response",
      },
    }
  }

  /**
   * Query aegisnet for additional context.
   */
  async query(payload: Record<string, unknown>): Promise<AegisnetResponse> {
    return this.send({
      type: "query",
      payload,
    })
  }

  /**
   * Validate a proposed action with aegisnet.
   */
  async validate(payload: Record<string, unknown>): Promise<AegisnetResponse> {
    return this.send({
      type: "validate",
      payload,
    })
  }

  /**
   * Sync state with aegisnet.
   */
  async sync(payload: Record<string, unknown>): Promise<AegisnetResponse> {
    return this.send({
      type: "sync",
      payload,
    })
  }
}

/**
 * Create a new aegisnet client.
 */
export function createAegisnetClient(
  socketPath: string = DEFAULT_SOCKET_PATH
): AegisnetClient {
  return new AegisnetClient(socketPath)
}

/**
 * Check if aegisnet is available.
 */
export async function checkAegisnetAvailable(
  socketPath: string = DEFAULT_SOCKET_PATH
): Promise<boolean> {
  // TODO: Check if socket exists and is connectable
  const file = Bun.file(socketPath)
  return await file.exists()
}
