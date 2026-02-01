/**
 * ProjectionContent - Rendered content for work projection panel
 *
 * Displays streaming terminal-like output with auto-scroll,
 * syntax highlighting hints, and status-appropriate colors.
 */

import { useRef, useEffect, type CSSProperties } from "react";
import type { DispatchStatus } from "../../types";

export interface ProjectionContentProps {
  /** Streaming output text */
  output: string;
  /** Current dispatch status */
  status: DispatchStatus;
  /** Maximum lines to display (older lines truncated) */
  maxLines?: number;
  /** Elapsed time in milliseconds */
  elapsedTime?: number;
  /** Task name/description */
  taskName?: string;
  /** Whether currently streaming */
  isStreaming?: boolean;
}

/** Format milliseconds as MM:SS */
function formatElapsedTime(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
}

/** Truncate lines from the beginning if over maxLines */
function truncateLines(text: string, maxLines: number): string {
  const lines = text.split("\n");
  if (lines.length <= maxLines) return text;
  return lines.slice(-maxLines).join("\n");
}

/** Apply simple syntax highlighting hints */
function highlightLine(line: string): React.ReactNode {
  // Success markers
  if (line.includes("PASS") || line.includes("completed") || line.startsWith("  [+]")) {
    return <span className="projection-line projection-line--success">{line}</span>;
  }
  // Error markers
  if (line.includes("FAIL") || line.includes("error") || line.includes("Error")) {
    return <span className="projection-line projection-line--error">{line}</span>;
  }
  // Headers/sections
  if (line.match(/^[A-Z][a-z]+.*\.\.\.$/)) {
    return <span className="projection-line projection-line--header">{line}</span>;
  }
  // File paths
  if (line.includes("/") && (line.includes(".ts") || line.includes(".js") || line.includes(".yaml"))) {
    return <span className="projection-line projection-line--path">{line}</span>;
  }
  // Indented items
  if (line.startsWith("  - ") || line.startsWith("  Step")) {
    return <span className="projection-line projection-line--item">{line}</span>;
  }
  // Default
  return <span className="projection-line">{line}</span>;
}

/**
 * Renders terminal-like output content with syntax hints and auto-scroll.
 */
export function ProjectionContent({
  output,
  status,
  maxLines = 50,
  elapsedTime = 0,
  taskName,
  isStreaming = false,
}: ProjectionContentProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const truncatedOutput = truncateLines(output, maxLines);
  const lines = truncatedOutput.split("\n");

  // Auto-scroll to bottom when new content arrives
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [output]);

  // Status indicator styles
  const statusClass = `projection-status projection-status--${status}`;
  const statusLabel = status === "running" ? "Running" : status === "completed" ? "Done" : "Failed";

  return (
    <div className="projection-content">
      {/* Header */}
      <div className="projection-header">
        <div className="projection-header__left">
          <div className={statusClass}>
            {status === "running" && (
              <span className="projection-status__spinner" />
            )}
            {status === "completed" && (
              <span className="projection-status__check">&#10003;</span>
            )}
            {status === "failed" && (
              <span className="projection-status__x">&#10007;</span>
            )}
          </div>
          <span className="projection-header__task">
            {taskName ? (taskName.length > 32 ? taskName.slice(0, 32) + "..." : taskName) : "Processing"}
          </span>
        </div>
        <div className="projection-header__right">
          <span className="projection-header__time">{formatElapsedTime(elapsedTime)}</span>
          {isStreaming && <span className="projection-header__streaming" />}
        </div>
      </div>

      {/* Output area */}
      <div className="projection-output" ref={scrollRef}>
        <pre className="projection-output__text">
          {lines.map((line, i) => (
            <div key={i} className="projection-output__line">
              {highlightLine(line)}
            </div>
          ))}
          {isStreaming && (
            <span className="projection-output__cursor">_</span>
          )}
        </pre>
      </div>

      {/* Footer */}
      <div className="projection-footer">
        <span className="projection-footer__label">{statusLabel}</span>
        {lines.length > 0 && (
          <span className="projection-footer__count">{lines.length} lines</span>
        )}
      </div>
    </div>
  );
}

export default ProjectionContent;
