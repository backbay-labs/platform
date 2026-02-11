"use client";

import { useEffect, useMemo, useState } from "react";

import { parseAgUiEvent, type AgUiParsedEvent } from "./events";
import { applyGliaWorkspacePatch } from "./jsonPatch";
import type { GliaWorkspaceState } from "@/compat/oos-stubs";

type StreamStatus = "idle" | "connecting" | "open" | "closed" | "error";

type DroppedEvent = {
  data: string;
  reason: string;
  receivedAt: string;
};

type UseAgUiSseStreamOptions = {
  enabled?: boolean;
  withCredentials?: boolean;
  maxEvents?: number;
};

export function useAgUiSseStream(
  url: string | null,
  options: UseAgUiSseStreamOptions = {},
) {
  const enabled = options.enabled ?? true;
  const withCredentials = options.withCredentials ?? true;
  const maxEvents = options.maxEvents ?? 250;

  const [status, setStatus] = useState<StreamStatus>("idle");
  const [events, setEvents] = useState<AgUiParsedEvent[]>([]);
  const [dropped, setDropped] = useState<DroppedEvent[]>([]);
  const [workspace, setWorkspace] = useState<GliaWorkspaceState | null>(null);

  const clear = () => {
    setEvents([]);
    setDropped([]);
    setWorkspace(null);
  };

  useEffect(() => {
    if (!enabled || !url) return;

    setStatus("connecting");
    const eventSource = new EventSource(url, { withCredentials });

    eventSource.onopen = () => setStatus("open");
    eventSource.onerror = () => setStatus("error");
    eventSource.onmessage = (message) => {
      const result = parseAgUiEvent(message.data);
      if (!result.ok) {
        setDropped((prev) => {
          const next = [
            ...prev,
            {
              data: message.data,
              reason:
                result.reason === "invalid-json"
                  ? "Invalid JSON"
                  : result.reason === "invalid-workspace"
                    ? "Invalid GLIA_WORKSPACE snapshot"
                    : result.reason === "invalid-patch"
                      ? "Invalid JSON Patch"
                    : "Unknown event shape or type",
              receivedAt: new Date().toISOString(),
            },
          ];
          return next.slice(-maxEvents);
        });
        return;
      }

      setEvents((prev) => {
        const next = [...prev, result.event];
        return next.slice(-maxEvents);
      });

      if (result.event.type === "ACTIVITY_SNAPSHOT") {
        if (result.event.activityType === "GLIA_WORKSPACE") {
          setWorkspace(result.event.content);
        }
      } else if (result.event.type === "ACTIVITY_DELTA") {
        if (result.event.activityType === "GLIA_WORKSPACE") {
          const patch = result.event.patch;
          setWorkspace((prev) => {
            if (!prev) return prev;
            const next = applyGliaWorkspacePatch(prev, patch);
            if (!next) {
              setDropped((existing) => {
                const updated = [
                  ...existing,
                  {
                    data: message.data,
                    reason: "Patch rejected (unsafe or stale)",
                    receivedAt: new Date().toISOString(),
                  },
                ];
                return updated.slice(-maxEvents);
              });
              return prev;
            }
            return next;
          });
        }
      }
    };

    return () => {
      eventSource.close();
      setStatus("closed");
    };
  }, [enabled, maxEvents, url, withCredentials]);

  type TextMessageEvent = Extract<
    AgUiParsedEvent,
    { type: "TEXT_MESSAGE_CONTENT" }
  >;

  const isTextMessageEvent = (event: AgUiParsedEvent): event is TextMessageEvent =>
    event.type === "TEXT_MESSAGE_CONTENT";

  const narrative = useMemo(() => {
    return events
      .filter(isTextMessageEvent)
      .sort((a, b) => a.index - b.index)
      .map((event) => event.content)
      .join("\n");
  }, [events]);

  return {
    status,
    events,
    dropped,
    workspace,
    narrative,
    clear,
  };
}
