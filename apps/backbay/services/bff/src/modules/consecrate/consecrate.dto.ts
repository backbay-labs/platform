import { t } from "elysia";

export const ConsecrateTemplateIds = ["mvp", "obsidian", "finance", "brief", "pitch"] as const;
export type ConsecrateTemplateId = (typeof ConsecrateTemplateIds)[number];

export const ConsecrateTemplateSchema = t.Union([
  t.Literal("mvp"),
  t.Literal("obsidian"),
  t.Literal("finance"),
  t.Literal("brief"),
  t.Literal("pitch"),
]);

export const ConsecrateExecutionModeSchema = t.Union([t.Literal("cloud"), t.Literal("local")]);

export const CreateConsecrateRunSchema = t.Object({
  template_id: ConsecrateTemplateSchema,
  execution_mode: ConsecrateExecutionModeSchema,
  include_iteration: t.Optional(t.Boolean()),
  project_id: t.Optional(t.String()),
  document_id: t.Optional(t.String()),
  content: t.Optional(t.String()),
  seed_name: t.Optional(t.String()),
  price_usd: t.Optional(t.Number({ minimum: 0 })),
});

export const PlaybookQuerySchema = t.Object({
  template_id: ConsecrateTemplateSchema,
  include_iteration: t.Optional(t.Boolean()),
});
