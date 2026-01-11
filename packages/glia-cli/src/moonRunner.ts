import { EventEmitter } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import path from "node:path";
import { execa } from "execa";

export type TaskId = "web" | "bff";

export type TaskStatus =
  | "idle"
  | "starting"
  | "running"
  | "stopping"
  | "exited"
  | "error";

export interface TaskConfig {
  id: TaskId;
  label: string;
  target: string;
  args?: string[];
  cwd?: string;
}

export interface TaskState {
  status: TaskStatus;
  pid?: number;
  code?: number;
  signal?: NodeJS.Signals | null;
  error?: string;
}

type MoonRunnerEvents = {
  log: (payload: { id: TaskId; chunk: string }) => void;
  status: (payload: { id: TaskId; state: TaskState }) => void;
};

const DEFAULT_ARGS = ["run", "--no-actions"];

export class MoonRunner extends EventEmitter {
  private processes = new Map<TaskId, ReturnType<typeof execa>>();
  private states = new Map<TaskId, TaskState>();
  private rootDir: string;

  constructor(rootDir?: string) {
    super();
    this.rootDir = rootDir ?? this.detectRootDir();
  }

  getState(id: TaskId): TaskState {
    return this.states.get(id) ?? { status: "idle" };
  }

  async start(task: TaskConfig) {
    const current = this.processes.get(task.id);
    if (current && !current.killed) {
      return;
    }

    this.updateState(task.id, { status: "starting" });

    const cwd = task.cwd ?? this.rootDir;
    const child = execa("moon", [...DEFAULT_ARGS, task.target, ...(task.args ?? [])], {
      cwd,
      all: true,
      reject: false,
    });

    this.processes.set(task.id, child);
    this.updateState(task.id, { status: "running", pid: child.pid });

    child.all?.on("data", (data: Buffer) => {
      this.emit("log", { id: task.id, chunk: data.toString() });
    });

    child.on("exit", (code, signal) => {
      // Treat SIGINT/SIGTERM from our stop() as expected.
      const isExpectedStop = signal === "SIGINT" || signal === "SIGTERM";
      const state: TaskState = {
        status: isExpectedStop ? "idle" : "exited",
        code: code ?? undefined,
        signal,
      };
      if (code !== 0 && !isExpectedStop && signal === null) {
        state.status = "error";
        state.error = `Process exited with code ${code}`;
      }
      this.updateState(task.id, state);
      this.processes.delete(task.id);
    });

    child.on("error", (error) => {
      // execa rejects when killed unless reject: false; still guard.
      this.updateState(task.id, { status: "error", error: error.message });
    });
  }

  async stop(id: TaskId) {
    const child = this.processes.get(id);
    if (!child) {
      this.updateState(id, { status: "idle" });
      return;
    }

    this.updateState(id, { status: "stopping", pid: child.pid });
    child.kill("SIGINT");

    // Give the process a moment to exit gracefully before forcing.
    const finished = await Promise.race([
      child,
      delay(1500).then(() => null),
    ]);

    if (finished === null && child.pid) {
      child.kill("SIGTERM");
    }
  }

  async stopAll() {
    const stopPromises: Array<Promise<void>> = [];
    for (const id of this.processes.keys()) {
      stopPromises.push(this.stop(id));
    }
    await Promise.all(stopPromises);
  }

  private updateState(id: TaskId, state: TaskState) {
    const next = { ...this.getState(id), ...state };
    this.states.set(id, next);
    this.emit("status", { id, state: next } as Parameters<MoonRunnerEvents["status"]>[0]);
  }

  private detectRootDir(): string {
    // If invoked from packages/glia-cli, go two levels up; otherwise use cwd.
    const cwd = process.cwd();
    if (cwd.endsWith(path.join("packages", "glia-cli"))) {
      return path.resolve(cwd, "..", "..");
    }
    return cwd;
  }
}

