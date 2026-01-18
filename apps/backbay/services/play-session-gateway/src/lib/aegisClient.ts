import net from "node:net";
import { env } from "./env";

export interface AegisSecurityPolicy {
  egress_mode: "deny_all" | "allowlist" | "open";
  allowed_domains: string[];
  allowed_ip_cidrs?: string[];
  deny_domains?: string[];
  allowed_write_roots?: string[];
  forbidden_paths?: string[];
  deny_exec_patterns?: string[];
  allow_tools?: string[];
  secret_patterns?: string[];
  max_runtime_seconds?: number;
  max_output_bytes?: number;
}

export interface AegisRunHandle {
  run_id: string;
  status: string;
}

export interface AegisLedgerRoot {
  run_id: string;
  root_hash: string;
  event_count: number;
  violation_count: number;
}

export interface AegisExecutionEvent {
  event_id: string;
  event_type: "tool_call" | "file_read" | "file_write" | "command_exec" | "network_egress" | "secret_access" | "patch_apply";
  timestamp: string;
  run_id: string;
  data: {
    tool_name?: string;
    parameters?: Record<string, unknown>;
    [key: string]: unknown;
  };
}

export class AegisClient {
  private socketPath: string;
  private requestId = 1;

  constructor(socketPath = env.AEGIS_SOCKET_PATH) {
    this.socketPath = socketPath;
  }

  async createRun(runId: string, policy?: AegisSecurityPolicy, mode: "local" | "microvm" = "local") {
    return this.sendRpc<AegisRunHandle>("aegis.create_run", {
      run_id: runId,
      policy,
      mode,
    });
  }

  async recordEvent(event: AegisExecutionEvent) {
    return this.sendRpc("aegis.record_event", { event });
  }

  async completeRun(runId: string, status = "completed") {
    return this.sendRpc<AegisLedgerRoot>("aegis.complete_run", {
      run_id: runId,
      status,
    });
  }

  async verifyIntegrity(runId: string) {
    return this.sendRpc("aegis.verify_integrity", { run_id: runId });
  }

  private async sendRpc<T = unknown>(method: string, params: Record<string, unknown>) {
    const id = this.requestId++;
    const payload = JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n";

    return new Promise<T>((resolve, reject) => {
      const socket = net.createConnection({ path: this.socketPath }, () => {
        socket.write(payload);
      });

      let buffer = "";

      socket.on("data", (data) => {
        buffer += data.toString();
        const newlineIndex = buffer.indexOf("\n");
        if (newlineIndex === -1) return;
        const line = buffer.slice(0, newlineIndex);
        buffer = buffer.slice(newlineIndex + 1);
        socket.end();

        try {
          const response = JSON.parse(line);
          if (response.error) {
            reject(new Error(response.error.message || "Aegis error"));
            return;
          }
          resolve(response.result as T);
        } catch (error) {
          reject(error instanceof Error ? error : new Error("Failed to parse Aegis response"));
        }
      });

      socket.on("error", (err) => {
        reject(err);
      });
    });
  }
}
