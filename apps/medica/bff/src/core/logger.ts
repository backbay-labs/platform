/**
 * Structured logger for the API.
 * Provides consistent logging format across all modules.
 */
import { env } from "../lib/env";

type LogLevel = "debug" | "info" | "warn" | "error";

interface LogContext {
  [key: string]: unknown;
}

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  context?: LogContext;
}

/**
 * Determines if a log level should be output based on environment.
 */
function shouldLog(level: LogLevel): boolean {
  const levels: Record<LogLevel, number> = {
    debug: 0,
    info: 1,
    warn: 2,
    error: 3,
  };

  const minLevel = env.NODE_ENV === "production" ? "info" : "debug";
  return levels[level] >= levels[minLevel];
}

/**
 * Formats a log entry for output.
 */
function formatLogEntry(entry: LogEntry): string {
  if (env.NODE_ENV === "production") {
    // JSON format for production (structured logging)
    return JSON.stringify(entry);
  }

  // Human-readable format for development
  const contextStr = entry.context ? ` ${JSON.stringify(entry.context)}` : "";
  return `[${entry.timestamp}] ${entry.level.toUpperCase()}: ${entry.message}${contextStr}`;
}

/**
 * Creates a log entry and outputs it.
 */
function log(level: LogLevel, message: string, context?: LogContext): void {
  if (!shouldLog(level)) return;

  const entry: LogEntry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    context,
  };

  const formatted = formatLogEntry(entry);

  switch (level) {
    case "error":
      console.error(formatted);
      break;
    case "warn":
      console.warn(formatted);
      break;
    default:
      console.log(formatted);
  }
}

/**
 * Logger instance with level-specific methods.
 */
export const logger = {
  debug: (message: string, context?: LogContext) =>
    log("debug", message, context),
  info: (message: string, context?: LogContext) =>
    log("info", message, context),
  warn: (message: string, context?: LogContext) =>
    log("warn", message, context),
  error: (message: string, context?: LogContext) =>
    log("error", message, context),

  /**
   * Creates a child logger with prefixed context.
   */
  child: (prefix: string) => ({
    debug: (message: string, context?: LogContext) =>
      log("debug", `[${prefix}] ${message}`, context),
    info: (message: string, context?: LogContext) =>
      log("info", `[${prefix}] ${message}`, context),
    warn: (message: string, context?: LogContext) =>
      log("warn", `[${prefix}] ${message}`, context),
    error: (message: string, context?: LogContext) =>
      log("error", `[${prefix}] ${message}`, context),
  }),
};
