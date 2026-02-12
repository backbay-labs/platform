/**
 * Terminal session store with bun-pty for real PTY sessions.
 *
 * Manages terminal sessions with SSE event streaming.
 */

import { randomUUID } from "crypto";
import { spawn, type IPty } from "bun-pty";
import { readdirSync, statSync, existsSync, readFileSync } from "fs";
import { join, basename } from "path";
import { homedir } from "os";
import type {
  TerminalSession,
  TerminalEvent,
  Workcell,
  CreateSessionInput,
  ResizeInput,
} from "./terminal.dto";

// -----------------------------------------------------------------------------
// Event Emitter
// -----------------------------------------------------------------------------

type SessionEventListener = (event: TerminalEvent) => void;

const sessionListeners = new Map<string, Set<SessionEventListener>>();

function emit(sessionId: string, event: TerminalEvent): void {
  const listeners = sessionListeners.get(sessionId);
  if (listeners) {
    listeners.forEach((listener) => {
      try {
        listener(event);
      } catch {
        // Ignore listener errors
      }
    });
  }
}

export function subscribeToSession(
  sessionId: string,
  listener: SessionEventListener
): () => void {
  let listeners = sessionListeners.get(sessionId);
  if (!listeners) {
    listeners = new Set();
    sessionListeners.set(sessionId, listeners);
  }
  listeners.add(listener);

  return () => {
    listeners?.delete(listener);
    if (listeners?.size === 0) {
      sessionListeners.delete(sessionId);
    }
  };
}

// -----------------------------------------------------------------------------
// Session Store
// -----------------------------------------------------------------------------

interface SessionEntry {
  info: TerminalSession;
  pty: IPty;
  history: string[];
}

const sessions = new Map<string, SessionEntry>();

// Cyntra workcells directory
const WORKCELLS_BASE = join(homedir(), "Medica/glia-fab/.cyntra/workcells");

// -----------------------------------------------------------------------------
// Workcell Discovery
// -----------------------------------------------------------------------------

export function listWorkcells(): Workcell[] {
  const workcells: Workcell[] = [];

  if (!existsSync(WORKCELLS_BASE)) {
    return workcells;
  }

  try {
    const entries = readdirSync(WORKCELLS_BASE);
    for (const entry of entries) {
      const workcellPath = join(WORKCELLS_BASE, entry);
      const stat = statSync(workcellPath);

      if (stat.isDirectory()) {
        // Check if it's a valid git worktree
        const gitDir = join(workcellPath, ".git");
        const isGitWorktree = existsSync(gitDir);

        // Try to read branch from HEAD
        let branch: string | undefined;
        if (isGitWorktree) {
          try {
            const headPath = join(workcellPath, ".git/HEAD");
            if (existsSync(headPath)) {
              const headContent = readFileSync(headPath, "utf-8").trim();
              if (headContent.startsWith("ref: refs/heads/")) {
                branch = headContent.replace("ref: refs/heads/", "");
              }
            }
          } catch {
            // Ignore errors reading HEAD
          }
        }

        // Determine status based on active sessions
        const hasActiveSession = Array.from(sessions.values()).some(
          (s) => s.info.workcellId === entry && s.info.status === "active"
        );

        workcells.push({
          id: entry,
          path: workcellPath,
          branch,
          status: hasActiveSession ? "active" : "idle",
        });
      }
    }
  } catch {
    // Return empty list on error
  }

  return workcells;
}

export function getWorkcell(id: string): Workcell | undefined {
  const workcells = listWorkcells();
  return workcells.find((w) => w.id === id);
}

/** Find the active session (if any) bound to a given workcell ID. */
export function getActiveSessionForWorkcell(workcellId: string): TerminalSession | undefined {
  for (const entry of sessions.values()) {
    if (entry.info.workcellId === workcellId && entry.info.status === "active") {
      return entry.info;
    }
  }
  return undefined;
}

// -----------------------------------------------------------------------------
// Session Management
// -----------------------------------------------------------------------------

export function listSessions(): TerminalSession[] {
  return Array.from(sessions.values())
    .map((s) => s.info)
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
}

export function getSession(id: string): TerminalSession | undefined {
  return sessions.get(id)?.info;
}

export function getSessionHistory(id: string): string[] {
  return sessions.get(id)?.history ?? [];
}

export function createSession(input: CreateSessionInput): TerminalSession {
  const id = `pty-${randomUUID().slice(0, 8)}`;
  const cols = input.cols ?? 80;
  const rows = input.rows ?? 24;

  // Determine working directory
  let cwd = homedir();
  let workcellPath: string | undefined;

  if (input.workcellId) {
    const workcell = getWorkcell(input.workcellId);
    if (workcell) {
      cwd = workcell.path;
      workcellPath = workcell.path;
    }
  }

  // Determine shell
  const shell = input.shell ?? process.env.SHELL ?? "/bin/zsh";

  // Spawn PTY
  const pty = spawn(shell, [], {
    name: "xterm-256color",
    cols,
    rows,
    cwd,
    env: {
      ...process.env,
      TERM: "xterm-256color",
      COLORTERM: "truecolor",
    },
  });

  const session: TerminalSession = {
    id,
    workcellId: input.workcellId,
    workcellPath,
    status: "active",
    cols,
    rows,
    createdAt: new Date().toISOString(),
  };

  const entry: SessionEntry = {
    info: session,
    pty,
    history: [],
  };

  sessions.set(id, entry);

  // Handle PTY output
  pty.onData((data: string) => {
    // Store in history (limit to last 10000 chars)
    entry.history.push(data);
    const totalLength = entry.history.reduce((sum, s) => sum + s.length, 0);
    while (totalLength > 100000 && entry.history.length > 0) {
      entry.history.shift();
    }

    emit(id, {
      type: "output",
      sessionId: id,
      data,
    });
  });

  // Handle PTY exit
  pty.onExit(({ exitCode }: { exitCode: number }) => {
    entry.info.status = "closed";
    emit(id, {
      type: "exit",
      sessionId: id,
      exitCode,
    });
  });

  return session;
}

export function writeToSession(id: string, data: string): boolean {
  const entry = sessions.get(id);
  if (!entry || entry.info.status !== "active") {
    return false;
  }

  entry.pty.write(data);
  return true;
}

export function resizeSession(id: string, input: ResizeInput): boolean {
  const entry = sessions.get(id);
  if (!entry || entry.info.status !== "active") {
    return false;
  }

  entry.pty.resize(input.cols, input.rows);
  entry.info.cols = input.cols;
  entry.info.rows = input.rows;
  return true;
}

export function killSession(id: string): boolean {
  const entry = sessions.get(id);
  if (!entry) {
    return false;
  }

  try {
    entry.pty.kill();
  } catch {
    // Ignore kill errors
  }

  entry.info.status = "closed";
  sessions.delete(id);
  sessionListeners.delete(id);

  return true;
}

// Cleanup all sessions on process exit
process.on("exit", () => {
  for (const [id] of sessions) {
    killSession(id);
  }
});
