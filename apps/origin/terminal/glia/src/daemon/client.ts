/**
 * Glia Daemon Client
 *
 * Simple request/response client for the local Glia daemon.
 */

import net from "node:net"
import { randomUUID } from "node:crypto"

import { DaemonResponse, DEFAULT_GLIA_DAEMON_SOCKET, type DaemonRequest } from "./protocol"

export interface DaemonClientOptions {
  socketPath?: string
  timeoutMs?: number
}

export async function requestDaemon(
  method: string,
  params?: unknown,
  options: DaemonClientOptions = {}
): Promise<DaemonResponse> {
  const socketPath = options.socketPath ?? DEFAULT_GLIA_DAEMON_SOCKET
  const timeoutMs = options.timeoutMs ?? 1500

  const req: DaemonRequest = { id: randomUUID(), method, params }

  return await new Promise<DaemonResponse>((resolve) => {
    const socket = net.connect({ path: socketPath })
    socket.setEncoding("utf8")

    const timer = setTimeout(() => {
      socket.destroy()
      resolve({
        id: req.id,
        ok: false,
        error: { code: "TIMEOUT", message: `Daemon request timed out after ${timeoutMs}ms` },
      })
    }, timeoutMs)

    let buffer = ""

    socket.on("error", (err) => {
      clearTimeout(timer)
      resolve({
        id: req.id,
        ok: false,
        error: { code: "CONNECTION_ERROR", message: err.message },
      })
    })

    socket.on("data", (chunk: string) => {
      buffer += chunk
      const newline = buffer.indexOf("\n")
      if (newline === -1) return

      const line = buffer.slice(0, newline).trim()
      clearTimeout(timer)
      socket.end()

      if (!line) {
        resolve({ id: req.id, ok: false, error: { code: "BAD_RESPONSE", message: "Empty response" } })
        return
      }

      try {
        const parsed: unknown = JSON.parse(line)
        const parsedResp = DaemonResponse.safeParse(parsed)
        if (!parsedResp.success) {
          resolve({
            id: req.id,
            ok: false,
            error: { code: "BAD_RESPONSE", message: "Response schema mismatch", details: parsedResp.error.flatten() },
          })
          return
        }
        resolve(parsedResp.data)
      } catch (err) {
        resolve({
          id: req.id,
          ok: false,
          error: { code: "BAD_RESPONSE", message: err instanceof Error ? err.message : String(err) },
        })
      }
    })

    socket.on("connect", () => {
      socket.write(JSON.stringify(req) + "\n")
    })
  })
}

