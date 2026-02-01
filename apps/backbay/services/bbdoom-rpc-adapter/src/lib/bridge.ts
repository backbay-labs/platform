import path from "node:path";
import { env } from "./env";
import { DoomRuntimeManager, type DoomRuntimeContext, type DoomStreamConfig } from "./runtime";

export interface BridgeResult {
  ok: boolean;
  data?: unknown;
  error?: string;
}

export interface BBDoomBridge {
  observe(method: string, params: Record<string, unknown>, context: DoomRuntimeContext): Promise<BridgeResult>;
  act(method: string, params: Record<string, unknown>, context: DoomRuntimeContext): Promise<BridgeResult>;
  startSession(info: {
    session_id: string;
    run_id: string;
    scenario_id?: string;
    title_id?: string;
    engine?: string;
    mode?: string;
    stream?: DoomStreamConfig;
  }): Promise<BridgeResult>;
  endSession(sessionId: string): Promise<BridgeResult>;
  mode: string;
}

class FileBackedBridge implements BBDoomBridge {
  mode = env.MODE;
  private manager = new DoomRuntimeManager();

  async startSession(info: {
    session_id: string;
    run_id: string;
    scenario_id?: string;
    stream?: DoomStreamConfig;
  }): Promise<BridgeResult> {
    await this.manager.startSession({
      session_id: info.session_id,
      run_id: info.run_id,
      scenario_id: info.scenario_id,
      stream: info.stream,
    });

    return {
      ok: true,
      data: {
        session_id: info.session_id,
        run_id: info.run_id,
        runtime_dir: path.join(env.RUNTIME_ROOT, info.session_id),
        receipts_path: path.join(env.RECEIPTS_ROOT, info.session_id, `${info.run_id}.jsonl`),
        mode: this.mode,
      },
    };
  }

  async endSession(sessionId: string): Promise<BridgeResult> {
    await this.manager.endSession(sessionId);
    return { ok: true };
  }

  async observe(
    method: string,
    params: Record<string, unknown>,
    context: DoomRuntimeContext
  ): Promise<BridgeResult> {
    const session = await this.manager.getSession(context);

    switch (method) {
      case "observe.player":
        return { ok: true, data: await session.observePlayer() };
      case "observe.objectives":
        return {
          ok: true,
          data: await session.observeObjectives({
            include_completed: Boolean(params.include_completed),
          }),
        };
      case "observe.events":
        return {
          ok: true,
          data: await session.observeEvents({
            since: typeof params.since === "number" ? params.since : undefined,
            limit: typeof params.limit === "number" ? params.limit : undefined,
          }),
        };
      default:
        return { ok: false, error: "Unsupported observe method" };
    }
  }

  async act(method: string, params: Record<string, unknown>, context: DoomRuntimeContext): Promise<BridgeResult> {
    const session = await this.manager.getSession(context);
    const result = await session.act(method, params);
    return { ok: result.ok, data: result };
  }
}

export function createBridge(): BBDoomBridge {
  return new FileBackedBridge();
}
