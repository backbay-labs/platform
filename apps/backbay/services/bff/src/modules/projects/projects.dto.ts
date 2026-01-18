import { t } from "elysia";

export const ProjectIdParamSchema = t.Object({ id: t.String() });
export const WorkspaceIdParamSchema = t.Object({ id: t.String() });
export const WorkspaceProjectIdParamSchema = t.Object({
  workspaceId: t.String(),
  id: t.String(),
});

export const AppTypeSchema = t.Union([
  t.Literal("baia"),
  t.Literal("musicae"),
  t.Literal("canon"),
  t.Literal("forge"),
]);

export const ListProjectsQuerySchema = t.Object({
  app: t.Optional(AppTypeSchema),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
  offset: t.Optional(t.Numeric({ minimum: 0 })),
});

export const CreateProjectSchema = t.Object({
  name: t.String({ minLength: 1, maxLength: 255 }),
  app: AppTypeSchema,
  metadata: t.Optional(t.Any()), // App-specific data
});

export const UpdateProjectSchema = t.Partial(
  t.Object({
    name: t.String({ minLength: 1, maxLength: 255 }),
    metadata: t.Any(),
    world_version: t.String(),
    base_revision: t.String(),
  })
);

// Canon-specific metadata schema
export const CanonEntityTypeSchema = t.Union([
  t.Literal("character"),
  t.Literal("location"),
  t.Literal("event"),
  t.Literal("claim"),
  t.Literal("theme"),
  t.Literal("object"),
]);

export const CanonLinkTypeSchema = t.Union([
  t.Literal("timeline"),
  t.Literal("causality"),
  t.Literal("relationship"),
  t.Literal("evidence"),
  t.Literal("contradiction"),
]);

export const CanonEntitySchema = t.Object({
  id: t.String(),
  type: CanonEntityTypeSchema,
  name: t.String(),
  description: t.Optional(t.String()),
  attributes: t.Optional(t.Record(t.String(), t.Any())),
  first_appearance: t.Optional(t.String()),
  position: t.Optional(
    t.Object({
      x: t.Number(),
      y: t.Number(),
    })
  ),
});

export const CanonLinkSchema = t.Object({
  id: t.String(),
  type: CanonLinkTypeSchema,
  source_id: t.String(),
  target_id: t.String(),
  description: t.Optional(t.String()),
});

export const CanonGraphSchema = t.Object({
  entities: t.Array(CanonEntitySchema),
  links: t.Array(CanonLinkSchema),
});

export const CanonGraphUpdateSchema = t.Object({
  entities: t.Array(CanonEntitySchema),
  links: t.Array(CanonLinkSchema),
  base_revision: t.Optional(t.String()),
});

export const CanonOutputFormatSchema = t.Union([
  t.Literal("screenplay"),
  t.Literal("manuscript"),
  t.Literal("research_paper"),
  t.Literal("pitch_deck"),
  t.Literal("serial_fiction"),
]);

export const CanonDocumentTypeSchema = t.Union([
  t.Literal("script"),
  t.Literal("outline"),
  t.Literal("beat_sheet"),
  t.Literal("character_bible"),
  t.Literal("research"),
]);

export const CanonDocumentSchema = t.Object({
  id: t.String(),
  name: t.String(),
  type: CanonDocumentTypeSchema,
  content: t.String(),
  version: t.Number(),
  created_at: t.String(),
  updated_at: t.String(),
  word_count: t.Number(),
});

export const CanonMetadataSchema = t.Object({
  canon_graph: t.Optional(CanonGraphSchema),
  output_format: t.Optional(CanonOutputFormatSchema),
  voice_profile: t.Optional(t.Any()),
  documents: t.Optional(t.Array(CanonDocumentSchema)),
});

// Forge-specific metadata schema
export const DesignTokensSchema = t.Object({
  colors: t.Optional(t.Record(t.String(), t.String())),
  typography: t.Optional(t.Record(t.String(), t.Any())),
  spacing: t.Optional(t.Record(t.String(), t.String())),
  radii: t.Optional(t.Record(t.String(), t.String())),
  shadows: t.Optional(t.Record(t.String(), t.String())),
});

export const ComponentDefSchema = t.Object({
  id: t.String(),
  name: t.String(),
  description: t.Optional(t.String()),
  props: t.Optional(t.Array(t.Any())),
  variants: t.Optional(t.Array(t.String())),
  preview_uri: t.Optional(t.String()),
  code_module_id: t.Optional(t.String()),
});

export const DesignSystemSchema = t.Object({
  tokens: t.Optional(DesignTokensSchema),
  components: t.Optional(t.Array(ComponentDefSchema)),
});

export const SpecSheetSchema = t.Object({
  id: t.String(),
  name: t.String(),
  user_story: t.Optional(t.String()),
  acceptance_criteria: t.Optional(t.Array(t.String())),
  edge_cases: t.Optional(t.Array(t.String())),
  api_contracts: t.Optional(t.Array(t.Any())),
  analytics_events: t.Optional(t.Array(t.String())),
  error_states: t.Optional(t.Array(t.String())),
});

export const ForgeMetadataSchema = t.Object({
  design_system: t.Optional(DesignSystemSchema),
  specs: t.Optional(t.Array(SpecSheetSchema)),
  modules: t.Optional(t.Array(t.Any())),
  boards: t.Optional(t.Array(t.Any())),
});

// Baia-specific metadata schema
export const BaiaMetadataSchema = t.Object({
  style_library: t.Optional(t.Any()),
  palettes: t.Optional(t.Array(t.Any())),
  brush_systems: t.Optional(t.Array(t.Any())),
});

// Musicae-specific metadata schema
export const MusicaeMetadataSchema = t.Object({
  bpm: t.Optional(t.Number()),
  key: t.Optional(t.String()),
  time_signature: t.Optional(t.String()),
  stems: t.Optional(t.Array(t.Any())),
  arrangements: t.Optional(t.Array(t.Any())),
});
