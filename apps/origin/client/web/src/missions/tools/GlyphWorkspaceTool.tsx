"use client";

/**
 * App-integrated GlyphWorkspaceTool — Streams allowlisted workspace panels via AG-UI SSE.
 */

import { useEffect, useMemo, useState } from "react";
import { Sparkles } from "lucide-react";

import {
  AgUiWorkspaceRenderer,
  GlyphScene,
  sanitizeGliaWorkspaceState,
  type GliaWorkspaceState,
  type AgUiWorkspaceAction,
  type MissionTool,
  type MissionToolRenderProps,
} from "@/compat/stubs";

import { env } from "@/lib/env";
import { getCurrentUser } from "@/lib/currentUser";
import { useAgUiSseStream } from "@/lib/agui/useAgUiSseStream";
import type { AgUiParsedEvent } from "@/lib/agui/events";

function getEventLogStorageKey(params: {
  userId: string;
  missionId: string;
  runId: string;
}): string {
  return `agui:eventLog:${params.userId}:${params.missionId}:${params.runId}`;
}

function compactEventForStorage(event: AgUiParsedEvent): Record<string, unknown> {
  if (event.type === "ACTIVITY_SNAPSHOT" && event.activityType === "GLIA_WORKSPACE") {
    return {
      type: event.type,
      runId: event.runId,
      threadId: event.threadId,
      ts: event.ts,
      activityType: event.activityType,
      summary: {
        panels: event.content.panels.length,
        toasts: event.content.toasts.length,
        highlights: event.content.highlights.length,
        panelKinds: Array.from(new Set(event.content.panels.map((p: any) => p.kind))),
      },
    };
  }

  if (event.type === "ACTIVITY_DELTA" && event.activityType === "GLIA_WORKSPACE") {
    return {
      type: event.type,
      runId: event.runId,
      threadId: event.threadId,
      ts: event.ts,
      activityType: event.activityType,
      ops: event.patch.length,
    };
  }

  if (event.type === "TEXT_MESSAGE_CONTENT") {
    return {
      type: event.type,
      runId: event.runId,
      threadId: event.threadId,
      messageId: event.messageId,
      index: event.index,
      content: event.content,
      ts: event.ts,
    };
  }

  return { ...event };
}

function getWorkspaceStorageKey(params: {
  userId: string;
  missionId: string;
  runId: string;
}): string {
  return `agui:workspace:${params.userId}:${params.missionId}:${params.runId}`;
}

function loadPersistedWorkspace(storageKey: string): GliaWorkspaceState | null {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return sanitizeGliaWorkspaceState(parsed);
  } catch {
    return null;
  }
}

function persistWorkspace(storageKey: string, workspace: GliaWorkspaceState) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(workspace));
  } catch {
    // Ignore quota/serialization errors in v0.
  }
}

export function GlyphWorkspaceToolPanel({ context }: MissionToolRenderProps) {
  const user = getCurrentUser();
  const missionId = context.definition.id;
  const runId = context.runId;

  const streamUrl = useMemo(() => {
    const encodedMissionId = encodeURIComponent(missionId);
    const encodedRunId = encodeURIComponent(runId);
    return `${env.NEXT_PUBLIC_API_URL}/api/v1/agent-ui/missions/${encodedMissionId}/runs/${encodedRunId}/stream`;
  }, [missionId, runId]);

  const storageKey = useMemo(
    () => getWorkspaceStorageKey({ userId: user.id, missionId, runId }),
    [missionId, runId, user.id]
  );

  const eventLogKey = useMemo(
    () => getEventLogStorageKey({ userId: user.id, missionId, runId }),
    [missionId, runId, user.id]
  );

  const { status, workspace: streamedWorkspace, narrative, events, dropped } =
    useAgUiSseStream(streamUrl);

  const [persistedWorkspace, setPersistedWorkspace] =
    useState<GliaWorkspaceState | null>(null);

  useEffect(() => {
    setPersistedWorkspace(loadPersistedWorkspace(storageKey));
  }, [storageKey]);

  useEffect(() => {
    if (!streamedWorkspace) return;
    setPersistedWorkspace(streamedWorkspace);
    persistWorkspace(storageKey, streamedWorkspace);
  }, [storageKey, streamedWorkspace]);

  useEffect(() => {
    if (events.length === 0 && dropped.length === 0) return;
    try {
      window.localStorage.setItem(
        eventLogKey,
        JSON.stringify({
          persistedAt: new Date().toISOString(),
          events: events.slice(-120).map(compactEventForStorage),
          dropped: dropped.slice(-120),
        })
      );
    } catch {
      // Ignore storage errors in v0.
    }
  }, [dropped, eventLogKey, events]);

  const workspace = streamedWorkspace ?? persistedWorkspace;

  const handleWorkspaceAction = (action: AgUiWorkspaceAction) => {
    if (action.action === "open_tool") {
      context.dispatch({
        type: "tool/open",
        toolId: action.targetId,
      });
      return;
    }

    if (action.action === "complete_step") {
      context.dispatch({
        type: "step/complete",
        stepId: action.targetId,
      });
      return;
    }

    if (action.action === "dismiss" && action.source.kind === "checkpoint_modal") {
      context.dispatch({
        type: "checkpoint/ack",
        checkpointId: action.source.id,
      });
    }
  };

  return (
    <div className="flex h-full flex-col gap-4 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-cyan-neon" />
          <div>
            <p className="text-sm font-medium text-foreground">Glyph Workspace</p>
            <p className="text-xs text-muted-foreground">
              status: {status} • run: {runId}
            </p>
          </div>
        </div>
        <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          allowlisted
        </div>
      </div>

      <div className="relative h-40 overflow-hidden rounded-2xl border border-border/40 bg-card/40">
        <div className="absolute inset-0 pointer-events-none">
          <GlyphScene className="h-full w-full" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-r from-background/80 via-transparent to-background/80" />
        <div className="absolute bottom-3 left-4 text-xs text-muted-foreground">
          Building your workspace…
        </div>
      </div>

      {workspace ? (
        <AgUiWorkspaceRenderer
          workspace={workspace}
          onAction={handleWorkspaceAction}
        />
      ) : (
        <div className="rounded-2xl border border-border/40 bg-card/40 p-5 text-sm text-muted-foreground">
          Waiting for a workspace snapshot…
        </div>
      )}

      {narrative ? (
        <div className="rounded-2xl border border-border/40 bg-card/40 p-4">
          <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
            narration
          </p>
          <pre className="mt-3 max-h-32 overflow-auto whitespace-pre-wrap break-words text-xs text-muted-foreground">
            {narrative}
          </pre>
        </div>
      ) : null}
    </div>
  );
}

export const AppGlyphWorkspaceTool: MissionTool = {
  id: "glia.glyphWorkspace",
  title: "Workspace",
  description: "Streamed, allowlisted workspace panels",
  icon: <Sparkles className="h-4 w-4" />,
  Panel: GlyphWorkspaceToolPanel,
};
