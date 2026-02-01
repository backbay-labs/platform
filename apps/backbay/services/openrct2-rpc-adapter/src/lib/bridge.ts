import { env } from "./env";
import { act as mockAct, observe as mockObserve } from "./mockState";
import { OpenRct2RuntimeManager, type OpenRct2SessionContext, type OpenRct2SessionStart } from "./runtime";
import { sendTcpJsonRpc } from "./tcpClient";

export interface BridgeResult {
  ok: boolean;
  data?: unknown;
  error?: string;
}

export interface OpenRct2Bridge {
  observe(method: string, params: Record<string, unknown>, context: OpenRct2SessionContext): Promise<BridgeResult>;
  act(method: string, params: Record<string, unknown>, context: OpenRct2SessionContext): Promise<BridgeResult>;
  startSession(info: OpenRct2SessionStart): Promise<BridgeResult>;
  endSession(sessionId: string): Promise<BridgeResult>;
  mode: string;
}

class MockOpenRct2Bridge implements OpenRct2Bridge {
  mode = "mock";

  async observe(method: string, params: Record<string, unknown>): Promise<BridgeResult> {
    return { ok: true, data: mockObserve(method, params) };
  }

  async act(method: string, params: Record<string, unknown>): Promise<BridgeResult> {
    const response = mockAct(method, params);
    if (response.ok === false) {
      return { ok: false, error: response.error ?? "Action rejected", data: response };
    }
    return { ok: true, data: response };
  }

  async startSession(info: OpenRct2SessionStart): Promise<BridgeResult> {
    return { ok: true, data: { session_id: info.session_id, run_id: info.run_id, mode: this.mode } };
  }

  async endSession(sessionId: string): Promise<BridgeResult> {
    return { ok: true, data: { session_id: sessionId } };
  }
}

class DirectOpenRct2Bridge implements OpenRct2Bridge {
  mode = "direct";

  async observe(method: string, params: Record<string, unknown>): Promise<BridgeResult> {
    return this.send(method, params);
  }

  async act(method: string, params: Record<string, unknown>): Promise<BridgeResult> {
    return this.send(method, params);
  }

  async startSession(info: OpenRct2SessionStart): Promise<BridgeResult> {
    return { ok: true, data: { session_id: info.session_id, run_id: info.run_id, mode: this.mode } };
  }

  async endSession(sessionId: string): Promise<BridgeResult> {
    return { ok: true, data: { session_id: sessionId } };
  }

  private async send(method: string, params: Record<string, unknown>): Promise<BridgeResult> {
    const response = await sendTcpJsonRpc({
      host: env.RPC_HOST,
      port: env.RPC_PORT,
      payload: {
        jsonrpc: "2.0",
        id: Date.now(),
        method,
        params,
        auth: env.RPC_AUTH_TOKEN || undefined,
      },
    });

    if (response.error) {
      return { ok: false, error: response.error.message, data: response.error.data };
    }

    return { ok: true, data: response.result ?? null };
  }
}

class RuntimeOpenRct2Bridge implements OpenRct2Bridge {
  mode = "runtime";
  private manager = new OpenRct2RuntimeManager();

  async startSession(info: OpenRct2SessionStart): Promise<BridgeResult> {
    const session = await this.manager.startSession(info);
    return {
      ok: true,
      data: {
        session_id: session.info.sessionId,
        run_id: session.info.runId,
        rpc_host: session.info.rpcHost,
        rpc_port: session.info.rpcPort,
        display: session.info.display,
        mode: info.mode ?? "runtime",
        stream: info.stream,
      },
    };
  }

  async endSession(sessionId: string): Promise<BridgeResult> {
    await this.manager.endSession(sessionId);
    return { ok: true, data: { session_id: sessionId } };
  }

  async observe(method: string, params: Record<string, unknown>, context: OpenRct2SessionContext): Promise<BridgeResult> {
    const session = await this.manager.getSession(context);
    if (!session) {
      return { ok: false, error: "Session not found" };
    }

    const response = await session.sendRpc(method, params);
    if (response.error) {
      return { ok: false, error: response.error.message, data: response.error.data };
    }
    return { ok: true, data: response.result ?? null };
  }

  async act(method: string, params: Record<string, unknown>, context: OpenRct2SessionContext): Promise<BridgeResult> {
    const session = await this.manager.getSession(context);
    if (!session) {
      return { ok: false, error: "Session not found" };
    }

    const response = await session.sendRpc(method, params);
    if (response.error) {
      return { ok: false, error: response.error.message, data: response.error.data };
    }
    return { ok: true, data: response.result ?? null };
  }
}

export function createBridge(): OpenRct2Bridge {
  const mode = env.MODE || (env.RPC_HOST ? "direct" : "mock");
  if (mode === "runtime") {
    return new RuntimeOpenRct2Bridge();
  }
  if (mode === "direct") {
    return new DirectOpenRct2Bridge();
  }
  return new MockOpenRct2Bridge();
}
