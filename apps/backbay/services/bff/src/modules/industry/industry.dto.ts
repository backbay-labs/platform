import { t } from "elysia";

// -----------------------------------------------------------------------------
// Industry Types
// -----------------------------------------------------------------------------

export const IndustryTypeSchema = t.Union([
  t.Literal("api"),
  t.Literal("agent"),
  t.Literal("kernel"),
  t.Literal("pipeline"),
  t.Literal("custom"),
]);

export type IndustryType = "api" | "agent" | "kernel" | "pipeline" | "custom";

export const IndustryStatusSchema = t.Union([
  t.Literal("active"),
  t.Literal("idle"),
  t.Literal("deploying"),
  t.Literal("stopped"),
  t.Literal("error"),
]);

export type IndustryStatus = "active" | "idle" | "deploying" | "stopped" | "error";

// -----------------------------------------------------------------------------
// Industry Entity
// -----------------------------------------------------------------------------

export const IndustrySchema = t.Object({
  id: t.String(),
  name: t.String(),
  type: IndustryTypeSchema,
  status: IndustryStatusSchema,
  description: t.Optional(t.String()),
  endpoint: t.Optional(t.String()),
  port: t.Optional(t.Number()),
  config: t.Optional(t.Record(t.String(), t.Any())),
  workcellId: t.Optional(t.String()),
  createdAt: t.String(),
  updatedAt: t.String(),
  // Metrics
  uptime: t.Optional(t.Number()),
  requestCount: t.Optional(t.Number()),
  errorCount: t.Optional(t.Number()),
  lastActivity: t.Optional(t.String()),
});

export type Industry = {
  id: string;
  name: string;
  type: IndustryType;
  status: IndustryStatus;
  description?: string;
  endpoint?: string;
  port?: number;
  config?: Record<string, unknown>;
  workcellId?: string;
  createdAt: string;
  updatedAt: string;
  // Metrics
  uptime?: number;
  requestCount?: number;
  errorCount?: number;
  lastActivity?: string;
};

// -----------------------------------------------------------------------------
// Industry Templates
// -----------------------------------------------------------------------------

export const IndustryTemplateSchema = t.Object({
  id: t.String(),
  name: t.String(),
  type: IndustryTypeSchema,
  description: t.String(),
  defaultConfig: t.Record(t.String(), t.Any()),
  requiredEnv: t.Array(t.String()),
  ports: t.Array(t.Object({
    name: t.String(),
    port: t.Number(),
    protocol: t.Union([t.Literal("http"), t.Literal("https"), t.Literal("ws"), t.Literal("tcp")]),
  })),
  healthCheck: t.Optional(t.Object({
    path: t.String(),
    interval: t.Number(),
    timeout: t.Number(),
  })),
});

export type IndustryTemplate = {
  id: string;
  name: string;
  type: IndustryType;
  description: string;
  defaultConfig: Record<string, unknown>;
  requiredEnv: string[];
  ports: {
    name: string;
    port: number;
    protocol: "http" | "https" | "ws" | "tcp";
  }[];
  healthCheck?: {
    path: string;
    interval: number;
    timeout: number;
  };
};

// -----------------------------------------------------------------------------
// Request Schemas
// -----------------------------------------------------------------------------

export const IndustryIdParamSchema = t.Object({ id: t.String() });

export const CreateIndustrySchema = t.Object({
  name: t.String({ minLength: 1 }),
  type: IndustryTypeSchema,
  description: t.Optional(t.String()),
  templateId: t.Optional(t.String()),
  config: t.Optional(t.Record(t.String(), t.Any())),
  workcellId: t.Optional(t.String()),
  autoStart: t.Optional(t.Boolean({ default: true })),
});

export type CreateIndustryInput = {
  name: string;
  type: IndustryType;
  description?: string;
  templateId?: string;
  config?: Record<string, unknown>;
  workcellId?: string;
  autoStart?: boolean;
};

export const UpdateIndustrySchema = t.Object({
  name: t.Optional(t.String({ minLength: 1 })),
  description: t.Optional(t.String()),
  config: t.Optional(t.Record(t.String(), t.Any())),
});

export type UpdateIndustryInput = {
  name?: string;
  description?: string;
  config?: Record<string, unknown>;
};

export const IndustryActionSchema = t.Object({
  action: t.Union([
    t.Literal("start"),
    t.Literal("stop"),
    t.Literal("restart"),
    t.Literal("deploy"),
  ]),
});

export type IndustryAction = "start" | "stop" | "restart" | "deploy";

// -----------------------------------------------------------------------------
// Response Schemas
// -----------------------------------------------------------------------------

export const IndustryListResponseSchema = t.Object({
  industries: t.Array(IndustrySchema),
  total: t.Number(),
});

export const IndustryLogsSchema = t.Object({
  industryId: t.String(),
  logs: t.Array(t.Object({
    timestamp: t.String(),
    level: t.Union([t.Literal("info"), t.Literal("warn"), t.Literal("error"), t.Literal("debug")]),
    message: t.String(),
  })),
});

export type IndustryLogs = {
  industryId: string;
  logs: {
    timestamp: string;
    level: "info" | "warn" | "error" | "debug";
    message: string;
  }[];
};
