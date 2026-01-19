import net from "node:net";

export interface JsonRpcPayload {
  jsonrpc: "2.0";
  id: string | number | null;
  method: string;
  params?: Record<string, unknown>;
  auth?: string;
}

export interface JsonRpcResponse<T = unknown> {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: T;
  error?: { code: number; message: string; data?: unknown };
}

export async function sendTcpJsonRpc<T>(options: {
  host: string;
  port: number;
  payload: JsonRpcPayload;
  timeoutMs?: number;
}): Promise<JsonRpcResponse<T>> {
  const timeoutMs = options.timeoutMs ?? 5000;

  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: options.host, port: options.port });
    let buffer = "";
    let settled = false;

    const finish = (error?: Error, response?: JsonRpcResponse<T>) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (error) {
        reject(error);
      } else if (response) {
        resolve(response);
      } else {
        reject(new Error("No response from OpenRCT2 RPC"));
      }
    };

    socket.setTimeout(timeoutMs, () => {
      finish(new Error("OpenRCT2 RPC timeout"));
    });

    socket.on("connect", () => {
      const payload = JSON.stringify(options.payload);
      socket.write(`${payload}\n`);
    });

    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      let newline = buffer.indexOf("\n");
      while (newline !== -1) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf("\n");
        if (!line) {
          continue;
        }
        try {
          const response = JSON.parse(line) as JsonRpcResponse<T>;
          finish(undefined, response);
          return;
        } catch (error) {
          finish(error instanceof Error ? error : new Error("Failed to parse OpenRCT2 RPC response"));
          return;
        }
      }
    });

    socket.on("error", (error) => {
      finish(error instanceof Error ? error : new Error("OpenRCT2 RPC socket error"));
    });

    socket.on("close", () => {
      if (!settled) {
        finish(new Error("OpenRCT2 RPC socket closed"));
      }
    });
  });
}
