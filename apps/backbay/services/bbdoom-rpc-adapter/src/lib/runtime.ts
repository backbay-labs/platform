import { createHash, randomUUID } from "node:crypto";
import { spawn, type ChildProcessWithoutNullStreams, type ChildProcess } from "node:child_process";
import fs from "node:fs/promises";
import { createWriteStream } from "node:fs";
import path from "node:path";
import { env } from "./env";

export interface DoomPlayerState {
  tick: number;
  position: { x: number; y: number; z: number };
  angle: { yaw: number; pitch: number };
  health: number;
  armor: number;
  ammo: { bullets: number; shells: number; rockets: number; cells: number };
  weapon: string;
  autopilot: boolean;
}

export type ObjectiveStatus = "pending" | "complete" | "failed";

export interface DoomObjective {
  id: string;
  description: string;
  status: ObjectiveStatus;
  progress?: number;
}

export interface DoomObjectivesState {
  scenario_id: string;
  title: string;
  objectives: DoomObjective[];
  tick: number;
}

export interface DoomObservation {
  tick: number;
  player: DoomPlayerState;
  objectives: DoomObjectivesState;
  timestamp: string;
}

export interface DoomEvent {
  id: number;
  type: string;
  message: string;
  tick: number;
  timestamp: string;
  data?: Record<string, unknown>;
}

export interface DoomRuntimeContext {
  sessionId: string;
  runId: string;
  scenarioId?: string;
}

export interface DoomStreamConfig {
  ingress_url?: string;
  ingress_key?: string;
  room_id?: string;
}

export interface DoomSessionStart {
  session_id: string;
  run_id: string;
  scenario_id?: string;
  title_id?: string;
  engine?: string;
  mode?: string;
  stream?: DoomStreamConfig;
}

export interface DoomRuntimeStateFile {
  ready?: boolean;
  session_id?: string;
  run_id?: string;
  scenario_id?: string;
  tick?: number;
  last_command_line?: number;
  last_command_id?: string;
  pending_move_ticks?: number;
  timestamp?: string;
}

export interface ActResult {
  ok: boolean;
  tick: number;
  message?: string;
}

interface DoomSessionRecord {
  sessionId: string;
  runId: string;
  scenarioId?: string;
  mode?: string;
  runtimeDir: string;
  display?: number;
  createdAt: string;
  updatedAt: string;
}

const DEFAULT_SCENARIO = "aegis_drill";
const DEFAULT_OBJECTIVES: DoomObjective[] = [
  {
    id: "reach_console",
    description: "Locate the Aegis console in the drill chamber.",
    status: "pending",
  },
  {
    id: "power_drill",
    description: "Power the Aegis Drill and hold position.",
    status: "pending",
  },
  {
    id: "extract_core",
    description: "Extract the data core and return to the lift.",
    status: "pending",
  },
];

export class DoomRuntimeManager {
  private sessions = new Map<string, DoomRuntimeSession>();
  private displayCursor = env.DISPLAY_BASE;
  private cleanupTimer = setInterval(() => void this.cleanupExpired(), 60_000);

  private allocateDisplay() {
    const display = this.displayCursor;
    this.displayCursor += 1;
    return display;
  }

  async startSession(input: DoomSessionStart): Promise<DoomRuntimeSession> {
    const existing = this.sessions.get(input.session_id);
    if (existing) {
      existing.touch();
      return existing;
    }

    const display = env.MODE !== "mock" ? this.allocateDisplay() : undefined;

    const record: DoomSessionRecord = {
      sessionId: input.session_id,
      runId: input.run_id,
      scenarioId: input.scenario_id,
      mode: input.mode,
      runtimeDir: path.join(env.RUNTIME_ROOT, input.session_id),
      display,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const session = new DoomRuntimeSession(record, input.stream);
    await session.start();
    this.sessions.set(input.session_id, session);
    return session;
  }

  async getSession(context: DoomRuntimeContext) {
    const existing = this.sessions.get(context.sessionId);
    if (existing) {
      existing.touch();
      return existing;
    }

    return this.startSession({
      session_id: context.sessionId,
      run_id: context.runId,
      scenario_id: context.scenarioId,
    });
  }

  async endSession(sessionId: string) {
    const session = this.sessions.get(sessionId);
    if (session) {
      await session.stop();
      this.sessions.delete(sessionId);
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

export class DoomRuntimeSession {
  private runtimeDir: string;
  private commandsPath: string;
  private observationPath: string;
  private eventsPath: string;
  private receiptsPath: string;
  private statePath: string;
  private sessionPath: string;
  private streamPath: string;
  private state: DoomObservation;
  private events: DoomEvent[] = [];
  private liveState?: DoomRuntimeStateFile;
  private process?: ChildProcess;
  private xvfb?: ChildProcess;
  private ffmpeg?: ChildProcess;
  private display?: number;

  constructor(private record: DoomSessionRecord, private stream?: DoomStreamConfig) {
    this.runtimeDir = record.runtimeDir;
    this.commandsPath = path.join(this.runtimeDir, "commands.jsonl");
    this.observationPath = path.join(this.runtimeDir, "observations.json");
    this.eventsPath = path.join(this.runtimeDir, "events.json");
    this.receiptsPath = path.join(env.RECEIPTS_ROOT, record.sessionId, `${record.runId}.jsonl`);
    this.statePath = path.join(this.runtimeDir, "state.json");
    this.sessionPath = path.join(this.runtimeDir, "session.json");
    this.streamPath = path.join(this.runtimeDir, "stream.json");
    this.display = record.display;

    this.state = buildInitialObservation(record.scenarioId);
  }

  get info() {
    return this.record;
  }

  touch() {
    this.record.updatedAt = new Date().toISOString();
  }

  async start() {
    await fs.mkdir(this.runtimeDir, { recursive: true });
    await fs.mkdir(path.dirname(this.receiptsPath), { recursive: true });
    const logsDir = path.join(this.runtimeDir, "logs");
    await fs.mkdir(logsDir, { recursive: true });

    await touchFile(this.commandsPath);

    const existingObservation = await readJsonFile<DoomObservation>(this.observationPath);
    if (existingObservation) {
      this.state = existingObservation;
    } else if (env.MODE === "mock") {
      await this.writeObservation();
    }

    const existingEvents = await readJsonFile<{ events: DoomEvent[] }>(this.eventsPath);
    if (existingEvents?.events) {
      this.events = existingEvents.events;
    } else if (env.MODE === "mock") {
      await this.writeEvents();
    }

    if (env.MODE !== "mock") {
      await this.startDisplay(logsDir);
      await this.startGzdoom(logsDir);
      if (this.stream?.ingress_url) {
        await this.startStreaming(logsDir);
      }
      this.liveState = await waitForReadyState(this.statePath, {
        timeoutMs: env.READY_TIMEOUT_MS,
        sessionId: this.record.sessionId,
      });
    } else {
      await this.writeState({
        ready: true,
        session_id: this.record.sessionId,
        run_id: this.record.runId,
        scenario_id: this.record.scenarioId ?? DEFAULT_SCENARIO,
        tick: this.state.tick,
        last_command_line: 0,
        last_command_id: "",
        pending_move_ticks: 0,
      });
    }

    if (this.stream?.ingress_url) {
      await this.writeStreamMetadata();
    }

    await this.writeSessionMetadata();
  }

  async stop() {
    await stopProcess(this.ffmpeg);
    await stopProcess(this.process);
    await stopProcess(this.xvfb);
    this.ffmpeg = undefined;
    this.process = undefined;
    this.xvfb = undefined;
    if (env.MODE === "mock") {
      await this.writeObservation();
      await this.writeEvents();
    }
  }

  async observePlayer() {
    const observation = await this.readObservation();
    return observation.player;
  }

  async observeObjectives(params: { include_completed?: boolean }) {
    const observation = await this.readObservation();
    if (params.include_completed) {
      return observation.objectives;
    }
    return {
      ...observation.objectives,
      objectives: observation.objectives.objectives.filter((objective) => objective.status !== "complete"),
    };
  }

  async observeEvents(params: { since?: number; limit?: number }) {
    const events = await this.readEvents();
    const since = typeof params.since === "number" ? params.since : 0;
    const filtered = events.filter((event) => event.id >= since);
    const limit = typeof params.limit === "number" ? params.limit : filtered.length;
    return { events: filtered.slice(0, limit) };
  }

  async act(method: string, params: Record<string, unknown>): Promise<ActResult> {
    const preState = await this.snapshotState();
    await this.appendCommand({ method, params });

    if (env.MODE === "mock") {
      this.applyAction(method, params);
      await this.writeObservation();
      await this.writeEvents();
    } else {
      await delay(env.ACTION_DELAY_MS);
    }

    const postState = await this.snapshotState();
    await this.appendReceipt(method, params, preState, postState);

    return { ok: true, tick: postState.player.tick, message: "command queued" };
  }

  private async startDisplay(logsDir: string) {
    const display = this.display ?? env.DISPLAY_BASE;
    this.display = display;
    const screen = `${env.STREAM_WIDTH}x${env.STREAM_HEIGHT}x24`;
    const logPath = path.join(logsDir, "xvfb.log");
    const xvfb = spawn(env.XVFB_BIN, [`:${display}`, "-screen", "0", screen, "-nolisten", "tcp"], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    xvfb.stdout.pipe(createWriteStream(logPath, { flags: "a" }));
    xvfb.stderr.pipe(createWriteStream(logPath, { flags: "a" }));
    this.xvfb = xvfb;
    // Give Xvfb a moment to start
    await delay(500);
  }

  private async startGzdoom(logsDir: string) {
    if (!env.GZDOOM_BIN) {
      throw new Error("GZDOOM_BIN is required for live mode");
    }
    if (!env.FREEDOOM_IWAD) {
      throw new Error("FREEDOOM_IWAD is required for live mode");
    }
    await fs.access(env.FREEDOOM_IWAD).catch(() => {
      throw new Error(`FREEDOOM_IWAD not found: ${env.FREEDOOM_IWAD}`);
    });
    await fs.access(env.BB_DOOM_MOD).catch(() => {
      throw new Error(`BBDOOM_MOD not found: ${env.BB_DOOM_MOD}`);
    });

    const args = buildGzdoomArgs({
      iwad: env.FREEDOOM_IWAD,
      mod: env.BB_DOOM_MOD,
      sessionId: this.record.sessionId,
      scenarioId: this.record.scenarioId,
      runtimeRoot: env.RUNTIME_ROOT,
      extraArgs: env.GZDOOM_ARGS,
    });

    const logPath = path.join(logsDir, "gzdoom.log");
    const gzdoom = spawn(env.GZDOOM_BIN, args, {
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        DISPLAY: this.display ? `:${this.display}` : process.env.DISPLAY,
      },
    });
    gzdoom.stdout.pipe(createWriteStream(logPath, { flags: "a" }));
    gzdoom.stderr.pipe(createWriteStream(logPath, { flags: "a" }));
    this.process = gzdoom;
  }

  private async writeStreamMetadata() {
    if (!this.stream?.ingress_url) return;
    const payload = {
      room_id: this.stream.room_id ?? null,
      ingress_url: this.stream.ingress_url,
      ingress_key: this.stream.ingress_key ?? null,
      width: env.STREAM_WIDTH,
      height: env.STREAM_HEIGHT,
      fps: env.STREAM_FPS,
      video_kbps: env.STREAM_VIDEO_KBPS,
      audio_kbps: env.STREAM_AUDIO_KBPS,
      created_at: new Date().toISOString(),
    };
    await fs.writeFile(this.streamPath, JSON.stringify(payload, null, 2), "utf8");
  }

  private async startStreaming(logsDir: string) {
    if (!this.stream?.ingress_url) return;

    const output = buildIngressTarget(this.stream.ingress_url, this.stream.ingress_key);
    if (!output) return;

    const logPath = path.join(logsDir, "ffmpeg.log");
    const inputDisplay = this.display ? `:${this.display}.0` : ":0.0";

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
      `${env.STREAM_VIDEO_KBPS}k`,
      "-maxrate",
      `${env.STREAM_VIDEO_KBPS}k`,
      "-bufsize",
      `${env.STREAM_VIDEO_KBPS * 2}k`,
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      `${env.STREAM_AUDIO_KBPS}k`,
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

  private async writeSessionMetadata() {
    const payload = {
      session_id: this.record.sessionId,
      run_id: this.record.runId,
      scenario_id: this.record.scenarioId ?? null,
      mode: this.record.mode ?? env.MODE,
      runtime_dir: this.runtimeDir,
      commands_path: this.commandsPath,
      observation_path: this.observationPath,
      events_path: this.eventsPath,
      state_path: this.statePath,
      receipts_path: this.receiptsPath,
      stream: this.stream ?? null,
      gzdoom_pid: this.process?.pid ?? null,
      created_at: this.record.createdAt,
    };
    await fs.writeFile(this.sessionPath, JSON.stringify(payload, null, 2), "utf8");
  }

  private async snapshotState() {
    const observation = await this.readObservation();
    return cloneState({
      player: observation.player,
      objectives: observation.objectives,
    });
  }

  private async readObservation() {
    if (env.MODE !== "mock") {
      const observation = await readJsonFile<DoomObservation>(this.observationPath);
      if (observation) {
        this.state = observation;
      }
      this.liveState = await this.readState();
    }
    return this.state;
  }

  private async readEvents() {
    if (env.MODE !== "mock") {
      const payload = await readJsonFile<{ events: DoomEvent[] }>(this.eventsPath);
      if (payload?.events) {
        this.events = payload.events;
      }
      this.liveState = await this.readState();
    }
    return this.events;
  }

  private async readState() {
    if (env.MODE === "mock") return this.liveState;
    const state = await readJsonFile<DoomRuntimeStateFile>(this.statePath);
    if (state) {
      this.liveState = state;
    }
    return this.liveState;
  }

  private applyAction(method: string, params: Record<string, unknown>) {
    const tick = bumpTick(this.state);

    switch (method) {
      case "act.move":
        this.applyMove(params);
        this.recordEvent({
          type: "move",
          message: "Movement executed",
          tick,
          data: params,
        });
        break;
      case "act.look":
        this.applyLook(params);
        this.recordEvent({
          type: "look",
          message: "View adjusted",
          tick,
          data: params,
        });
        break;
      case "act.fire":
        this.applyFire(params);
        this.recordEvent({
          type: "fire",
          message: "Weapon fired",
          tick,
          data: params,
        });
        break;
      case "act.use":
        this.applyUse(params);
        this.recordEvent({
          type: "use",
          message: "Interaction triggered",
          tick,
          data: params,
        });
        break;
      case "act.switchWeapon":
        this.applySwitchWeapon(params);
        this.recordEvent({
          type: "weapon",
          message: `Switched weapon to ${this.state.player.weapon}`,
          tick,
          data: params,
        });
        break;
      case "act.toggleAutopilot":
        this.applyToggleAutopilot(params);
        this.recordEvent({
          type: "autopilot",
          message: this.state.player.autopilot ? "Autopilot enabled" : "Autopilot disabled",
          tick,
          data: params,
        });
        break;
      default:
        this.recordEvent({
          type: "unknown",
          message: `Unknown action: ${method}`,
          tick,
          data: params,
        });
        break;
    }
  }

  private applyMove(params: Record<string, unknown>) {
    const direction = typeof params.direction === "string" ? params.direction : "";
    const forward = typeof params.forward === "number"
      ? params.forward
      : direction === "forward"
        ? 1
        : direction === "back"
          ? -1
          : 0;
    const strafe = typeof params.strafe === "number"
      ? params.strafe
      : direction === "left" || direction === "strafe_left"
        ? -1
        : direction === "right" || direction === "strafe_right"
          ? 1
          : 0;
    const up = typeof params.up === "number"
      ? params.up
      : direction === "up"
        ? 1
        : direction === "down"
          ? -1
          : 0;
    const durationMs = typeof params.duration_ms === "number" ? params.duration_ms : 200;
    const speed = typeof params.speed === "number" ? params.speed : 1;
    const delta = (durationMs / 1000) * speed;

    const yawRadians = (this.state.player.angle.yaw * Math.PI) / 180;
    const cos = Math.cos(yawRadians);
    const sin = Math.sin(yawRadians);

    this.state.player.position.x = roundTo(
      this.state.player.position.x + (forward * cos - strafe * sin) * delta,
      4
    );
    this.state.player.position.y = roundTo(
      this.state.player.position.y + (forward * sin + strafe * cos) * delta,
      4
    );
    this.state.player.position.z = roundTo(this.state.player.position.z + up * delta, 4);
  }

  private applyLook(params: Record<string, unknown>) {
    const yawDelta = typeof params.yaw_delta === "number" ? params.yaw_delta : 0;
    const pitchDelta = typeof params.pitch_delta === "number" ? params.pitch_delta : 0;

    this.state.player.angle.yaw = wrapAngle(this.state.player.angle.yaw + yawDelta);
    this.state.player.angle.pitch = clamp(this.state.player.angle.pitch + pitchDelta, -80, 80);
  }

  private applyFire(_params: Record<string, unknown>) {
    const ammo = this.state.player.ammo;
    if (ammo.bullets > 0) {
      ammo.bullets -= 1;
    }
  }

  private applyUse(params: Record<string, unknown>) {
    const target = typeof params.target === "string" ? params.target : "console";
    const objectives = this.state.objectives.objectives;
    if (target === "console" && objectives[0]?.status === "pending") {
      objectives[0].status = "complete";
    } else if (target === "drill" && objectives[1]?.status === "pending") {
      objectives[1].status = "complete";
    } else if (target === "core" && objectives[2]?.status === "pending") {
      objectives[2].status = "complete";
    }
  }

  private applySwitchWeapon(params: Record<string, unknown>) {
    const weapon = typeof params.weapon === "string" ? params.weapon : "pistol";
    this.state.player.weapon = weapon;
  }

  private applyToggleAutopilot(params: Record<string, unknown>) {
    if (typeof params.enabled === "boolean") {
      this.state.player.autopilot = params.enabled;
    } else {
      this.state.player.autopilot = !this.state.player.autopilot;
    }
  }

  private async appendCommand(command: { method: string; params: Record<string, unknown> }) {
    const record = {
      id: randomUUID(),
      session_id: this.record.sessionId,
      run_id: this.record.runId,
      timestamp: new Date().toISOString(),
      ...command,
    };
    await fs.appendFile(this.commandsPath, `${JSON.stringify(record)}\n`, "utf8");
  }

  private async appendReceipt(
    method: string,
    params: Record<string, unknown>,
    preState: { player: DoomPlayerState; objectives: DoomObjectivesState },
    postState: { player: DoomPlayerState; objectives: DoomObjectivesState }
  ) {
    const preHash = hashState(preState);
    const postHash = hashState(postState);
    const record = {
      id: randomUUID(),
      session_id: this.record.sessionId,
      run_id: this.record.runId,
      timestamp: new Date().toISOString(),
      method,
      params,
      pre_state: preState,
      post_state: postState,
      pre_hash: preHash,
      post_hash: postHash,
    };
    await fs.appendFile(this.receiptsPath, `${JSON.stringify(record)}\n`, "utf8");
  }

  private recordEvent(event: { type: string; message: string; tick: number; data?: Record<string, unknown> }) {
    this.events.push({
      id: this.events.length,
      type: event.type,
      message: event.message,
      tick: event.tick,
      timestamp: new Date().toISOString(),
      data: event.data,
    });
  }

  private async writeObservation() {
    const payload: DoomObservation = {
      ...this.state,
      timestamp: new Date().toISOString(),
    };
    await fs.writeFile(this.observationPath, JSON.stringify(payload, null, 2), "utf8");
  }

  private async writeEvents() {
    const payload = { events: this.events };
    await fs.writeFile(this.eventsPath, JSON.stringify(payload, null, 2), "utf8");
  }

  private async writeState(state: DoomRuntimeStateFile) {
    const payload = {
      ...state,
      timestamp: new Date().toISOString(),
    };
    await fs.writeFile(this.statePath, JSON.stringify(payload, null, 2), "utf8");
  }
}

function buildInitialObservation(scenarioId?: string): DoomObservation {
  const scenario = scenarioId ?? DEFAULT_SCENARIO;
  return {
    tick: 0,
    timestamp: new Date().toISOString(),
    player: {
      tick: 0,
      position: { x: 0, y: 0, z: 0 },
      angle: { yaw: 0, pitch: 0 },
      health: 100,
      armor: 0,
      ammo: { bullets: 50, shells: 0, rockets: 0, cells: 0 },
      weapon: "pistol",
      autopilot: false,
    },
    objectives: {
      scenario_id: scenario,
      title: "Aegis Drill",
      objectives: DEFAULT_OBJECTIVES.map((objective) => ({ ...objective })),
      tick: 0,
    },
  };
}

function bumpTick(state: DoomObservation) {
  state.tick += 1;
  state.player.tick = state.tick;
  state.objectives.tick = state.tick;
  return state.tick;
}

function hashState(state: { player: DoomPlayerState; objectives: DoomObjectivesState }) {
  const canonical = stableStringify(state);
  return `0x${createHash("sha256").update(canonical).digest("hex")}`;
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
  const body = entries.map(([key, val]) => `${JSON.stringify(key)}:${stableStringify(val)}`).join(",");
  return `{${body}}`;
}

function roundTo(value: number, digits: number) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function wrapAngle(value: number) {
  let result = value % 360;
  if (result < 0) result += 360;
  return result;
}

async function readJsonFile<T>(filePath: string): Promise<T | null> {
  try {
    const payload = await fs.readFile(filePath, "utf8");
    return JSON.parse(payload) as T;
  } catch {
    return null;
  }
}

async function waitForReadyState(
  statePath: string,
  options: { timeoutMs: number; sessionId?: string }
): Promise<DoomRuntimeStateFile> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < options.timeoutMs) {
    const state = await readJsonFile<DoomRuntimeStateFile>(statePath);
    if (state?.ready) {
      if (options.sessionId && state.session_id && state.session_id !== options.sessionId) {
        await delay(300);
        continue;
      }
      return state;
    }
    await delay(300);
  }
  throw new Error("BB DOOM runtime did not report ready state in time");
}

async function stopProcess(process?: ChildProcess) {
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

async function touchFile(filePath: string) {
  try {
    await fs.access(filePath);
  } catch {
    await fs.writeFile(filePath, "", "utf8");
  }
}

function buildGzdoomArgs(options: {
  iwad: string;
  mod: string;
  sessionId: string;
  scenarioId?: string;
  runtimeRoot: string;
  extraArgs?: string;
}) {
  const scenario = options.scenarioId ?? DEFAULT_SCENARIO;
  const args = [
    "-iwad",
    options.iwad,
    "-file",
    options.mod,
    "+set",
    "bb_session_id",
    options.sessionId,
    "+set",
    "bb_runtime_root",
    options.runtimeRoot,
    "+set",
    "bb_scenario_id",
    scenario,
    "+set",
    "bb_use_live_state",
    "1",
    "-nosound",
    "+map",
    "MAP01",
  ];

  if (options.extraArgs) {
    const extras = options.extraArgs.split(/\s+/).filter(Boolean);
    args.push(...extras);
  }

  return args;
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildIngressTarget(url: string, key?: string) {
  if (!url) return null;
  if (!key) return url;
  if (url.endsWith("/")) return `${url}${key}`;
  return `${url}/${key}`;
}

function cloneState<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
