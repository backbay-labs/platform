/**
 * TerminalsView2 - Self-contained terminals view using context
 *
 * Uses TerminalContext for session management.
 * Manages xterm.js instance locally with PTY event subscriptions.
 */
import { useEffect, useRef, useCallback, useState } from "react";
import { Terminal } from "xterm";
import { FitAddon } from "xterm-addon-fit";
import "xterm/css/xterm.css";
import { Panel } from "@/components/layout/Panel";
import { PanelHeader } from "@/components/layout/PanelHeader";
import { Button } from "@/components/ui/Button";
import { useTerminal } from "@/context/TerminalContext";
import { useActiveProject } from "@/context/ProjectContext";

/**
 * Terminals feature - manage PTY sessions with xterm.js
 */
export function TerminalsView2() {
  const {
    sessions,
    activeSessionId,
    activeSession,
    setActiveSessionId,
    createSession,
    killSession,
    writeToSession,
    resizeSession,
    onPtyOutput,
    onPtyExit,
  } = useTerminal();

  const activeProject = useActiveProject();

  const terminalRef = useRef<HTMLDivElement>(null!);
  const xtermRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const currentSessionIdRef = useRef<string | null>(null);
  const [showNeedsSession, setShowNeedsSession] = useState(false);

  // Initialize xterm when active session changes
  useEffect(() => {
    if (!terminalRef.current) return;
    if (!activeSessionId) {
      // Clear terminal when no session
      if (xtermRef.current) {
        xtermRef.current.clear();
      }
      setShowNeedsSession(sessions.length === 0);
      return;
    }

    setShowNeedsSession(false);
    currentSessionIdRef.current = activeSessionId;

    // Clear terminal element
    terminalRef.current.innerHTML = "";

    // Create or reuse terminal instance
    if (!xtermRef.current) {
      const term = new Terminal({
        cursorBlink: true,
        fontSize: 13,
        fontFamily: '"JetBrains Mono", "Menlo", monospace',
        theme: {
          background: "#0d1117",
          foreground: "#c9d1d9",
          cursor: "#c9d1d9",
          selectionBackground: "#264f78",
        },
        scrollback: 10000,
        convertEol: true,
      });

      const fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.open(terminalRef.current);
      fitAddon.fit();

      xtermRef.current = term;
      fitAddonRef.current = fitAddon;
    } else {
      // Reuse existing terminal
      xtermRef.current.open(terminalRef.current);
      fitAddonRef.current?.fit();
      xtermRef.current.focus();
    }

    // Clear and reset for new session
    const term = xtermRef.current;
    term.reset();
    term.writeln(`\x1b[2m[Session: ${activeSessionId}]\x1b[0m`);
    term.focus();

    // Handle user input
    const onData = term.onData((data) => {
      if (currentSessionIdRef.current) {
        writeToSession(currentSessionIdRef.current, data);
      }
    });

    // Handle resize
    const onResize = term.onResize(({ cols, rows }) => {
      if (currentSessionIdRef.current) {
        resizeSession(currentSessionIdRef.current, cols, rows);
      }
    });

    // Initial resize
    if (activeSessionId) {
      const { cols, rows } = term;
      resizeSession(activeSessionId, cols, rows);
    }

    return () => {
      onData.dispose();
      onResize.dispose();
    };
  }, [activeSessionId, sessions.length, writeToSession, resizeSession]);

  // Subscribe to PTY output
  useEffect(() => {
    const unsubscribe = onPtyOutput((sessionId, data) => {
      if (sessionId === currentSessionIdRef.current && xtermRef.current) {
        xtermRef.current.write(data);
      }
    });

    return unsubscribe;
  }, [onPtyOutput]);

  // Subscribe to PTY exit
  useEffect(() => {
    const unsubscribe = onPtyExit((sessionId, exitCode) => {
      if (sessionId === currentSessionIdRef.current && xtermRef.current) {
        xtermRef.current.writeln(
          `\r\n\x1b[2m[Process exited${exitCode !== null ? ` with code ${exitCode}` : ""}]\x1b[0m`
        );
      }
    });

    return unsubscribe;
  }, [onPtyExit]);

  // Handle window resize
  useEffect(() => {
    const handleResize = () => {
      fitAddonRef.current?.fit();
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handleCreateTerminal = useCallback(async () => {
    const cols = xtermRef.current?.cols ?? 120;
    const rows = xtermRef.current?.rows ?? 34;
    await createSession(activeProject?.root ?? null, cols, rows);
  }, [createSession, activeProject]);

  const handleKillTerminal = useCallback(
    async (sessionId: string) => {
      await killSession(sessionId);
    },
    [killSession]
  );

  return (
    <Panel style={{ height: "100%" }}>
      <PanelHeader
        title="Terminals"
        actions={
          <div className="row">
            <Button variant="primary" onClick={handleCreateTerminal}>
              New Terminal
            </Button>
            {activeSession && (
              <Button onClick={() => handleKillTerminal(activeSession.id)}>Kill</Button>
            )}
          </div>
        }
      />

      <div className="split">
        {/* Session List */}
        <div className="list">
          {sessions.length === 0 && <div className="list-item muted">No sessions yet.</div>}
          {sessions.map((s) => (
            <div
              key={s.id}
              className={"list-item " + (s.id === activeSessionId ? "active" : "")}
              onClick={() => setActiveSessionId(s.id)}
            >
              <div style={{ fontWeight: 650 }}>{s.command ?? "shell"}</div>
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                {s.cwd ?? "—"}
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                {s.id}
              </div>
            </div>
          ))}
        </div>

        {/* Terminal Display */}
        <div className="detail">
          <div className="panel-header">
            <div className="panel-title">Session</div>
            <div className="muted">{activeSessionId ? activeSessionId : "—"}</div>
          </div>
          {showNeedsSession ? (
            <div style={{ padding: 14 }} className="muted">
              No terminal sessions. Click &quot;New Terminal&quot; to create one.
            </div>
          ) : (
            <div
              ref={terminalRef}
              className="terminal"
              style={{ height: "calc(100% - 49px)", overflow: "hidden" }}
            />
          )}
        </div>
      </div>
    </Panel>
  );
}
