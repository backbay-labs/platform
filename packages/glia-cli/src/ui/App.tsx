import React, { useEffect, useMemo, useState } from "react";
import { Box, Text, useApp, useInput } from "ink";
import chalk from "chalk";
import clipboard from "clipboardy";
import { MoonRunner, type TaskConfig, type TaskId, type TaskState } from "../moonRunner.js";
import {
  accumulateStats,
  detectLogLevel,
  findMatches,
  getSelectionRange,
  initialStats,
  moveMatchIndex,
  type LogLevel,
  type LogStats,
} from "./logUtils.js";

type LayoutMode = "single" | "split";

type SearchState = {
  query: string;
  active: boolean;
  inputMode: boolean;
  matches: number[];
  index: number;
};

type LogBuffer = {
  lines: string[];
  cursor: number; // index of selected line
  follow: boolean; // stick to bottom when new logs arrive
  selectionStart: number | null;
  selectionEnd: number | null;
};

type LogsState = Record<TaskId, LogBuffer>;
type SearchStates = Record<TaskId, SearchState>;
type StatsState = Record<TaskId, LogStats>;

const tasks: TaskConfig[] = [
  { id: "web", label: "Web", target: "web:dev" },
  { id: "bff", label: "BFF", target: "bff:dev" },
];

const taskLabels: Record<TaskId, string> = { web: "web", bff: "bff" };

const MAX_LOG_LINES = 2000;
const VIEW_LINES = 14;

const initialLogBuffer = (): LogBuffer => ({
  lines: [],
  cursor: 0,
  follow: true,
  selectionStart: null,
  selectionEnd: null,
});

const initialSearchState = (): SearchState => ({
  query: "",
  active: false,
  inputMode: false,
  matches: [],
  index: 0,
});

function statusColor(status: TaskState["status"]) {
  switch (status) {
    case "running":
      return chalk.green;
    case "starting":
    case "stopping":
      return chalk.yellow;
    case "error":
      return chalk.red;
    default:
      return chalk.gray;
  }
}

function formatStatus(state: TaskState) {
  return state.status;
}

function lineColor(level: LogLevel) {
  switch (level) {
    case "error":
      return "red";
    case "warn":
      return "yellow";
    default:
      return "gray";
  }
}

function selectionActive(buffer?: LogBuffer) {
  return buffer?.selectionStart !== null && buffer?.selectionEnd !== null;
}

function LogPane({
  taskId,
  label,
  buffer,
  focused,
  search,
  viewLines,
}: {
  taskId: TaskId;
  label: string;
  buffer: LogBuffer;
  focused: boolean;
  search: SearchState;
  viewLines: number;
}) {
  const lines = buffer.lines;
  const cursor = buffer.cursor ?? 0;
  const start = Math.max(0, cursor - (viewLines - 1));
  const visible = lines.slice(start, start + viewLines);
  const selectionRange = getSelectionRange(buffer.selectionStart, buffer.selectionEnd);

  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor={focused ? "cyan" : "gray"}
      padding={1}
      flexGrow={1}
    >
      <Text>
        Logs — {label} (line {lines.length === 0 ? 0 : cursor + 1}/{lines.length})
      </Text>
      {lines.length === 0 ? (
        <Text dimColor>No logs yet.</Text>
      ) : (
        visible.map((line, idx) => {
          const absoluteIndex = start + idx;
          const isCursor = absoluteIndex === cursor;
          const inSelection =
            selectionRange &&
            absoluteIndex >= selectionRange[0] &&
            absoluteIndex <= selectionRange[1];
          const level = detectLogLevel(line);
          const baseColor = isCursor ? "black" : lineColor(level);
          const backgroundColor = isCursor ? "cyan" : inSelection ? "blue" : undefined;
          const hasQuery = search.active && search.query.length > 0;
          const matchIndex = hasQuery
            ? line.toLowerCase().indexOf(search.query.toLowerCase())
            : -1;
          const before = matchIndex >= 0 ? line.slice(0, matchIndex) : line;
          const match = matchIndex >= 0 ? line.slice(matchIndex, matchIndex + search.query.length) : "";
          const after = matchIndex >= 0 ? line.slice(matchIndex + search.query.length) : "";

          return (
            <Text
              key={`${taskId}-${absoluteIndex}`}
              color={baseColor}
              backgroundColor={backgroundColor}
            >
              {matchIndex >= 0 ? (
                <>
                  {before}
                  <Text inverse>{match}</Text>
                  {after || " "}
                </>
              ) : (
                line || " "
              )}
            </Text>
          );
        })
      )}
    </Box>
  );
}

export interface AppProps {
  rootDir?: string;
}

export function App({ rootDir }: AppProps) {
  const { exit } = useApp();
  const runner = useMemo(() => new MoonRunner(rootDir), [rootDir]);
  const [states, setStates] = useState<Record<TaskId, TaskState>>({
    web: runner.getState("web"),
    bff: runner.getState("bff"),
  });
  const [logs, setLogs] = useState<LogsState>({
    web: initialLogBuffer(),
    bff: initialLogBuffer(),
  });
  const [search, setSearch] = useState<SearchStates>({
    web: initialSearchState(),
    bff: initialSearchState(),
  });
  const [stats, setStats] = useState<StatsState>({
    web: initialStats(),
    bff: initialStats(),
  });
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("single");
  const [focusLog, setFocusLog] = useState<TaskId>("web");
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const onStatus = ({ id, state }: { id: TaskId; state: TaskState }) => {
      setStates((prev) => ({ ...prev, [id]: state }));
    };

    const onLog = ({ id, chunk }: { id: TaskId; chunk: string }) => {
      const newLines = chunk.split(/\r?\n/);
      let nextLinesForSearch: string[] | null = null;

      setLogs((prev) => {
        const current = prev[id] ?? initialLogBuffer();
        let appended = [...current.lines, ...newLines];
        if (appended.length > MAX_LOG_LINES) {
          appended = appended.slice(appended.length - MAX_LOG_LINES);
        }
        const hasSelection = selectionActive(current);
        const shouldFollow =
          !hasSelection && (current.follow || current.cursor >= current.lines.length - 1);
        const nextCursor = shouldFollow
          ? Math.max(0, appended.length - 1)
          : Math.min(current.cursor, Math.max(0, appended.length - 1));

        nextLinesForSearch = appended;
        return {
          ...prev,
          [id]: { ...current, lines: appended, cursor: nextCursor, follow: shouldFollow },
        };
      });

      const deltaStats = accumulateStats(newLines);
      if (deltaStats.total || deltaStats.error || deltaStats.warn) {
        setStats((prev) => {
          const current = prev[id] ?? initialStats();
          return {
            ...prev,
            [id]: {
              total: current.total + deltaStats.total,
              error: current.error + deltaStats.error,
              warn: current.warn + deltaStats.warn,
            },
          };
        });
      }

      if (nextLinesForSearch) {
        setSearch((prev) => {
          const state = prev[id] ?? initialSearchState();
          if (!state.active || !state.query) return prev;
          const matches = findMatches(nextLinesForSearch ?? [], state.query);
          const index = matches.length === 0 ? 0 : Math.min(state.index, matches.length - 1);
          return { ...prev, [id]: { ...state, matches, index } };
        });
      }
    };

    runner.on("status", onStatus);
    runner.on("log", onLog);

    return () => {
      runner.off("status", onStatus);
      runner.off("log", onLog);
    };
  }, [runner]);

  const toggleTask = (id: TaskId) => {
    const state = states[id]?.status ?? "idle";
    if (state === "running" || state === "starting") {
      runner.stop(id);
    } else {
      runner.start(tasks.find((t) => t.id === id)!);
    }
  };

  const restartTask = (id: TaskId) => {
    runner.stop(id).finally(() => runner.start(tasks.find((t) => t.id === id)!));
  };

  const setCursorPosition = (
    id: TaskId,
    nextCursor: number,
    options?: { extendSelection?: boolean; follow?: boolean }
  ) => {
    setLogs((prev) => {
      const pane = prev[id] ?? initialLogBuffer();
      const maxIndex = Math.max(0, pane.lines.length - 1);
      const bounded = Math.min(Math.max(0, nextCursor), maxIndex);
      const hasSelection = selectionActive(pane);
      const extendSelection = options?.extendSelection ?? hasSelection;
      const follow = options?.follow ?? bounded >= maxIndex;
      return {
        ...prev,
        [id]: {
          ...pane,
          cursor: bounded,
          follow,
          selectionStart: pane.selectionStart,
          selectionEnd: extendSelection && pane.selectionStart !== null ? bounded : pane.selectionEnd,
        },
      };
    });
  };

  const moveCursor = (id: TaskId, delta: number) => {
    const pane = logs[id] ?? initialLogBuffer();
    const extendSelection = selectionActive(pane);
    setCursorPosition(id, pane.cursor + delta, { extendSelection });
  };

  const toggleSelection = (id: TaskId) => {
    setLogs((prev) => {
      const pane = prev[id] ?? initialLogBuffer();
      const active = selectionActive(pane);
      return {
        ...prev,
        [id]: active
          ? { ...pane, selectionStart: null, selectionEnd: null }
          : { ...pane, selectionStart: pane.cursor, selectionEnd: pane.cursor },
      };
    });
  };

  const clearSelection = (id: TaskId) => {
    setLogs((prev) => {
      const pane = prev[id] ?? initialLogBuffer();
      return {
        ...prev,
        [id]: { ...pane, selectionStart: null, selectionEnd: null },
      };
    });
  };

  const copySelectionOrLine = async (id: TaskId) => {
    const pane = logs[id];
    if (!pane || pane.lines.length === 0) return;
    const selection = getSelectionRange(pane.selectionStart, pane.selectionEnd);
    const start = selection ? Math.max(0, selection[0]) : pane.cursor;
    const end = selection ? Math.min(selection[1], pane.lines.length - 1) : pane.cursor;
    const linesToCopy = pane.lines.slice(start, end + 1);
    const payload = linesToCopy.join("\n");
    try {
      await clipboard.write(payload);
      const count = linesToCopy.length;
      setToast(`Copied ${count} line${count === 1 ? "" : "s"} to clipboard`);
      setTimeout(() => setToast(null), 1500);
    } catch {
      setToast("Copy failed");
      setTimeout(() => setToast(null), 1500);
    }
  };

  const startSearchInput = (id: TaskId) => {
    setSearch((prev) => {
      const current = prev[id] ?? initialSearchState();
      return { ...prev, [id]: { ...initialSearchState(), query: current.query, inputMode: true } };
    });
  };

  const cancelSearch = (id: TaskId) => {
    setSearch((prev) => ({ ...prev, [id]: initialSearchState() }));
  };

  const confirmSearch = (id: TaskId) => {
    const pane = logs[id] ?? initialLogBuffer();
    const current = search[id] ?? initialSearchState();
    const query = current.query.trim();
    const matches = query ? findMatches(pane.lines, query) : [];
    setSearch((prev) => ({
      ...prev,
      [id]: { query, active: query.length > 0, inputMode: false, matches, index: 0 },
    }));
    if (matches.length > 0) {
      const hasSelection = selectionActive(pane);
      setCursorPosition(id, matches[0], { follow: false, extendSelection: hasSelection });
    }
  };

  const updateSearchQuery = (id: TaskId, nextQuery: string) => {
    setSearch((prev) => {
      const current = prev[id] ?? initialSearchState();
      return { ...prev, [id]: { ...current, query: nextQuery } };
    });
  };

  const jumpToMatch = (id: TaskId, direction: 1 | -1) => {
    const pane = logs[id] ?? initialLogBuffer();
    const state = search[id] ?? initialSearchState();
    if (!state.active || state.matches.length === 0) return;
    const nextIndex = moveMatchIndex(state.matches, state.index, direction);
    setSearch((prev) => ({
      ...prev,
      [id]: { ...(prev[id] ?? initialSearchState()), ...state, index: nextIndex },
    }));
    const hasSelection = selectionActive(pane);
    setCursorPosition(id, state.matches[nextIndex], { follow: false, extendSelection: hasSelection });
  };

  useInput((input, key) => {
    const focusedSearch = search[focusLog] ?? initialSearchState();
    const pane = logs[focusLog] ?? initialLogBuffer();
    const selectionIsActive = selectionActive(pane);

    if (focusedSearch.inputMode) {
      if (key.escape) {
        cancelSearch(focusLog);
        return;
      }
      if (key.return) {
        confirmSearch(focusLog);
        return;
      }
      if (key.backspace) {
        updateSearchQuery(focusLog, focusedSearch.query.slice(0, -1));
        return;
      }
      if (input && !key.ctrl && !key.meta) {
        updateSearchQuery(focusLog, `${focusedSearch.query}${input}`);
      }
      return;
    }

    if (input === "/") {
      startSearchInput(focusLog);
      return;
    }

    if (input === "q" || key.escape) {
      if (selectionIsActive) {
        clearSelection(focusLog);
        return;
      }
      if (focusedSearch.inputMode) {
        cancelSearch(focusLog);
        return;
      }
      runner.stopAll().finally(() => exit());
      return;
    }

    if (input === "n") {
      jumpToMatch(focusLog, 1);
      return;
    }
    if (input === "N") {
      jumpToMatch(focusLog, -1);
      return;
    }

    if (input === "w") toggleTask("web");
    if (input === "b") toggleTask("bff");
    if (input === "l" || key.tab) {
      setFocusLog((prev) => (prev === "web" ? "bff" : "web"));
      return;
    }
    if (key.return) {
      restartTask(focusLog);
      return;
    }

    if (input === "p") {
      setLayoutMode((prev) => (prev === "single" ? "split" : "single"));
      return;
    }

    if (input === "s") {
      toggleSelection(focusLog);
      return;
    }

    if (input === "c") {
      copySelectionOrLine(focusLog);
      return;
    }

    // scrolling
    if (key.upArrow) {
      moveCursor(focusLog, -1);
      return;
    }
    if (key.downArrow) {
      moveCursor(focusLog, 1);
      return;
    }
    if (key.pageDown) {
      moveCursor(focusLog, VIEW_LINES);
      return;
    }
    if (key.pageUp) {
      moveCursor(focusLog, -VIEW_LINES);
      return;
    }
    if (input === "g") {
      setCursorPosition(focusLog, 0, { extendSelection: selectionIsActive, follow: false });
      return;
    }
    if (input === "G") {
      const last = Math.max(0, pane.lines.length - 1);
      setCursorPosition(focusLog, last, { extendSelection: selectionIsActive, follow: true });
      return;
    }
  });

  const renderSearchStatus = () => {
    const state = search[focusLog] ?? initialSearchState();
    if (!state.inputMode && !state.active) return null;
    const hasMatches = state.matches.length > 0;
    const matchText = hasMatches
      ? `[${Math.min(state.index + 1, state.matches.length)}/${state.matches.length} matches]`
      : "(no matches)";
    const modeText = state.inputMode ? "typing" : "active";
    return (
      <Text dimColor>
        Search (/): "{state.query}" {matchText} ({modeText})
      </Text>
    );
  };

  const panes =
    layoutMode === "single" ? (
      <LogPane
        taskId={focusLog}
        label={taskLabels[focusLog]}
        buffer={logs[focusLog]}
        focused
        search={search[focusLog]}
        viewLines={VIEW_LINES}
      />
    ) : (
      <Box flexDirection="row" gap={2}>
        {tasks.map((task) => (
          <LogPane
            key={task.id}
            taskId={task.id}
            label={taskLabels[task.id]}
            buffer={logs[task.id]}
            focused={focusLog === task.id}
            search={search[task.id]}
            viewLines={VIEW_LINES}
          />
        ))}
      </Box>
    );

  return (
    <Box flexDirection="column">
      <Box marginBottom={1}>
        <Text>glia-cli — manage moon dev servers (web/bff)</Text>
      </Box>

      <Box gap={2} marginBottom={1}>
        {tasks.map((task) => {
          const state = states[task.id] ?? { status: "idle" };
          const color = statusColor(state.status);
          const isFocused = focusLog === task.id;
          const buffer = logs[task.id] ?? initialLogBuffer();
          const stat = stats[task.id] ?? initialStats();
          return (
            <Box
              key={task.id}
              flexDirection="column"
              borderStyle="round"
              paddingX={2}
              paddingY={1}
              borderColor={isFocused ? "cyan" : "gray"}
            >
              <Text>
                {task.label}: {color(formatStatus(state))}
              </Text>
              {state.pid ? <Text>pid: {state.pid}</Text> : null}
              {state.error ? <Text color="red">{state.error}</Text> : null}
              <Text dimColor>
                lines: {buffer.lines.length} ·{" "}
                <Text color={stat.error > 0 ? "red" : undefined}>err: {stat.error}</Text> ·{" "}
                <Text color={stat.warn > 0 ? "yellow" : undefined}>warn: {stat.warn}</Text>
              </Text>
              <Text dimColor>
                [{task.id === "web" ? "w" : "b"}] start/stop · [enter] restart · [l] switch log ·
                [q] quit
              </Text>
            </Box>
          );
        })}
      </Box>

      {panes}

      <Box marginTop={1} flexDirection="column">
        <Text dimColor>
          Scroll: ↑/↓, PgUp/PgDn, g/G · Select: [s] · Copy: [c] (line or selection) · Search:
          [/] start, [n/N] next/prev · Layout: [p] single/split
        </Text>
        <Text dimColor>
          Switch log: [l]/Tab · Restart focused: [enter] · Start/stop: [w]/[b] · Quit: [q]/Esc
        </Text>
        {renderSearchStatus()}
        {toast ? <Text color="green">{toast}</Text> : null}
      </Box>
    </Box>
  );
}

export default App;

