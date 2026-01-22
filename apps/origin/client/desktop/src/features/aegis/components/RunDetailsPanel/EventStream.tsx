/**
 * EventStream - Section 3 of RunDetailsPanel
 *
 * Auto-scrolling log of sandbox events.
 * Color-coded by type:
 * - Green: allowed actions
 * - Red: blocked/violations
 * - Gray: info
 */

import { useEffect, useRef, useMemo, useState } from "react";
import { SigilIcon } from "@/components/shared/SigilIcon";
import type { ShellRunStatus } from "@/services/aegisService";

export interface EventStreamProps {
  run: ShellRunStatus;
}

interface SandboxEvent {
  id: string;
  timestamp: Date;
  type: "allowed" | "blocked" | "info";
  category: string;
  message: string;
}

/**
 * Generate mock events based on run state
 */
function generateMockEvents(run: ShellRunStatus): SandboxEvent[] {
  const baseTime = new Date(run.startedAt);
  const events: SandboxEvent[] = [];

  // Add some starting events
  events.push({
    id: "1",
    timestamp: new Date(baseTime.getTime()),
    type: "info",
    category: "INIT",
    message: `Sandbox started in ${run.mode} mode`,
  });

  events.push({
    id: "2",
    timestamp: new Date(baseTime.getTime() + 100),
    type: "info",
    category: "INIT",
    message: `Command: ${run.command}`,
  });

  // Generate activity events
  const eventTypes = [
    { type: "allowed" as const, category: "FS_READ", message: "Read file: ./package.json" },
    { type: "allowed" as const, category: "FS_READ", message: "Read file: ./tsconfig.json" },
    { type: "allowed" as const, category: "NET_DNS", message: "DNS lookup: api.example.com" },
    { type: "allowed" as const, category: "FS_WRITE", message: "Write file: ./dist/index.js" },
    { type: "allowed" as const, category: "EXEC", message: "Spawn process: node" },
    { type: "blocked" as const, category: "NET_HTTP", message: "Blocked request to: malware.site" },
    { type: "blocked" as const, category: "FS_WRITE", message: "Blocked write to: /etc/passwd" },
    { type: "info" as const, category: "POLICY", message: "Policy guard check passed" },
  ];

  const totalEvents = Math.max(5, run.eventCount);
  for (let i = 0; i < totalEvents; i++) {
    const eventTemplate = eventTypes[i % eventTypes.length];
    events.push({
      id: `e${i + 3}`,
      timestamp: new Date(baseTime.getTime() + (i + 1) * 1500),
      type: eventTemplate.type,
      category: eventTemplate.category,
      message: eventTemplate.message,
    });
  }

  // Add violation events
  for (let i = 0; i < run.violationCount; i++) {
    events.push({
      id: `v${i}`,
      timestamp: new Date(baseTime.getTime() + (totalEvents + i + 1) * 1000),
      type: "blocked",
      category: "VIOLATION",
      message: `Security violation #${i + 1}`,
    });
  }

  // Sort by timestamp descending (newest first)
  return events.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function EventStream({ run }: EventStreamProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);

  const events = useMemo(() => generateMockEvents(run), [run]);

  // Auto-scroll to top when new events arrive
  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [events, autoScroll]);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    // Disable auto-scroll if user scrolls down
    const isAtTop = scrollRef.current.scrollTop < 10;
    setAutoScroll(isAtTop);
  };

  return (
    <>
      <div className="run-details__section-header">
        <span className="run-details__section-icon">
          <SigilIcon name="flow" size={12} />
        </span>
        <h4 className="run-details__section-title">Event Stream</h4>
        <span className="event-stream__count">{events.length}</span>
      </div>

      <div className="run-details__section-content">
        <div className="event-stream" ref={scrollRef} onScroll={handleScroll}>
          {events.map((event) => (
            <div key={event.id} className={`event-stream__entry event-stream__entry--${event.type}`}>
              <span className="event-stream__time">{formatTime(event.timestamp)}</span>
              <span className="event-stream__category">{event.category}</span>
              <span className="event-stream__message">{event.message}</span>
            </div>
          ))}
        </div>
      </div>

      <style>{`
        .event-stream {
          flex: 1;
          overflow-y: auto;
          font-family: var(--font-mono);
          font-size: 10px;
          line-height: 1.6;
        }

        .event-stream__count {
          margin-left: auto;
          font-size: var(--text-xs);
          font-family: var(--font-mono);
          color: var(--text-tertiary);
          background: oklch(20% 0 0);
          padding: 2px 6px;
          border-radius: var(--radius-sm);
        }

        .event-stream__entry {
          display: grid;
          grid-template-columns: 60px 70px 1fr;
          gap: var(--space-2);
          padding: 3px 0;
          border-bottom: 1px solid oklch(20% 0 0);
        }

        .event-stream__entry:last-child {
          border-bottom: none;
        }

        .event-stream__time {
          color: var(--text-tertiary);
        }

        .event-stream__category {
          font-weight: var(--font-medium);
        }

        .event-stream__message {
          color: var(--text-secondary);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        /* Type colors */
        .event-stream__entry--allowed .event-stream__category {
          color: var(--signal-success);
        }

        .event-stream__entry--blocked .event-stream__category {
          color: var(--signal-error);
        }

        .event-stream__entry--blocked {
          background: oklch(65% 0.22 25 / 0.05);
        }

        .event-stream__entry--info .event-stream__category {
          color: var(--text-tertiary);
        }

        /* Scrollbar styling */
        .event-stream::-webkit-scrollbar {
          width: 4px;
        }

        .event-stream::-webkit-scrollbar-track {
          background: oklch(15% 0 0);
          border-radius: 2px;
        }

        .event-stream::-webkit-scrollbar-thumb {
          background: oklch(30% 0 0);
          border-radius: 2px;
        }

        .event-stream::-webkit-scrollbar-thumb:hover {
          background: oklch(40% 0 0);
        }
      `}</style>
    </>
  );
}

export default EventStream;
