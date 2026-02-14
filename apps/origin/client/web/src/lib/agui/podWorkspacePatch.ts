import {
  sanitizeGliaWorkspaceState,
  type GliaWorkspaceState,
} from "@/compat/stubs";
import type { PodWorkspacePatch } from "@/types/pods";

export function createEmptySharedWorkspace(params?: {
  createdByUserId?: string;
}): GliaWorkspaceState {
  return {
    schemaVersion: 1,
    panels: [],
    toasts: [],
    highlights: [],
    meta: {
      createdByUserId: params?.createdByUserId,
      scope: "pod:shared",
    },
  };
}

export function describePodWorkspacePatch(patch: PodWorkspacePatch): string {
  switch (patch.kind) {
    case "add_focus_timer": {
      const minutes =
        patch.durationSeconds != null ? Math.round(patch.durationSeconds / 60) : 25;
      return `Add Focus Timer (${minutes}m)`;
    }
  }

  return "Unknown patch";
}

export function applyPodWorkspacePatch(
  workspace: GliaWorkspaceState | null,
  patch: PodWorkspacePatch,
  params?: { scope?: string; createdByUserId?: string }
): GliaWorkspaceState | null {
  const base = workspace ?? createEmptySharedWorkspace(params);

  const next =
    patch.kind === "add_focus_timer"
      ? {
          ...base,
          panels: [
            ...base.panels.filter((panel: any) => panel.id !== patch.panelId),
            {
              id: patch.panelId,
              kind: "focus_timer",
              slot: patch.slot ?? "primary",
              title: patch.title ?? "Focus Timer",
              props: {
                durationSeconds: patch.durationSeconds,
                label: patch.label ?? "Deep work (25m)",
                autoStart: patch.autoStart ?? true,
                mode: patch.mode ?? "countdown",
              },
            },
          ],
          meta: {
            ...base.meta,
            createdByUserId: params?.createdByUserId ?? base.meta?.createdByUserId,
            scope: params?.scope ?? base.meta?.scope,
          },
        }
      : base;

  return sanitizeGliaWorkspaceState(next);
}
