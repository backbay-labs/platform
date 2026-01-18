import { env } from "./env";
import { act, observe } from "./mockState";

export interface BridgeResult {
  ok: boolean;
  data?: unknown;
  error?: string;
}

export interface OpenRct2Bridge {
  observe(method: string, params: Record<string, unknown>): Promise<BridgeResult>;
  act(method: string, params: Record<string, unknown>): Promise<BridgeResult>;
  mode: "mock" | "control";
}

class MockOpenRct2Bridge implements OpenRct2Bridge {
  mode: "mock" = "mock";

  async observe(method: string, params: Record<string, unknown>): Promise<BridgeResult> {
    return { ok: true, data: observe(method, params) };
  }

  async act(method: string, params: Record<string, unknown>): Promise<BridgeResult> {
    const response = act(method, params);
    if (response.ok === false) {
      return { ok: false, error: response.error ?? "Action rejected", data: response };
    }
    return { ok: true, data: response };
  }
}

class ControlBridge implements OpenRct2Bridge {
  mode: "control" = "control";

  constructor(private baseUrl: string, private token?: string) {}

  async observe(method: string, params: Record<string, unknown>): Promise<BridgeResult> {
    return this.sendCommand(method, params);
  }

  async act(method: string, params: Record<string, unknown>): Promise<BridgeResult> {
    return this.sendCommand(method, params);
  }

  private async sendCommand(method: string, params: Record<string, unknown>): Promise<BridgeResult> {
    const response = await fetch(`${this.baseUrl}/control`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(this.token ? { authorization: `Bearer ${this.token}` } : {}),
      },
      body: JSON.stringify({
        command: toControlCommand(method),
        params,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      return { ok: false, error: errorText || "Control bridge failed" };
    }

    const data = await response.json().catch(() => ({}));
    return { ok: true, data };
  }
}

export function createBridge(): OpenRct2Bridge {
  if (env.CONTROL_URL) {
    return new ControlBridge(env.CONTROL_URL, env.CONTROL_TOKEN);
  }
  return new MockOpenRct2Bridge();
}

function toControlCommand(method: string) {
  const [domain, ...rest] = method.split(".");
  return `${domain} ${rest.join(".")}`;
}
