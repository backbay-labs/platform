import { t } from "elysia";

// -----------------------------------------------------------------------------
// Session Status
// -----------------------------------------------------------------------------

export const SessionStatusSchema = t.Union([
  t.Literal("active"),
  t.Literal("closed"),
]);

export type SessionStatus = "active" | "closed";

// -----------------------------------------------------------------------------
// Terminal Session Entity
// -----------------------------------------------------------------------------

export const TerminalSessionSchema = t.Object({
  id: t.String(),
  workcellId: t.Optional(t.String()),
  workcellPath: t.Optional(t.String()),
  status: SessionStatusSchema,
  cols: t.Number(),
  rows: t.Number(),
  createdAt: t.String(),
});

export type TerminalSession = {
  id: string;
  workcellId?: string;
  workcellPath?: string;
  status: SessionStatus;
  cols: number;
  rows: number;
  createdAt: string;
};

// -----------------------------------------------------------------------------
// Workcell Entity
// -----------------------------------------------------------------------------

export const WorkcellSchema = t.Object({
  id: t.String(),
  path: t.String(),
  branch: t.Optional(t.String()),
  status: t.Union([
    t.Literal("idle"),
    t.Literal("active"),
    t.Literal("locked"),
  ]),
});

export type Workcell = {
  id: string;
  path: string;
  branch?: string;
  status: "idle" | "active" | "locked";
};

// -----------------------------------------------------------------------------
// Terminal Events (SSE)
// -----------------------------------------------------------------------------

export const TerminalEventTypeSchema = t.Union([
  t.Literal("output"),
  t.Literal("exit"),
  t.Literal("error"),
]);

export type TerminalEventType = "output" | "exit" | "error";

export const TerminalEventSchema = t.Object({
  type: TerminalEventTypeSchema,
  sessionId: t.String(),
  data: t.Optional(t.String()),
  exitCode: t.Optional(t.Number()),
});

export type TerminalEvent = {
  type: TerminalEventType;
  sessionId: string;
  data?: string;
  exitCode?: number;
};

// -----------------------------------------------------------------------------
// Request Schemas
// -----------------------------------------------------------------------------

export const SessionIdParamSchema = t.Object({ id: t.String() });

export const CreateSessionSchema = t.Object({
  workcellId: t.Optional(t.String()),
  cols: t.Optional(t.Number({ minimum: 1, default: 80 })),
  rows: t.Optional(t.Number({ minimum: 1, default: 24 })),
  shell: t.Optional(t.String()),
});

export type CreateSessionInput = {
  workcellId?: string;
  cols?: number;
  rows?: number;
  shell?: string;
};

export const WriteInputSchema = t.Object({
  data: t.String(),
});

export type WriteInput = {
  data: string;
};

export const ResizeSchema = t.Object({
  cols: t.Number({ minimum: 1 }),
  rows: t.Number({ minimum: 1 }),
});

export type ResizeInput = {
  cols: number;
  rows: number;
};
