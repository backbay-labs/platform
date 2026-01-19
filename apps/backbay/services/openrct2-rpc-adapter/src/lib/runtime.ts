import { randomUUID } from "node:crypto";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import fs from "node:fs/promises";
import { createWriteStream } from "node:fs";
import path from "node:path";
import { env } from "./env";
import { sendTcpJsonRpc, type JsonRpcResponse } from "./tcpClient";

export interface OpenRct2SessionContext {
  sessionId: string;
  runId: string;
  scenarioId?: string;
}

export interface OpenRct2StreamConfig {
  ingress_url?: string;
  ingress_key?: string;
  room_id?: string;
}

export interface OpenRct2SessionStart {
  session_id: string;
  run_id: string;
  scenario_id?: string;
  title_id?: string;
  engine?: string;
  mode?: string;
  asset_pack_hash?: string;
  stream?: OpenRct2StreamConfig;
}

export interface OpenRct2SessionRecord {
  sessionId: string;
  runId: string;
  scenarioId?: string;
  mode?: string;
  rpcHost: string;
  rpcPort: number;
  authToken?: string;
  assetPackHash?: string;
  assetPackPath?: string;
  scenarioPath?: string;
  display?: number;
  runtimeDir: string;
  createdAt: string;
  updatedAt: string;
}

const RPC_READY_TIMEOUT_MS = 15000;

export class OpenRct2RuntimeSession {
  private xvfb?: ChildProcessWithoutNullStreams;
  private openrct2?: ChildProcessWithoutNullStreams;
  private ffmpeg?: ChildProcessWithoutNullStreams;

  constructor(private record: OpenRct2SessionRecord, private stream?: OpenRct2StreamConfig) {}

  get info() {
    return this.record;
  }

  touch() {
    this.record.updatedAt = new Date().toISOString();
  }

  async start() {
    await fs.mkdir(this.record.runtimeDir, { recursive: true });
    await fs.mkdir(path.join(this.record.runtimeDir, "saves"), { recursive: true });
    const logsDir = path.join(this.record.runtimeDir, "logs");
    await fs.mkdir(logsDir, { recursive: true });

    if (env.MODE === "runtime") {
      await this.startDisplay(logsDir);
      await this.startOpenRct2(logsDir);
      if (this.stream?.ingress_url) {
        await this.startStreaming(logsDir);
      }
      await waitForRpcReady({
        host: this.record.rpcHost,
        port: this.record.rpcPort,
        auth: this.record.authToken,
      });
    }

    await fs.writeFile(
      path.join(this.record.runtimeDir, "session.json"),
      JSON.stringify(
        {
          session_id: this.record.sessionId,
          run_id: this.record.runId,
          scenario_id: this.record.scenarioId ?? null,
          mode: this.record.mode ?? null,
          rpc_port: this.record.rpcPort,
          display: this.record.display ?? null,
          asset_pack_hash: this.record.assetPackHash ?? null,
          asset_pack_path: this.record.assetPackPath ?? null,
          scenario_path: this.record.scenarioPath ?? null,
          stream: this.stream ?? null,
          created_at: this.record.createdAt,
        },
        null,
        2
      )
    );
  }

  async stop() {
    await stopProcess(this.ffmpeg);
    await stopProcess(this.openrct2);
    await stopProcess(this.xvfb);
    this.ffmpeg = undefined;
    this.openrct2 = undefined;
    this.xvfb = undefined;
  }

  async sendRpc<T>(method: string, params: Record<string, unknown>): Promise<JsonRpcResponse<T>> {
    this.touch();
    return sendTcpJsonRpc<T>({
      host: this.record.rpcHost,
      port: this.record.rpcPort,
      payload: {
        jsonrpc: "2.0",
        id: randomUUID(),
        method,
        params,
        auth: this.record.authToken,
      },
    });
  }

  private async startDisplay(logsDir: string) {
    const display = this.record.display ?? env.DISPLAY_BASE;
    this.record.display = display;
    const screen = `${env.STREAM_WIDTH}x${env.STREAM_HEIGHT}x24`;
    const logPath = path.join(logsDir, "xvfb.log");
    const xvfb = spawn(env.XVFB_BIN, [`:${display}`, "-screen", "0", screen, "-nolisten", "tcp"], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    xvfb.stdout.pipe(createWriteStream(logPath, { flags: "a" }));
    xvfb.stderr.pipe(createWriteStream(logPath, { flags: "a" }));
    this.xvfb = xvfb;
  }

  private async startOpenRct2(logsDir: string) {
    const assetPath = await resolveAssetPackPath(this.record.assetPackHash);
    await fs.access(assetPath).catch(() => {
      throw new Error(`RCT2 asset path not found: ${assetPath}`);
    });
    this.record.assetPackPath = assetPath;

    const scenarioPath = await resolveScenarioPath(assetPath, this.record.scenarioId);
    this.record.scenarioPath = scenarioPath;

    const args = [
      "--rct2-data-path",
      assetPath,
      "--user-data-path",
      this.record.runtimeDir,
    ];
    if (env.OPENRCT2_DATA_PATH) {
      args.push("--openrct2-data-path", env.OPENRCT2_DATA_PATH);
    }
    if (scenarioPath) {
      args.push(scenarioPath);
    }

    const logPath = path.join(logsDir, "openrct2.log");
    const openrct2 = spawn(env.OPENRCT2_BIN, args, {
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        DISPLAY: this.record.display ? `:${this.record.display}` : process.env.DISPLAY,
        BBRCT_RPC_ENABLED: "1",
        BBRCT_RPC_PORT: String(this.record.rpcPort),
        BBRCT_RPC_MODE: this.record.mode ?? "full",
        ...(this.record.authToken ? { BBRCT_RPC_AUTH_TOKEN: this.record.authToken } : {}),
        BBRCT_RPC_RUN_ID: this.record.runId,
        BBRCT_RPC_SESSION_ID: this.record.sessionId,
        BBRCT_RPC_AUDIT_PATH: path.join(this.record.runtimeDir, "rpc_audit.jsonl"),
      },
    });
    openrct2.stdout.pipe(createWriteStream(logPath, { flags: "a" }));
    openrct2.stderr.pipe(createWriteStream(logPath, { flags: "a" }));
    this.openrct2 = openrct2;
  }

  private async startStreaming(logsDir: string) {
    if (!this.stream?.ingress_url) return;

    const output = buildIngressTarget(this.stream.ingress_url, this.stream.ingress_key);
    if (!output) return;

    await fs.writeFile(
      path.join(this.record.runtimeDir, "stream.json"),
      JSON.stringify(
        {
          room_id: this.stream.room_id ?? null,
          ingress_url: this.stream.ingress_url,
          width: env.STREAM_WIDTH,
          height: env.STREAM_HEIGHT,
          fps: env.STREAM_FPS,
          video_kbps: env.STREAM_VIDEO_KBPS,
          audio_kbps: env.STREAM_AUDIO_KBPS,
        },
        null,
        2
      )
    );

    const logPath = path.join(logsDir, "ffmpeg.log");
    const inputDisplay = this.record.display ? `:${this.record.display}.0` : ":0.0";

    const args = [
      "-y",
      "-f",
      "x11grab",
      "-video_size",
      `${env.STREAM_WIDTH}x${env.STREAM_HEIGHT}`,
      "-framerate",
      String(env.STREAM_FPS),
      "-i",
      inputDisplay,
      "-f",
      "lavfi",
      "-i",
      "anullsrc=channel_layout=stereo:sample_rate=48000",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-tune",
      "zerolatency",
      "-b:v",
      `${env.STREAM_VIDEO_KBPS}k",
      "-maxrate",
      `${env.STREAM_VIDEO_KBPS}k",
      "-bufsize",
      `${env.STREAM_VIDEO_KBPS * 2}k",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      `${env.STREAM_AUDIO_KBPS}k",
      "-f",
      "flv",
      output,
    ];

    const ffmpeg = spawn(env.FFMPEG_BIN, args, {
      stdio: ["ignore", "pipe", "pipe"],
    });
    ffmpeg.stdout.pipe(createWriteStream(logPath, { flags: "a" }));
    ffmpeg.stderr.pipe(createWriteStream(logPath, { flags: "a" }));
    this.ffmpeg = ffmpeg;
  }
}

export class OpenRct2RuntimeManager {
  private sessions = new Map<string, OpenRct2RuntimeSession>();
  private portCursor = env.RPC_PORT_BASE;
  private displayCursor = env.DISPLAY_BASE;
  private queue: Array<{
    input: OpenRct2SessionStart;
    resolve: (session: OpenRct2RuntimeSession) => void;
    reject: (error: Error) => void;
  }> = [];
  private cleanupTimer = setInterval(() => void this.cleanupExpired(), 60_000);

  async startSession(input: OpenRct2SessionStart): Promise<OpenRct2RuntimeSession> {
    const existing = this.sessions.get(input.session_id);
    if (existing) {
      existing.touch();
      return existing;
    }

    if (env.MODE === "runtime" && env.MAX_SESSIONS > 0 && this.sessions.size >= env.MAX_SESSIONS) {
      return new Promise((resolve, reject) => {
        this.queue.push({ input, resolve, reject: (error) => reject(error) });
      });
    }

    return this.startSessionInternal(input);
  }

  private async startSessionInternal(input: OpenRct2SessionStart): Promise<OpenRct2RuntimeSession> {
    const rpcPort = env.MODE === "runtime" ? this.allocatePort() : env.RPC_PORT;
    const record: OpenRct2SessionRecord = {
      sessionId: input.session_id,
      runId: input.run_id,
      scenarioId: input.scenario_id,
      mode: input.mode,
      rpcHost: env.RPC_HOST,
      rpcPort,
      authToken: env.RPC_AUTH_TOKEN || undefined,
      assetPackHash: input.asset_pack_hash,
      display: env.MODE === "runtime" ? this.allocateDisplay() : undefined,
      runtimeDir: path.join(env.RUNTIME_ROOT, input.session_id),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const session = new OpenRct2RuntimeSession(record, input.stream);
    await session.start();
    this.sessions.set(input.session_id, session);
    return session;
  }

  async endSession(sessionId: string) {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    await session.stop();
    this.sessions.delete(sessionId);
    await this.drainQueue();
  }

  async getSession(context: OpenRct2SessionContext): Promise<OpenRct2RuntimeSession | null> {
    const session = this.sessions.get(context.sessionId);
    if (session) {
      session.touch();
      return session;
    }
    return null;
  }

  private allocatePort() {
    const port = this.portCursor;
    this.portCursor += 1;
    return port;
  }

  private allocateDisplay() {
    const display = this.displayCursor;
    this.displayCursor += 1;
    return display;
  }

  private async drainQueue() {
    while (this.queue.length > 0 && this.sessions.size < env.MAX_SESSIONS) {
      const next = this.queue.shift();
      if (!next) return;
      try {
        const session = await this.startSessionInternal(next.input);
        next.resolve(session);
      } catch (error) {
        next.reject(error instanceof Error ? error : new Error("Failed to start session"));
      }
    }
  }

  private async cleanupExpired() {
    if (env.SESSION_TTL_SECONDS <= 0) return;
    const now = Date.now();
    const ttlMs = env.SESSION_TTL_SECONDS * 1000;
    for (const session of this.sessions.values()) {
      const updated = Date.parse(session.info.updatedAt);
      if (!Number.isFinite(updated)) continue;
      if (now - updated > ttlMs) {
        await this.endSession(session.info.sessionId);
      }
    }
  }
}

async function resolveAssetPackPath(assetPackHash?: string) {
  if (assetPackHash) {
    const normalized = assetPackHash.startsWith("0x") ? assetPackHash.slice(2) : assetPackHash;
    const candidate = path.join(env.RCT2_ASSET_ROOT, normalized);
    const candidateOk = await hasRct2Data(candidate);
    if (candidateOk) {
      return candidate;
    }
    const manifestPath = path.join(candidate, "manifest.json");
    try {
      const manifestRaw = await fs.readFile(manifestPath, "utf8");
      const manifest = JSON.parse(manifestRaw) as { source_path?: string };
      if (manifest.source_path) {
        return manifest.source_path;
      }
    } catch {
      // Ignore manifest errors and fall back to candidate directory.
    }
    return candidate;
  }
  if (env.RCT2_DATA_PATH) {
    return env.RCT2_DATA_PATH;
  }
  throw new Error("Missing RCT2 asset pack (asset_pack_hash or OPENRCT2_RCT2_DATA_PATH)");
}

async function resolveScenarioPath(assetPackPath: string, scenarioId?: string) {
  const scenarioDir = path.join(assetPackPath, "Scenarios");
  const candidates = await listScenarioFiles(scenarioDir).catch(() => []);
  const fallback = candidates[0] ?? null;
  if (!scenarioId) return fallback;
  const target = normalizeScenarioId(scenarioId);
  for (const file of candidates) {
    const base = normalizeScenarioId(path.basename(file, path.extname(file)));
    if (base === target) return file;
  }
  return fallback;
}

async function listScenarioFiles(dir: string) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(dir, entry.name))
    .filter((file) => file.toLowerCase().endsWith(".sc6") || file.toLowerCase().endsWith(".sv6"));
}

async function hasRct2Data(root: string) {
  const candidates = [
    path.join(root, "Data", "g1.dat"),
    path.join(root, "data", "g1.dat"),
  ];
  for (const entry of candidates) {
    try {
      await fs.access(entry);
      return true;
    } catch {
      // ignore
    }
  }
  return false;
}

function normalizeScenarioId(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function buildIngressTarget(url: string, key?: string) {
  if (!url) return null;
  if (!key) return url;
  if (url.endsWith("/")) return `${url}${key}`;
  return `${url}/${key}`;
}

async function waitForRpcReady(options: { host: string; port: number; auth?: string }) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < RPC_READY_TIMEOUT_MS) {
    try {
      const response = await sendTcpJsonRpc({
        host: options.host,
        port: options.port,
        payload: {
          jsonrpc: "2.0",
          id: "ping",
          method: "system.ping",
          params: {},
          auth: options.auth,
        },
        timeoutMs: 1500,
      });
      if (!response.error) {
        return;
      }
    } catch {
      // Ignore and retry
    }
    await delay(500);
  }
  throw new Error("OpenRCT2 RPC did not become ready in time");
}

async function stopProcess(process?: ChildProcessWithoutNullStreams) {
  if (!process) return;
  return new Promise<void>((resolve) => {
    process.once("exit", () => resolve());
    process.kill("SIGTERM");
    setTimeout(() => {
      if (!process.killed) {
        process.kill("SIGKILL");
      }
      resolve();
    }, 1500);
  });
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
