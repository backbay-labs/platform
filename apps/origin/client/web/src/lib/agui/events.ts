import { z } from "zod";

import {
  sanitizeGliaWorkspaceState,
  type GliaWorkspaceState,
} from "@/compat/oos-stubs";
import { sanitizeJsonPatchOps, type JsonPatchOp } from "./jsonPatch";

const RunStartedEventSchema = z.object({
  type: z.literal("RUN_STARTED"),
  runId: z.string().min(1),
  threadId: z.string().min(1),
  ts: z.string().optional(),
});

const RunFinishedEventSchema = z.object({
  type: z.literal("RUN_FINISHED"),
  runId: z.string().min(1),
  threadId: z.string().min(1),
  ts: z.string().optional(),
});

const StepStartedEventSchema = z.object({
  type: z.literal("STEP_STARTED"),
  runId: z.string().min(1),
  threadId: z.string().min(1),
  stepId: z.string().min(1),
  title: z.string().optional(),
  ts: z.string().optional(),
});

const StepFinishedEventSchema = z.object({
  type: z.literal("STEP_FINISHED"),
  runId: z.string().min(1),
  threadId: z.string().min(1),
  stepId: z.string().min(1),
  ts: z.string().optional(),
});

const TextMessageContentEventSchema = z.object({
  type: z.literal("TEXT_MESSAGE_CONTENT"),
  runId: z.string().min(1),
  threadId: z.string().min(1),
  messageId: z.string().min(1),
  index: z.number().int().finite(),
  content: z.string(),
  ts: z.string().optional(),
});

const WorkspaceSnapshotEventSchema = z.object({
  type: z.literal("ACTIVITY_SNAPSHOT"),
  runId: z.string().min(1),
  threadId: z.string().min(1),
  activityType: z.literal("GLIA_WORKSPACE"),
  content: z.unknown(),
  ts: z.string().optional(),
});

const WorkspaceDeltaEventSchema = z.object({
  type: z.literal("ACTIVITY_DELTA"),
  runId: z.string().min(1),
  threadId: z.string().min(1),
  activityType: z.literal("GLIA_WORKSPACE"),
  patch: z.unknown(),
  ts: z.string().optional(),
});

const AgUiEventSchema = z.union([
  RunStartedEventSchema,
  RunFinishedEventSchema,
  StepStartedEventSchema,
  StepFinishedEventSchema,
  TextMessageContentEventSchema,
  WorkspaceSnapshotEventSchema,
  WorkspaceDeltaEventSchema,
]);

export type AgUiEvent = z.infer<typeof AgUiEventSchema>;

export type AgUiRunStartedEvent = z.infer<typeof RunStartedEventSchema>;
export type AgUiRunFinishedEvent = z.infer<typeof RunFinishedEventSchema>;
export type AgUiStepStartedEvent = z.infer<typeof StepStartedEventSchema>;
export type AgUiStepFinishedEvent = z.infer<typeof StepFinishedEventSchema>;
export type AgUiTextMessageContentEvent = z.infer<
  typeof TextMessageContentEventSchema
>;
export type AgUiWorkspaceSnapshotEvent = Omit<
  z.infer<typeof WorkspaceSnapshotEventSchema>,
  "content"
> & {
  content: GliaWorkspaceState;
};

export type AgUiWorkspaceDeltaEvent = Omit<
  z.infer<typeof WorkspaceDeltaEventSchema>,
  "patch"
> & {
  patch: JsonPatchOp[];
};

export type AgUiParsedEvent =
  | AgUiRunStartedEvent
  | AgUiRunFinishedEvent
  | AgUiStepStartedEvent
  | AgUiStepFinishedEvent
  | AgUiTextMessageContentEvent
  | AgUiWorkspaceSnapshotEvent
  | AgUiWorkspaceDeltaEvent;

export type ParseAgUiEventResult =
  | { ok: true; event: AgUiParsedEvent }
  | {
      ok: false;
      reason: "invalid-json" | "unknown-event" | "invalid-workspace" | "invalid-patch";
    };

export function parseAgUiEvent(data: string): ParseAgUiEventResult {
  let json: unknown;
  try {
    json = JSON.parse(data);
  } catch {
    return { ok: false, reason: "invalid-json" };
  }

  const parsed = AgUiEventSchema.safeParse(json);
  if (!parsed.success) return { ok: false, reason: "unknown-event" };

  if (parsed.data.type !== "ACTIVITY_SNAPSHOT" && parsed.data.type !== "ACTIVITY_DELTA") {
    return { ok: true, event: parsed.data };
  }

  if (parsed.data.type === "ACTIVITY_SNAPSHOT") {
    const workspace = sanitizeGliaWorkspaceState(parsed.data.content);
    if (!workspace) return { ok: false, reason: "invalid-workspace" };

    return {
      ok: true,
      event: { ...parsed.data, content: workspace },
    };
  }

  const patchOps = sanitizeJsonPatchOps(parsed.data.patch);
  if (!patchOps) return { ok: false, reason: "invalid-patch" };

  return {
    ok: true,
    event: { ...parsed.data, patch: patchOps },
  };
}
